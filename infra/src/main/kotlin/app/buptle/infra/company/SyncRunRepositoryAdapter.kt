package app.buptle.infra.company

import app.buptle.company.domain.ServicePlatform
import app.buptle.company.domain.SyncRun
import app.buptle.company.domain.SyncRunRepository
import app.buptle.company.domain.SyncStatus
import app.buptle.company.domain.SyncTrigger
import java.sql.ResultSet
import java.sql.Timestamp
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate
import org.springframework.stereotype.Repository
import org.springframework.transaction.annotation.Transactional

@Repository
class SyncRunRepositoryAdapter(
	private val jdbc: NamedParameterJdbcTemplate,
) : SyncRunRepository {

	@Transactional
	override fun save(run: SyncRun, operatorUserId: Long?): SyncRun {
		val params = MapSqlParameterSource()
			.addValue("platform", run.platform.name)
			.addValue("trigger", run.trigger.name)
			.addValue("operator", operatorUserId)
			.addValue("status", run.status.name)
			.addValue("started", Timestamp.from(run.startedAt))
			.addValue("finished", Timestamp.from(run.finishedAt))
			.addValue("scanned", run.scanned)
			.addValue("created", run.created)
			.addValue("updated", run.updated)
			.addValue("unchanged", run.unchanged)
			.addValue("configChanged", run.configChanged)
			.addValue("failure", run.failureMessage?.take(1000))
		val id = jdbc.queryForObject(
			"""
			insert into sync_runs (service_platform, trigger_type, operator_user_id, status, started_at, finished_at,
			                       scanned_count, created_count, updated_count, unchanged_count, config_changed_count, failure_message)
			values (:platform, :trigger, :operator, :status, :started, :finished, :scanned, :created, :updated, :unchanged, :configChanged, :failure)
			returning id
			""".trimIndent(),
			params,
			Long::class.java,
		)
		return jdbc.query("$SELECT where r.id = :id", mapOf("id" to id)) { rs, _ -> row(rs) }.single()
	}

	@Transactional(readOnly = true)
	override fun findRecent(platform: ServicePlatform, limit: Int): List<SyncRun> = jdbc.query(
		"$SELECT where r.service_platform = :platform order by r.started_at desc, r.id desc limit :limit",
		mapOf("platform" to platform.name, "limit" to limit),
	) { rs, _ -> row(rs) }

	private fun row(rs: ResultSet) = SyncRun(
		id = rs.getLong("id"),
		platform = ServicePlatform.valueOf(rs.getString("service_platform")),
		trigger = SyncTrigger.valueOf(rs.getString("trigger_type")),
		operator = rs.getString("user_name"),
		status = SyncStatus.valueOf(rs.getString("status")),
		startedAt = rs.getTimestamp("started_at").toInstant(),
		finishedAt = rs.getTimestamp("finished_at").toInstant(),
		scanned = rs.getInt("scanned_count"),
		created = rs.getInt("created_count"),
		updated = rs.getInt("updated_count"),
		unchanged = rs.getInt("unchanged_count"),
		configChanged = rs.getInt("config_changed_count"),
		failureMessage = rs.getString("failure_message"),
	)

	private companion object {
		const val SELECT = "select r.*, u.user_name from sync_runs r left join management_users u on u.id = r.operator_user_id"
	}
}
