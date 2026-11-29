package app.buptle.buptlebiz.contract

import app.buptle.buptlebiz.db.BizDatabase
import app.buptle.operation.enums.EnumCatalogRepository
import io.swagger.v3.oas.annotations.media.Schema
import java.sql.ResultSet
import java.time.Instant
import org.springframework.beans.factory.ObjectProvider
import org.springframework.stereotype.Component

/** 구분값 하나. 이름은 enum 표에서 읽고, 표에 없으면 코드를 그대로 쓴다 */
data class DocumentCode(val code: Int, val label: String)

data class DocumentVersionResponse(
	@Schema(description = "contract_bdocument.id. 히스토리의 doc_id 와 연결된다") val id: Long,
	val createdAt: Instant?,
	val updatedAt: Instant?,
	val deletedAt: Instant?,
	val deleted: Boolean,
	@Schema(description = "다중 계약서에서 화면에서 가린 문서 (ishide)") val hidden: Boolean,
	@Schema(description = "만든 참여자 이름") val creator: String,
	val fileName: String,
	val scanFileName: String,
	val classification: DocumentCode?,
	val type: DocumentCode?,
	val status: DocumentCode?,
	val reviewType: DocumentCode?,
	val reviewTitle: String,
	@Schema(description = "검토본처럼 딸린 문서의 원본 문서 ID") val parentId: Long?,
	@Schema(description = "다중 계약서 묶음 번호") val group: Int?,
)

/**
 * 계약의 문서 행(contract_bdocument)을 만든 순서대로 읽는다 (조회 전용). 삭제·숨김 행도 포함한다.
 * 본문과 파일 내용은 크고 많아 읽지 않고 파일 이름만 가져온다.
 */
@Component
class BizDocumentVersionReader(
	private val biz: ObjectProvider<BizDatabase>,
	private val enums: EnumCatalogRepository,
) {

	/** 계약(view_code)이 없으면 null */
	fun versions(schema: String, viewCode: String): List<DocumentVersionResponse>? {
		val db = biz.ifAvailable ?: throw IllegalStateException("Biz DB 가 연결되어 있지 않습니다 (BIZ_DB_URL).")
		val classifications = labels("BIZ_DOCUMENT_CLASSIFICATION")
		val types = labels("BIZ_DOCUMENT_TYPE")
		val statuses = labels("BIZ_DOCUMENT_STATUS")
		val reviews = labels("BIZ_DOCUMENT_REVIEW_TYPE")
		return db.forTenant(schema) { jdbc ->
			val contractId = jdbc.query(
				"select id from contract_bcontract where view_code = :code order by isdeleted, id desc limit 1",
				mapOf("code" to viewCode),
			) { rs, _ -> rs.getLong(1) }.firstOrNull() ?: return@forTenant null

			jdbc.query(
				"""
				select d.id, d.create_time, d.update_time, d.delete_time, d.isdeleted, d.ishide, d.file_name, d.scanfile_name,
				       d.classification, d.type, d.status, d.review_type, d.review_title, d.parent_id, d."group" as doc_group,
				       coalesce(nullif(u.first_name, ''), ct.name) as creator
				from contract_bdocument d
				left join contract_bcontractor ct on ct.id = d.contractor_id
				left join users_user u on u.id = ct.user_id
				where d.contract_id = :cid
				order by d.create_time, d.id
				""".trimIndent(),
				mapOf("cid" to contractId),
			) { rs, _ ->
				DocumentVersionResponse(
					id = rs.getLong("id"),
					createdAt = rs.getTimestamp("create_time")?.toInstant(),
					updatedAt = rs.getTimestamp("update_time")?.toInstant(),
					deletedAt = rs.getTimestamp("delete_time")?.toInstant(),
					deleted = rs.getBoolean("isdeleted"),
					hidden = rs.getBoolean("ishide"),
					creator = rs.getString("creator").orEmpty(),
					fileName = fileName(rs.getString("file_name")),
					scanFileName = fileName(rs.getString("scanfile_name")),
					classification = rs.code("classification", classifications),
					type = rs.code("type", types),
					status = rs.code("status", statuses),
					reviewType = rs.code("review_type", reviews),
					reviewTitle = rs.getString("review_title").orEmpty(),
					parentId = (rs.getObject("parent_id") as? Number)?.toLong(),
					group = (rs.getObject("doc_group") as? Number)?.toInt(),
				)
			}
		}
	}

	private fun labels(setCode: String): Map<String, String> = enums.findDetail(setCode)?.values?.associate { it.code to it.label }.orEmpty()

	// Biz 는 파일이 없을 때 기본값 'filename' 이 남아 있는 행이 있다
	private fun fileName(value: String?): String = value?.takeUnless { it == "filename" }.orEmpty()

	private fun ResultSet.code(column: String, labels: Map<String, String>): DocumentCode? =
		(getObject(column) as? Number)?.toInt()?.let { DocumentCode(it, labels[it.toString()] ?: it.toString()) }
}
