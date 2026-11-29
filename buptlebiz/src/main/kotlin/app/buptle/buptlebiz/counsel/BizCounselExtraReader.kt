package app.buptle.buptlebiz.counsel

import app.buptle.buptlebiz.BizEnums
import app.buptle.buptlebiz.db.BizDatabase
import io.swagger.v3.oas.annotations.media.Schema
import java.sql.ResultSet
import java.time.Instant
import org.springframework.beans.factory.ObjectProvider
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate
import org.springframework.stereotype.Component

data class CounselAttachmentResponse(
	@Schema(description = "counsel_bcattachment.id") val id: Long,
	val name: String,
	@Schema(description = "저장 경로 (file)") val path: String,
	@Schema(description = "구분 이름 (enum BIZ_COUNSEL_ATTACH_STATUS)") val status: String,
	@Schema(description = "연결된 곳 (질문 · 답변 / 회람 / 외부변호사)와 그 행의 ID") val link: String,
	val createdAt: Instant?,
	val creator: String,
	val deleted: Boolean,
)

data class CounselCirculationResponse(
	val id: Long,
	val name: String,
	val status: String,
	val statusCode: String,
	val requestComment: String,
	val comment: String,
	@Schema(description = "false 면 지난 회람 (재검토 등으로 비활성)") val active: Boolean,
	val requester: String,
	val createdAt: Instant?,
	val updatedAt: Instant?,
	val deleted: Boolean,
)

data class CounselLawyerCommentResponse(val id: Long, val author: String, val comment: String, val createdAt: Instant?, val deleted: Boolean)

data class CounselExternalLawyerResponse(
	val id: Long,
	val name: String,
	val requestComment: String,
	val requester: String,
	val createdAt: Instant?,
	val deleted: Boolean,
	val comments: List<CounselLawyerCommentResponse>,
)

data class CounselOpinionResponse(val circulations: List<CounselCirculationResponse>, val externalLawyers: List<CounselExternalLawyerResponse>)

data class CounselRelatedCaseResponse(val type: String, @Schema(description = "연결 대상의 view_code. 알 수 없으면 PK") val caseId: String, val name: String)

data class CounselCostResponse(val id: Long, val item: String, val amount: Long, val paymentDate: Instant?, val creator: String, val deleted: Boolean)

data class CounselBasicExtraResponse(
	val subsidiaryName: String,
	@Schema(description = "언어 이름 (enum BIZ_LANGUAGE_TYPE)") val language: String,
	@Schema(description = "세부 타입 이름 (enum BIZ_COUNSEL_DETAIL_TYPE)") val detailType: String,
	@Schema(description = "완료 예정일 (expected_due_date)") val dueAt: Instant?,
	@Schema(description = "완료 일시 (close_time)") val closedAt: Instant?,
	val relatedCases: List<CounselRelatedCaseResponse>,
	val tags: List<String>,
	val costs: List<CounselCostResponse>,
)

