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
	@Schema(description = "원본 파일의 저장 경로 (file_obj)") val fileObj: String,
	@Schema(description = "스캔 파일의 저장 경로 (scanfile_obj)") val scanFileObj: String,
	val classification: DocumentCode?,
	val type: DocumentCode?,
	val status: DocumentCode?,
	val reviewType: DocumentCode?,
	val reviewTitle: String,
	@Schema(description = "검토본처럼 딸린 문서의 원본 문서 ID") val parentId: Long?,
	@Schema(description = "다중 계약서 묶음 번호") val group: Int?,
)

/** 값과 이름. 이름은 enum 표에서 읽고, 표에 없으면 값을 그대로 쓴다 */
data class FileCode(val code: String, val label: String)

data class AttachmentFileResponse(
	@Schema(description = "main_battachment.id") val id: Long,
	val name: String,
	@Schema(description = "저장 경로 (atfile)") val path: String,
	val type: FileCode?,
	val showRange: FileCode?,
	val sendStatus: FileCode?,
	val createdAt: Instant?,
	val creator: String,
	val deleted: Boolean,
	val deletedAt: Instant?,
	val deleter: String,
)

data class ScanFileResponse(
	@Schema(description = "contract_brsdattachment.id") val id: Long,
	val name: String,
	@Schema(description = "저장 경로 (file)") val path: String,
	val createdAt: Instant?,
	val deleted: Boolean,
	@Schema(description = "삭제되지 않은 마지막 행. Biz 가 스캔본으로 쓰는 파일") val current: Boolean,
)

data class ContractFilesResponse(val attachments: List<AttachmentFileResponse>, val scans: List<ScanFileResponse>)

/**
 * 계약의 문서 행(contract_bdocument)을 만든 순서대로 읽는다 (조회 전용). 삭제·숨김 행도 포함한다.
 * 본문과 파일 내용은 크고 많아 읽지 않고 파일 이름과 저장 경로만 가져온다.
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
				select d.id, d.create_time, d.update_time, d.delete_time, d.isdeleted, d.ishide, d.file_name, d.scanfile_name, d.file_obj, d.scanfile_obj,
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
					fileObj = rs.getString("file_obj").orEmpty(),
					scanFileObj = rs.getString("scanfile_obj").orEmpty(),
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

	/** 계약의 첨부파일(main_battachment)과 스캔본 등록 파일(contract_brsdattachment). 삭제 포함, 최신순. 계약이 없으면 null */
	fun files(schema: String, viewCode: String): ContractFilesResponse? {
		val db = biz.ifAvailable ?: throw IllegalStateException("Biz DB 가 연결되어 있지 않습니다 (BIZ_DB_URL).")
		val types = labels("BIZ_ATTACHMENT_TYPE")
		val ranges = labels("BIZ_ATTACHMENT_SHOW_RANGE")
		val sends = labels("BIZ_ATTACHMENT_SEND_STATUS")
		return db.forTenant(schema) { jdbc ->
			val contractId = jdbc.query(
				"select id from contract_bcontract where view_code = :code order by isdeleted, id desc limit 1",
				mapOf("code" to viewCode),
			) { rs, _ -> rs.getLong(1) }.firstOrNull() ?: return@forTenant null
			val params = mapOf("cid" to contractId)

			val attachments = jdbc.query(
				"""
				select a.id, a.name, a.atfile, a.type, a.show_range_type, a.send_status, a.create_time, a.isdeleted, a.delete_time,
				       coalesce(nullif(cu.first_name, ''), a.create_outer_user_name) as creator,
				       coalesce(nullif(du.first_name, ''), a.delete_outer_user_name) as deleter
				from main_battachment a
				left join main_userprofile cp on cp.id = a.create_userprofile_id
				left join users_user cu on cu.id = cp.user_id
				left join main_userprofile dp on dp.id = a.delete_userprofile_id
				left join users_user du on du.id = dp.user_id
				where a.contract_id = :cid
				order by a.create_time desc, a.id desc
				""".trimIndent(),
				params,
			) { rs, _ ->
				val deleted = rs.getBoolean("isdeleted")
				AttachmentFileResponse(
					id = rs.getLong("id"),
					name = rs.getString("name").orEmpty(),
					path = rs.getString("atfile").orEmpty(),
					type = rs.fileCode("type", types),
					showRange = rs.fileCode("show_range_type", ranges),
					sendStatus = rs.fileCode("send_status", sends),
					createdAt = rs.getTimestamp("create_time")?.toInstant(),
					creator = rs.getString("creator").orEmpty(),
					deleted = deleted,
					// Biz 는 delete_time 에 기본값이 들어가 있어 삭제된 행에서만 뜻이 있다
					deletedAt = if (deleted) rs.getTimestamp("delete_time")?.toInstant() else null,
					deleter = if (deleted) rs.getString("deleter").orEmpty() else "",
				)
			}

			val scans = jdbc.query(
				"select id, name, file, create_time, isdeleted from contract_brsdattachment where contract_id = :cid order by id desc",
				params,
			) { rs, _ ->
				ScanFileResponse(rs.getLong("id"), rs.getString("name").orEmpty(), rs.getString("file").orEmpty(), rs.getTimestamp("create_time")?.toInstant(), rs.getBoolean("isdeleted"), false)
			}
			val current = scans.firstOrNull { !it.deleted }?.id
			ContractFilesResponse(attachments, scans.map { it.copy(current = it.id == current) })
		}
	}

	private fun ResultSet.fileCode(column: String, labels: Map<String, String>): FileCode? =
		getString(column)?.takeIf { it.isNotBlank() }?.let { FileCode(it, labels[it] ?: it) }

	private fun labels(setCode: String): Map<String, String> = enums.findDetail(setCode)?.values?.associate { it.code to it.label }.orEmpty()

	// Biz 는 파일이 없을 때 기본값 'filename' 이 남아 있는 행이 있다
	private fun fileName(value: String?): String = value?.takeUnless { it == "filename" }.orEmpty()

	private fun ResultSet.code(column: String, labels: Map<String, String>): DocumentCode? =
		(getObject(column) as? Number)?.toInt()?.let { DocumentCode(it, labels[it.toString()] ?: it.toString()) }
}
