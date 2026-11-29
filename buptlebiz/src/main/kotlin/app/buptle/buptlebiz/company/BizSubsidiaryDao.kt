package app.buptle.buptlebiz.company

import app.buptle.buptlebiz.db.BizDatabase
import app.buptle.buptlebiz.db.BizWriteDatabase
import app.buptle.core.error.BusinessException
import app.buptle.core.error.CommonErrorCode
import java.sql.ResultSet
import org.springframework.beans.factory.ObjectProvider
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate
import org.springframework.stereotype.Component

/** 계열사 수정 결과. appliedUsers 는 소속 유저에게 일괄 적용한 수 (적용하지 않았으면 null) */
data class SubsidiaryUpdateResult(val before: CompanySubsidiary, val after: CompanySubsidiary, val appliedUsers: Int?)

/**
 * 고객사의 계열사(main_bsubsidiary)를 읽고 고친다. 삭제되지 않은 것만 다룬다.
 * 수정은 쓰기 연결을 쓰며 Django 의 저장 로직은 거치지 않는다. 컬럼명은 코드에 정한 것만 쓰고 값은 바인딩한다.
 */
@Component
class BizSubsidiaryDao(
	private val read: ObjectProvider<BizDatabase>,
	private val write: ObjectProvider<BizWriteDatabase>,
) {

	fun list(schema: String): List<CompanySubsidiary> {
		val db = read.ifAvailable ?: throw IllegalStateException("Biz DB 가 연결되어 있지 않습니다 (BIZ_DB_URL).")
		return db.forTenant(schema) { jdbc -> query(jdbc, "where isdeleted = false order by id", emptyMap()) }
	}

	/** 수정 전/후 값. 없거나 삭제된 계열사면 null */
	fun update(schema: String, id: Long, r: SubsidiaryUpdateRequest): SubsidiaryUpdateResult? {
		val db = write.ifAvailable ?: throw IllegalStateException("Biz DB 쓰기 연결이 없습니다 (BIZ_DB_URL).")
		return db.forTenant(schema) { jdbc ->
			val params = mapOf("id" to id)
			val before = query(jdbc, "where id = :id and isdeleted = false for update", params).firstOrNull() ?: return@forTenant null

			val sets = linkedMapOf<String, String?>()
			fun set(column: String, value: String?, current: String) {
				if (value != null && value.trim() != current) sets[column] = value.trim()
			}
			set("name", r.name, before.name)
			set("corporation_name", r.corporationName, before.corporationName)
			set("subsidiary_code", r.subsidiaryCode, before.subsidiaryCode)
			set("ceo_name", r.ceoName, before.ceoName)
			set("biz_regnum", r.bizRegnum, before.bizRegnum)
			set("address", r.address, before.address)
			if (sets["name"]?.isEmpty() == true) throw BusinessException(CommonErrorCode.INVALID_REQUEST, "계열사명은 비울 수 없습니다.")

			// Biz 는 계열사 코드로 계열사를 찾는 곳이 있어 같은 코드가 둘이면 안 된다
			sets["subsidiary_code"]?.takeIf { it.isNotEmpty() }?.let { code ->
				val used = jdbc.queryForObject(
					"select count(*) from main_bsubsidiary where isdeleted = false and id <> :id and subsidiary_code = :code",
					mapOf("id" to id, "code" to code),
					Int::class.java,
				) ?: 0
				if (used > 0) throw BusinessException(CommonErrorCode.CONFLICT, "이미 다른 계열사가 쓰는 계열사 코드입니다.")
			}

			if (sets.isNotEmpty()) {
				val assignments = sets.keys.joinToString { "$it = :$it" }
				jdbc.update("update main_bsubsidiary set $assignments, update_time = now() where id = :id", sets + params)
			}
			val after = query(jdbc, "where id = :id", params).single()
			SubsidiaryUpdateResult(before, after, if (r.applyToUsers) applyToUsers(jdbc, after) else null)
		}
	}

	/** 소속 유저 프로필에 따로 저장된 계열사명 · 코드를 맞춘다. 값이 다른 유저만 바꾸고 그 수를 돌려준다. 같은 트랜잭션에서 실패하면 계열사 수정도 취소된다 */
	private fun applyToUsers(jdbc: NamedParameterJdbcTemplate, s: CompanySubsidiary): Int {
		if (s.subsidiaryCode.length > PROFILE_CODE_LENGTH) {
			throw BusinessException(CommonErrorCode.INVALID_REQUEST, "계열사 코드가 ${PROFILE_CODE_LENGTH}자를 넘어 소속 유저에게 적용할 수 없습니다.")
		}
		return jdbc.update(
			"""
			update main_userprofile set subsidiary_name = :name, subsidiary_code = :code, update_time = now()
			where subsidiary_id = :id and (subsidiary_name is distinct from :name or subsidiary_code is distinct from :code)
			""".trimIndent(),
			mapOf("id" to s.id, "name" to s.name, "code" to s.subsidiaryCode),
		)
	}

	private fun query(jdbc: NamedParameterJdbcTemplate, tail: String, params: Map<String, Any>): List<CompanySubsidiary> = jdbc.query(
		"select id, name, corporation_name, subsidiary_code, ceo_name, biz_regnum, address, create_time, update_time from main_bsubsidiary $tail",
		params,
	) { rs, _ -> row(rs) }

	private fun row(rs: ResultSet) = CompanySubsidiary(
		id = rs.getLong("id"),
		name = rs.getString("name").orEmpty(),
		corporationName = rs.getString("corporation_name").orEmpty(),
		subsidiaryCode = rs.getString("subsidiary_code").orEmpty(),
		ceoName = rs.getString("ceo_name").orEmpty(),
		bizRegnum = rs.getString("biz_regnum").orEmpty(),
		address = rs.getString("address").orEmpty(),
		createdAt = rs.getTimestamp("create_time")?.toInstant(),
		updatedAt = rs.getTimestamp("update_time")?.toInstant(),
	)

	private companion object {
		/** main_userprofile.subsidiary_code 의 길이 */
		const val PROFILE_CODE_LENGTH = 30
	}
}