/** 자문의 부가 데이터(첨부파일, 회람 · 외부변호사 의견, 연관 사건 · 태그 · 비용) 조회 전용. 자문이 없으면 null */
@Component
class BizCounselExtraReader(
	private val biz: ObjectProvider<BizDatabase>,
	private val bizEnums: BizEnums,
) {

	fun basic(schema: String, viewCode: String): CounselBasicExtraResponse? = read(schema, viewCode) { jdbc, p ->
		val languages = bizEnums.labels("BIZ_LANGUAGE_TYPE")
		val detailTypes = bizEnums.labels("BIZ_COUNSEL_DETAIL_TYPE")
		val caseTypes = bizEnums.labels("BIZ_COUNSEL_RELATED_CASE_TYPE")
		val tags = jdbc.query(
			"select t.name from counsel_bcounsel_tags ct join manage_btags t on t.id = ct.tags_id where ct.counsel_id = :id and ct.isdeleted = false order by ct.id",
			p,
		) { rs, _ -> rs.getString(1).orEmpty() }
		val related = jdbc.query(
			"""
			select r.type, r.related_case_id, c.view_code as contract_code, c.name as contract_name, n.view_code as counsel_code, n.title as counsel_name
			from counsel_bcounsel_related_case r
			left join contract_bcontract c on r.type = 'CONTRACT' and c.id = r.related_case_id
			left join counsel_bcounsel n on r.type = 'COUNSEL' and n.id = r.related_case_id
			where r.counsel_id = :id
			order by r.id
			""".trimIndent(),
			p,
		) { rs, _ ->
			val type = rs.getString("type").orEmpty()
			CounselRelatedCaseResponse(
				caseTypes[type] ?: type,
				rs.getString("contract_code") ?: rs.getString("counsel_code") ?: rs.getLong("related_case_id").toString(),
				rs.getString("contract_name") ?: rs.getString("counsel_name").orEmpty(),
			)
		}
		val costs = jdbc.query(
			"""
			select x.id, x.type_text, x.amount, x.payment_date, x.isdeleted, u.first_name
			from counsel_bcounsel_cost x
			left join main_userprofile up on up.id = x.creator_id
			left join users_user u on u.id = up.user_id
			where x.counsel_id = :id
			order by x.id
			""".trimIndent(),
			p,
		) { rs, _ ->
			CounselCostResponse(rs.getLong("id"), rs.getString("type_text").orEmpty(), rs.getLong("amount"), rs.instant("payment_date"), rs.getString("first_name").orEmpty(), rs.getBoolean("isdeleted"))
		}
		jdbc.query(
			"""
			select c.language_type, c.type, c.expected_due_date, c.close_time, s.name as subsidiary
			from counsel_bcounsel c left join main_bsubsidiary s on s.id = c.subsidiary_id
			where c.id = :id
			""".trimIndent(),
			p,
		) { rs, _ ->
			val language = rs.getString("language_type").orEmpty()
			val type = rs.getString("type").orEmpty()
			CounselBasicExtraResponse(
				rs.getString("subsidiary").orEmpty(), languages[language] ?: language, detailTypes[type] ?: type,
				rs.instant("expected_due_date"), rs.instant("close_time"), related, tags, costs,
			)
		}.first()
	}

	fun attachments(schema: String, viewCode: String): List<CounselAttachmentResponse>? = read(schema, viewCode) { jdbc, p ->
		val statuses = bizEnums.labels("BIZ_COUNSEL_ATTACH_STATUS")
		val contentTypes = bizEnums.labels("BIZ_COUNSEL_CONTENT_STATUS")
		val roles = bizEnums.labels(BizCounselReader.ROLE_SET)
		jdbc.query(
			"""
			select a.id, a.name, a.file, a.status, a.create_time, a.isdeleted, a.content_id, a.circulation_id, a.external_lawyer_id,
			       c.status as content_status, u.first_name
			from counsel_bcattachment a
			left join counsel_bccontent c on c.id = a.content_id
			left join main_userprofile up on up.id = a.userprofile_id
			left join users_user u on u.id = up.user_id
			where a.counsel_id = :id
			order by a.create_time desc, a.id desc
			""".trimIndent(),
			p,
		) { rs, _ ->
			val status = rs.getString("status").orEmpty()
			val link = listOfNotNull(
				rs.number("content_id")?.let { id -> rs.getString("content_status").orEmpty().let { "${contentTypes[it] ?: it} $id" } },
				rs.number("circulation_id")?.let { "${roles[BizCounselReader.CIRCULATION] ?: "CIRCULATION"} $it" },
				rs.number("external_lawyer_id")?.let { "${roles[BizCounselReader.EXTERNAL] ?: "EXTERNAL"} $it" },
			).joinToString(", ")
			CounselAttachmentResponse(
				rs.getLong("id"), rs.getString("name").orEmpty(), rs.getString("file").orEmpty(), statuses[status] ?: status, link,
				rs.instant("create_time"), rs.getString("first_name").orEmpty(), rs.getBoolean("isdeleted"),
			)
		}
	}

	fun opinions(schema: String, viewCode: String): CounselOpinionResponse? = read(schema, viewCode) { jdbc, p ->
		val statuses = bizEnums.labels("BIZ_COUNSEL_CIR_STATUS")
		val circulations = jdbc.query(
			"""
			select c.id, c.status, c.request_comment, c.comment, c.active, c.create_time, c.update_time, c.isdeleted,
			       u.first_name as name, ru.first_name as requester
			from counsel_bcounsel_circulation c
			left join main_userprofile up on up.id = c.userprofile_id
			left join users_user u on u.id = up.user_id
			left join main_userprofile rp on rp.id = c.create_userprofile_id
			left join users_user ru on ru.id = rp.user_id
			where c.counsel_id = :id
			order by c.create_time, c.id
			""".trimIndent(),
			p,
		) { rs, _ ->
			val status = rs.getString("status").orEmpty()
			CounselCirculationResponse(
				rs.getLong("id"), rs.getString("name").orEmpty(), statuses[status] ?: status, status,
				rs.getString("request_comment").orEmpty(), rs.getString("comment").orEmpty(), rs.getBoolean("active"),
				rs.getString("requester").orEmpty(), rs.instant("create_time"), rs.instant("update_time"), rs.getBoolean("isdeleted"),
			)
		}
		val comments = jdbc.query(
			"""
			select m.id, m.counsel_external_lawyer_id, m.comment, m.create_time, m.isdeleted, u.first_name
			from counsel_bcounsel_external_lawyer_comments m
			join counsel_bcounsel_external_lawyer e on e.id = m.counsel_external_lawyer_id
			left join main_userprofile up on up.id = m.create_userprofile_id
			left join users_user u on u.id = up.user_id
			where e.counsel_id = :id
			order by m.create_time, m.id
			""".trimIndent(),
			p,
		) { rs, _ ->
			rs.getLong("counsel_external_lawyer_id") to CounselLawyerCommentResponse(
				rs.getLong("id"), rs.getString("first_name").orEmpty(), rs.getString("comment").orEmpty(), rs.instant("create_time"), rs.getBoolean("isdeleted"),
			)
		}.groupBy({ it.first }, { it.second })
		val lawyers = jdbc.query(
			"""
			select e.id, e.reviewer_request_comment, e.create_time, e.isdeleted, l.name, u.first_name as user_name, ru.first_name as requester
			from counsel_bcounsel_external_lawyer e
			join manage_blawfirmuserprofile l on l.id = e.lawfirm_userprofile_id
			left join main_userprofile up on up.id = l.user_profile_id
			left join users_user u on u.id = up.user_id
			left join main_userprofile rp on rp.id = e.create_userprofile_id
			left join users_user ru on ru.id = rp.user_id
			where e.counsel_id = :id
			order by e.create_time, e.id
			""".trimIndent(),
			p,
		) { rs, _ ->
			val id = rs.getLong("id")
			CounselExternalLawyerResponse(
				id, rs.getString("user_name") ?: rs.getString("name").orEmpty(), rs.getString("reviewer_request_comment").orEmpty(),
				rs.getString("requester").orEmpty(), rs.instant("create_time"), rs.getBoolean("isdeleted"), comments[id].orEmpty(),
			)
		}
		CounselOpinionResponse(circulations, lawyers)
	}

	private fun <T> read(schema: String, viewCode: String, block: (NamedParameterJdbcTemplate, Map<String, Any>) -> T): T? {
		val db = biz.ifAvailable ?: throw IllegalStateException("Biz DB 가 연결되어 있지 않습니다 (BIZ_DB_URL).")
		return db.forTenant(schema) { jdbc ->
			val id = jdbc.query("select id from counsel_bcounsel where view_code = :code order by isdeleted, id desc limit 1", mapOf("code" to viewCode)) { rs, _ -> rs.getLong(1) }.firstOrNull()
			id?.let { block(jdbc, mapOf("id" to it)) }
		}
	}

	private fun ResultSet.instant(column: String): Instant? = getTimestamp(column)?.toInstant()

	private fun ResultSet.number(column: String): Long? = (getObject(column) as? Number)?.toLong()
}
