package app.buptle.infra.config

import app.buptle.company.domain.AppliedConfig
import app.buptle.company.domain.CompanyAppliedConfig
import app.buptle.company.domain.CompanyConfigRepository
import app.buptle.company.domain.ConfigChange
import app.buptle.company.domain.ConfigScope
import app.buptle.company.domain.ConfigSnapshot
import app.buptle.company.domain.ConfigSyncResult
import app.buptle.company.domain.ServicePlatform
import java.sql.ResultSet
import java.sql.Timestamp
import java.time.Instant
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate
import org.springframework.stereotype.Repository
import org.springframework.transaction.annotation.Transactional

/** 컨피그 정의(configs)와 고객사 적용(company_configs). 행이 많아 JDBC 로 한 번에 넣는다. 동기화한 행은 등록 유저가 비어 있다 */
@Repository
class CompanyConfigRepositoryAdapter(
	private val jdbc: NamedParameterJdbcTemplate,
) : CompanyConfigRepository {

	@Transactional
	override fun sync(platform: ServicePlatform, snapshots: List<ConfigSnapshot>): ConfigSyncResult {
		// 지우고 다시 넣기 전에 무엇이 바뀌는지 비교해 둔다
		val changes = changes(platform, snapshots)
		val now = Timestamp.from(Instant.now())
		fun time(i: Instant?) = i?.let { Timestamp.from(it) } ?: now

		// 1) 정의: (이름, 타입)마다 한 줄. PUBLIC 은 값이 하나뿐이라 정의에 값을 둔다
		val definitions = snapshots.groupBy { it.name to it.scope }.map { (key, rows) ->
			MapSqlParameterSource()
				.addValue("name", key.first)
				.addValue("scope", key.second.name)
				.addValue("value", if (key.second == ConfigScope.PUBLIC) rows.last().value else null)
				.addValue("description", rows.firstNotNullOfOrNull { it.description?.takeIf(String::isNotBlank) })
				.addValue("created", time(rows.last().appliedAt))
				.addValue("now", now)
		}
		jdbc.batchUpdate(
			"""
			insert into configs (config_name, config_scope, default_value, config_description, created_at, updated_at)
			values (:name, :scope, :value, :description, :created, :now)
			on conflict (config_name, config_scope) do update
			set default_value = case when configs.created_by is null then excluded.default_value else configs.default_value end,
			    config_description = coalesce(configs.config_description, excluded.config_description),
			    updated_at = excluded.updated_at
			""".trimIndent(),
			definitions.toTypedArray(),
		)

		// 2) 고객사 적용: 동기화한 행만 지우고 다시 넣는다
		jdbc.update(
			"delete from company_configs cc using companies c where cc.company_id = c.id and c.service_platform = :platform and cc.applied_by is null",
			mapOf("platform" to platform.name),
		)
		val applied = snapshots.filter { it.schemaName != null }.map {
			MapSqlParameterSource()
				.addValue("platform", platform.name)
				.addValue("schema", it.schemaName)
				.addValue("name", it.name)
				.addValue("scope", it.scope.name)
				.addValue("value", it.value)
				.addValue("applied", time(it.appliedAt))
				.addValue("now", now)
		}
		val inserted = jdbc.batchUpdate(
			"""
			insert into company_configs (company_id, config_id, config_value, applied_at, updated_at)
			select c.id, g.id, :value, :applied, :now
			from companies c, configs g
			where c.schema_name = :schema and c.service_platform = :platform and g.config_name = :name and g.config_scope = :scope
			on conflict (company_id, config_id) do nothing
			""".trimIndent(),
			applied.toTypedArray(),
		).sum()

		// 3) 더 이상 쓰이지 않는 동기화 정의는 지운다
		val publicNames = snapshots.filter { it.scope == ConfigScope.PUBLIC }.map { it.name }.ifEmpty { listOf("") }
		jdbc.update(
			"""
			delete from configs g
			where g.created_by is null
			  and ((g.config_scope <> 'PUBLIC' and not exists (select 1 from company_configs cc where cc.config_id = g.id))
			       or (g.config_scope = 'PUBLIC' and g.config_name not in (:publicNames)))
			  and not exists (select 1 from notice_items n where n.registered_config_id = g.id)
			""".trimIndent(),
			mapOf("publicNames" to publicNames),
		)
		return ConfigSyncResult(inserted, changes)
	}

	/** 저장돼 있는 동기화 컨피그와 [snapshots] 의 차이 */
	private fun changes(platform: ServicePlatform, snapshots: List<ConfigSnapshot>): List<ConfigChange> {
		val names = jdbc.query(
			"select schema_name, company_name from companies where service_platform = :platform",
			mapOf("platform" to platform.name),
		) { rs, _ -> rs.getString("schema_name") to rs.getString("company_name") }.toMap()

		val old = HashMap<String?, MutableMap<String, String>>()
		fun put(into: HashMap<String?, MutableMap<String, String>>, schema: String?, scope: String, name: String, value: String?) {
			// MODULES, COMPONENT 는 값이 없고 있고 없고만 의미가 있다
			val shown = when (scope) {
				ConfigScope.MODULES.name, ConfigScope.COMPONENT.name -> "적용"
				else -> value?.takeIf { it.isNotEmpty() }?.take(MAX_VALUE) ?: "(빈 값)"
			}
			into.getOrPut(schema) { LinkedHashMap() }["$scope · $name"] = shown
		}
		jdbc.query(
			"""
			select c.schema_name, g.config_scope, g.config_name, cc.config_value
			from company_configs cc
			join companies c on c.id = cc.company_id
			join configs g on g.id = cc.config_id
			where c.service_platform = :platform and cc.applied_by is null
			""".trimIndent(),
			mapOf("platform" to platform.name),
		) { rs -> put(old, rs.getString("schema_name"), rs.getString("config_scope"), rs.getString("config_name"), rs.getString("config_value")) }
		jdbc.query(
			"select config_name, default_value from configs where config_scope = 'PUBLIC' and created_by is null",
		) { rs -> put(old, null, ConfigScope.PUBLIC.name, rs.getString("config_name"), rs.getString("default_value")) }

		val new = HashMap<String?, MutableMap<String, String>>()
		snapshots.filter { it.schemaName == null || it.schemaName in names }
			.forEach { put(new, it.schemaName, it.scope.name, it.name, it.value) }

		return (old.keys + new.keys).distinct().mapNotNull { schema ->
			val before = old[schema].orEmpty()
			val after = new[schema].orEmpty()
			val keys = (before.keys + after.keys).filter { before[it] != after[it] }.sorted()
			if (keys.isEmpty()) return@mapNotNull null
			ConfigChange(
				schema,
				schema?.let { names[it] ?: it } ?: "PUBLIC 컨피그",
				keys.mapNotNull { k -> before[k]?.let { k to it } }.toMap(),
				keys.mapNotNull { k -> after[k]?.let { k to it } }.toMap(),
			)
		}
	}

	@Transactional(readOnly = true)
	override fun findByCompany(platform: ServicePlatform, schemaName: String): List<AppliedConfig> = jdbc.query(
		"""
		select g.id, g.config_scope, g.config_name, cc.config_value as value, g.config_description, cc.applied_at as applied, u.user_name as applied_by
		from company_configs cc
		join companies c on c.id = cc.company_id
		join configs g on g.id = cc.config_id
		left join management_users u on u.id = cc.applied_by
		where c.schema_name = :schema and c.service_platform = :platform
		order by g.config_scope, g.config_name
		""".trimIndent(),
		mapOf("schema" to schemaName, "platform" to platform.name),
	) { rs, _ -> row(rs) }

	@Transactional(readOnly = true)
	override fun findAllApplied(platform: ServicePlatform): List<CompanyAppliedConfig> = jdbc.query(
		"""
		select c.schema_name, c.company_name, g.id, g.config_scope, g.config_name, cc.config_value as value, g.config_description, cc.applied_at as applied, u.user_name as applied_by
		from company_configs cc
		join companies c on c.id = cc.company_id
		join configs g on g.id = cc.config_id
		left join management_users u on u.id = cc.applied_by
		where c.service_platform = :platform and c.is_active = true
		order by c.company_name, c.schema_name, g.config_scope, g.config_name
		""".trimIndent(),
		mapOf("platform" to platform.name),
	) { rs, _ -> CompanyAppliedConfig(rs.getString("schema_name"), rs.getString("company_name"), row(rs)) }

	@Transactional(readOnly = true)
	override fun findPublic(): List<AppliedConfig> = jdbc.query(
		"""
		select g.id, g.config_scope, g.config_name, g.default_value as value, g.config_description, g.created_at as applied, u.user_name as applied_by
		from configs g
		left join management_users u on u.id = g.created_by
		where g.config_scope = 'PUBLIC'
		order by g.config_name
		""".trimIndent(),
		emptyMap<String, Any>(),
	) { rs, _ -> row(rs) }

	private fun row(rs: ResultSet) = AppliedConfig(
		id = rs.getLong("id"),
		scope = ConfigScope.valueOf(rs.getString("config_scope")),
		name = rs.getString("config_name"),
		value = rs.getString("value"),
		description = rs.getString("config_description"),
		appliedAt = rs.getTimestamp("applied").toInstant(),
		appliedBy = rs.getString("applied_by"),
	)

	private companion object {
		const val MAX_VALUE = 2000
	}
}
