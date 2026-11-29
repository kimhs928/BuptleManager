package app.buptle.buptlebiz.company

import app.buptle.buptlebiz.db.BizDatabase
import app.buptle.company.domain.ConfigScope
import app.buptle.company.domain.ConfigSnapshot
import java.time.Instant

/**
 * Biz 의 컨피그(public.companies_bsysconfig)를 읽는다 (조회 전용).
 * - config_name 이 MODULES / COMPONENT 인 행은 값이 콤마로 이어진 기능 이름 목록이라 하나씩 나눈다.
 * - 그 밖의 행은 STANDALONE(이름 → 값), public 테넌트의 행은 PUBLIC 이다.
 * - 키·비밀번호처럼 보이는 값은 BuptleManager 로 가져오지 않고 가린다.
 */
class BizConfigReader(private val db: BizDatabase) {

	fun read(): List<ConfigSnapshot> {
		val rows = db.forTenant(PUBLIC) { jdbc ->
			jdbc.query(
				"""
				select co.schema_name, c.system_type, c.config_name, c.config_value, c.config_name_description, c.created_time
				from public.companies_bsysconfig c
				join public.companies_bcompany co on co.id = c.company_id
				where co.isdeleted = false
				order by c.id
				""".trimIndent(),
				emptyMap<String, Any>(),
			) { rs, _ ->
				Row(
					schema = rs.getString("schema_name"),
					system = rs.getString("system_type").orEmpty(),
					name = rs.getString("config_name").orEmpty().trim(),
					value = rs.getString("config_value"),
					description = rs.getString("config_name_description"),
					created = rs.getTimestamp("created_time")?.toInstant(),
				)
			}
		}
		// 같은 고객사에 같은 이름이 여러 줄이면 Biz 처럼 마지막 줄을 쓴다. Biz 앱(buptleBiz) 설정이 있으면 그것을 우선한다
		return rows.filter { it.name.isNotEmpty() }
			.groupBy { it.schema to it.name }
			.map { (_, same) -> same.lastOrNull { it.system == SYSTEM_BIZ } ?: same.last() }
			.flatMap(::snapshots)
	}

	private fun snapshots(r: Row): List<ConfigSnapshot> {
		if (r.schema == PUBLIC) return listOf(ConfigSnapshot(null, ConfigScope.PUBLIC, r.name, safe(r.name, r.value), r.description, r.created))
		val listScope = when (r.name) {
			"MODULES" -> ConfigScope.MODULES
			"COMPONENT" -> ConfigScope.COMPONENT
			else -> null
		}
		if (listScope == null) return listOf(ConfigSnapshot(r.schema, ConfigScope.STANDALONE, r.name, safe(r.name, r.value), r.description, r.created))
		return r.value.orEmpty().split(',').map { it.trim() }.filter { it.isNotEmpty() }.distinct()
			.map { ConfigSnapshot(r.schema, listScope, it.take(255), null, null, r.created) }
	}

	private fun safe(name: String, value: String?): String? {
		if (value.isNullOrEmpty()) return value
		return if (SECRET_NAME.containsMatchIn(name) || SECRET_VALUE.containsMatchIn(value)) MASKED else value
	}

	private data class Row(val schema: String, val system: String, val name: String, val value: String?, val description: String?, val created: Instant?)

	companion object {
		const val MASKED = "(비공개)"
		private const val PUBLIC = "public"
		private const val SYSTEM_BIZ = "buptleBiz"
		private val SECRET_NAME = Regex("KEY|SECRET|PASSW|PWD|TOKEN|SALT|CREDENTIAL|CERT|OAUTH|CLIENT_ID|SMTP|(^|_)(IV|ENC|PW)($|_)", RegexOption.IGNORE_CASE)
		private val SECRET_VALUE = Regex("passw|\"pwd\"|secret|token|api_?key|private[ _]key|authorization|-----BEGIN", RegexOption.IGNORE_CASE)
	}
}
