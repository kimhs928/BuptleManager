package app.buptle.buptlebiz.counsel

import tools.jackson.databind.ObjectMapper
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.PatchMapping
import org.springframework.web.bind.annotation.PostMapping
import jakarta.validation.Valid
import app.buptle.operation.log.OperationSubCategory
import app.buptle.operation.log.OperationRecord
import app.buptle.operation.log.OperationLogRecorder
import app.buptle.core.api.ChangeResponse
import app.buptle.core.api.AuditRequest
import app.buptle.company.domain.CompanyRepository
import app.buptle.company.domain.ServicePlatform
import app.buptle.core.api.ListResponse
import app.buptle.core.api.PageResponse
import app.buptle.core.error.BusinessException
import app.buptle.core.error.CommonErrorCode
import app.buptle.operation.log.OperationCategory
import app.buptle.operation.log.OperationHistoryRepository
import app.buptle.operation.log.OperationType
import io.swagger.v3.oas.annotations.Operation
import io.swagger.v3.oas.annotations.Parameter
import io.swagger.v3.oas.annotations.media.Schema
import io.swagger.v3.oas.annotations.tags.Tag
import jakarta.validation.constraints.Max
import jakarta.validation.constraints.Min
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController

/** Biz 고객사의 자문 조회와 수정. 수정한 내용은 작업 이력에 남긴다. */
@Tag(name = "특정 고객사 > 자문 정보")
@RestController
@RequestMapping("/api/biz/companies/{schemaName}/counsels")
class CounselController(
	private val companies: CompanyRepository,
	private val reader: BizCounselReader,
	private val process: BizCounselProcessReader,
	private val history: OperationHistoryRepository,
	private val writer: BizCounselWriter,
	private val extra: BizCounselExtraReader,
	private val recorder: OperationLogRecorder,
	private val json: ObjectMapper,
) {

	@Operation(summary = "자문 부가 정보", description = "계열사, 언어, 완료 예정 · 완료 일시, 연관 사건, 태그, 비용.")
	@GetMapping("/{id}/extra")
	fun extra(@PathVariable schemaName: String, @PathVariable id: String): CounselBasicExtraResponse {
		requireBizCompany(schemaName)
		return extra.basic(schemaName, id) ?: notFoundCounsel()
	}

	@Operation(summary = "자문 첨부파일", description = "삭제 포함, 최신순.")
	@GetMapping("/{id}/attachments")
	fun attachments(@PathVariable schemaName: String, @PathVariable id: String): ListResponse<CounselAttachmentResponse> {
		requireBizCompany(schemaName)
		val items = extra.attachments(schemaName, id) ?: notFoundCounsel()
		return ListResponse(items, items.size.toLong())
	}

	@Operation(summary = "자문 회람 · 외부변호사 의견")
	@GetMapping("/{id}/opinions")
	fun opinions(@PathVariable schemaName: String, @PathVariable id: String): CounselOpinionResponse {
		requireBizCompany(schemaName)
		return extra.opinions(schemaName, id) ?: notFoundCounsel()
	}

	@Operation(summary = "자문 질문 · 답변", description = "질문 · 답변과 댓글. 삭제 포함, 만든 순서.")
	@GetMapping("/{id}/comments")
	fun comments(@PathVariable schemaName: String, @PathVariable id: String): ListResponse<CounselCommentResponse> {
		requireBizCompany(schemaName)
		val items = process.comments(schemaName, id) ?: notFoundCounsel()
		return ListResponse(items, items.size.toLong())
	}

	@Operation(summary = "자문 기본 정보 수정")
	@PatchMapping("/{id}")
	fun update(@PathVariable schemaName: String, @PathVariable id: String, @Valid @RequestBody request: CounselUpdateRequest): ChangeResponse<CounselDetailResponse> {
		requireBizCompany(schemaName)
		fun find() = reader.detail(schemaName, id) ?: notFoundCounsel()
		val before = find()
		val changed = writer.update(schemaName, id, request) ?: notFoundCounsel()
		val after = find()
		val logs = record(schemaName, OperationSubCategory.COUNSEL_BASIC, OperationType.UPDATE, id, after.name, changed, toMap(before) - "updatedAt", toMap(after) - "updatedAt", request.audit)
		return ChangeResponse(after, changed, logs)
	}

	@Operation(summary = "자문 담당자 교체", description = "한 역할을 다른 사내 유저에게 넘긴다. 기존 사람은 그 역할에서 빠진다.")
	@PostMapping("/{id}/members/replace")
	fun replaceMember(
		@PathVariable schemaName: String,
		@PathVariable id: String,
		@Valid @RequestBody request: CounselMemberReplaceRequest,
	): ChangeResponse<List<CounselMemberResponse>> {
		val company = requireBizCompany(schemaName)
		val counsel = reader.detail(schemaName, id) ?: notFoundCounsel()
		val old = reader.members(schemaName, id, company.name)?.firstOrNull { it.id == request.memberId } ?: throw BusinessException(CommonErrorCode.NOT_FOUND, "참여 유저를 찾을 수 없습니다.")
		val newId = writer.replaceMember(schemaName, id, request) ?: notFoundCounsel()
		val after = reader.members(schemaName, id, company.name) ?: notFoundCounsel()
		val new = after.firstOrNull { it.id == newId } ?: notFoundCounsel()
		val logs = record(
			schemaName, OperationSubCategory.COUNSEL_MEMBER, OperationType.UPDATE, id, counsel.name, 1,
			mapOf(request.role to "${old.name} (${old.email})"), mapOf(request.role to "${new.name} (${new.email})"), request.audit,
		)
		return ChangeResponse(after, 1, logs)
	}

	@Operation(summary = "자문 참여 유저 수정", description = "부서 · 전화번호는 유저 정보라 다른 화면에도 반영된다.")
	@PatchMapping("/{id}/members/{memberId}")
	fun updateMember(
		@PathVariable schemaName: String,
		@PathVariable id: String,
		@PathVariable memberId: String,
		@Valid @RequestBody request: CounselMemberUpdateRequest,
	): ChangeResponse<CounselMemberResponse> {
		val company = requireBizCompany(schemaName)
		val counsel = reader.detail(schemaName, id) ?: notFoundCounsel()
		fun find() = reader.members(schemaName, id, company.name)?.firstOrNull { it.id == memberId } ?: throw BusinessException(CommonErrorCode.NOT_FOUND, "참여 유저를 찾을 수 없습니다.")
		val before = find()
		val changed = writer.updateMember(schemaName, id, memberId, request) ?: notFoundCounsel()
		val after = find()
		val readonly = request.audit.readonly.orEmpty() + ("대상 유저" to "${after.name} (${after.email})")
		val logs = record(schemaName, OperationSubCategory.COUNSEL_MEMBER, OperationType.UPDATE, id, counsel.name, changed, toMap(before) - "updatedAt", toMap(after) - "updatedAt", request.audit.copy(readonly = readonly))
		return ChangeResponse(after, changed, logs)
	}

	@Operation(summary = "자문 히스토리 수정", description = "수정 가능: 액션 유저, 일자, 삭제 유무, 코멘트.")
	@PatchMapping("/{id}/history/{historyId}")
	fun updateHistory(
		@PathVariable schemaName: String,
		@PathVariable id: String,
		@PathVariable historyId: String,
		@Valid @RequestBody request: CounselHistoryUpdateRequest,
	): ChangeResponse<CounselHistoryResponse> {
		requireBizCompany(schemaName)
		val counsel = reader.detail(schemaName, id) ?: notFoundCounsel()
		fun find() = process.history(schemaName, id)?.firstOrNull { it.id == historyId } ?: throw BusinessException(CommonErrorCode.NOT_FOUND, "히스토리를 찾을 수 없습니다.")
		val before = find()
		val changed = writer.updateHistory(schemaName, id, historyId, request) ?: notFoundCounsel()
		val after = find()
		val logs = record(schemaName, OperationSubCategory.COUNSEL_PROCESS_HISTORY_EMAIL, OperationType.UPDATE, id, counsel.name, changed, toMap(before) - "body", toMap(after) - "body", request.audit)
		return ChangeResponse(after, changed, logs)
	}

	@Operation(summary = "자문 질문 · 답변 수정", description = "삭제 유무만 바꾼다. 본문은 암호화해 저장돼 수정하지 않는다.")
	@PatchMapping("/{id}/comments/{commentId}")
	fun updateComment(
		@PathVariable schemaName: String,
		@PathVariable id: String,
		@PathVariable commentId: String,
		@Valid @RequestBody request: CounselContentUpdateRequest,
	): ChangeResponse<CounselCommentResponse> {
		requireBizCompany(schemaName)
		val counsel = reader.detail(schemaName, id) ?: notFoundCounsel()
		val contentId = commentId.removePrefix("c").toLongOrNull() ?: notFoundCounsel()
		val before = findComment(schemaName, id, commentId)
		val changed = writer.updateContent(schemaName, id, contentId, request) ?: notFoundCounsel()
		val after = findComment(schemaName, id, commentId)
		val logs = record(schemaName, OperationSubCategory.COUNSEL_COMMENT, OperationType.UPDATE, id, counsel.name, changed, mapOf("deleted" to before.deleted), mapOf("deleted" to after.deleted), request.audit)
		return ChangeResponse(after, changed, logs)
	}

	@Operation(summary = "자문 댓글 수정", description = "내용과 삭제 유무.")
	@PatchMapping("/{id}/comments/{commentId}/replies/{replyId}")
	fun updateReply(
		@PathVariable schemaName: String,
		@PathVariable id: String,
		@PathVariable commentId: String,
		@PathVariable replyId: String,
		@Valid @RequestBody request: CounselReplyUpdateRequest,
	): ChangeResponse<CounselReplyResponse> {
		requireBizCompany(schemaName)
		val counsel = reader.detail(schemaName, id) ?: notFoundCounsel()
		val contentId = commentId.removePrefix("c").toLongOrNull() ?: notFoundCounsel()
		val rowId = replyId.removePrefix("r").toLongOrNull() ?: notFoundCounsel()
		fun find() = findComment(schemaName, id, commentId).replies.firstOrNull { it.id == replyId } ?: throw BusinessException(CommonErrorCode.NOT_FOUND, "댓글을 찾을 수 없습니다.")
		val before = find()
		val changed = writer.updateReply(schemaName, id, contentId, rowId, request) ?: notFoundCounsel()
		val after = find()
		val logs = record(schemaName, OperationSubCategory.COUNSEL_COMMENT, OperationType.UPDATE, id, counsel.name, changed, toMap(before), toMap(after), request.audit)
		return ChangeResponse(after, changed, logs)
	}

	private fun findComment(schemaName: String, id: String, commentId: String) =
		process.comments(schemaName, id)?.firstOrNull { it.id == commentId } ?: throw BusinessException(CommonErrorCode.NOT_FOUND, "질문 · 답변을 찾을 수 없습니다.")

	@Suppress("UNCHECKED_CAST")
	private fun toMap(o: Any): Map<String, Any?> = json.convertValue(o, Map::class.java) as Map<String, Any?>

	/** 바뀐 항목만 전/후 값으로 작업 이력에 남긴다. 바뀐 것이 없으면 남기지 않는다 */
	private fun record(
		schemaName: String, sub: OperationSubCategory, type: OperationType, counselId: String, name: String, changed: Int,
		before: Map<String, Any?>?, after: Map<String, Any?>, audit: AuditRequest,
	): List<Long> {
		if (changed == 0) return emptyList()
		val keys = after.keys.filter { before == null || before[it] != after[it] }
		return listOf(
			recorder.record(
				OperationRecord(
					ServicePlatform.BUPTLE_BIZ, schemaName, OperationCategory.COUNSEL, sub, type, counselId, name,
					before?.let { b -> keys.associateWith { b[it] } }, keys.associateWith { after[it] },
					audit.ticket.trim(), audit.requester.trim(), audit.reason.trim(), audit.readonly,
				),
			),
		)
	}

	private fun requireBizCompany(schemaName: String) =
		companies.findBySchemaName(schemaName)?.takeIf { it.platform == ServicePlatform.BUPTLE_BIZ }
			?: throw BusinessException(CommonErrorCode.NOT_FOUND, "고객사를 찾을 수 없습니다.")

	private fun notFoundCounsel(): Nothing = throw BusinessException(CommonErrorCode.NOT_FOUND, "자문을 찾을 수 없습니다.")

	@Operation(summary = "자문 검색", description = "자문 ID 또는 자문명 검색. 최근 작업한 자문은 GET /recent 로 따로 조회한다.")
	@GetMapping
	fun search(
		@PathVariable schemaName: String,
		@Parameter(description = "자문 ID 또는 자문명 부분 일치") @RequestParam(required = false) q: String?,
		@Parameter(description = "삭제된 자문 포함") @RequestParam(defaultValue = "false") includeDeleted: Boolean,
		@RequestParam(defaultValue = "1") @Min(1) page: Int,
		@RequestParam(defaultValue = "10") @Min(1) @Max(100) size: Int,
	): PageResponse<CounselSummaryResponse> {
		requireBizCompany(schemaName)
		return reader.search(schemaName, q, includeDeleted, page, size)
	}

	@Operation(summary = "최근 작업한 자문", description = "BuptleManager 작업 이력에서 이 고객사의 자문 대상 작업을 자문별 가장 최근 작업 하나씩, 최신순으로 준다.")
	@GetMapping("/recent")
	fun recent(
		@PathVariable schemaName: String,
		@Parameter(description = "가져올 건수 (기본 10, 최대 50)") @RequestParam(defaultValue = "10") @Min(1) @Max(50) limit: Int,
	): ListResponse<RecentCounselResponse> {
		requireBizCompany(schemaName)
		val items = history.findRecentTargets(ServicePlatform.BUPTLE_BIZ, schemaName, OperationCategory.COUNSEL, limit).map {
			RecentCounselResponse(it.targetId, it.name.orEmpty(), it.lastType, it.lastOperatedAt, it.operatorName)
		}
		return ListResponse(items, items.size.toLong())
	}

	@Operation(summary = "자문 기본 정보")
	@GetMapping("/{id}")
	fun detail(@PathVariable schemaName: String, @PathVariable id: String): CounselDetailResponse {
		requireBizCompany(schemaName)
		return reader.detail(schemaName, id) ?: notFoundCounsel()
	}

	@Operation(summary = "자문 참여 유저", description = "요청자·승인자·관련인·회람인·외부 변호사를 사람 단위로 합쳐 준다. 삭제된 참여자도 deleted 로 구분해 포함한다.")
	@GetMapping("/{id}/members")
	fun members(@PathVariable schemaName: String, @PathVariable id: String): ListResponse<CounselMemberResponse> {
		val company = requireBizCompany(schemaName)
		val items = reader.members(schemaName, id, company.name) ?: notFoundCounsel()
		return ListResponse(items, items.size.toLong())
	}

	@Operation(summary = "자문 프로세스 설정과 단계 안내")
	@GetMapping("/{id}/process")
	fun process(@PathVariable schemaName: String, @PathVariable id: String): CounselProcessResponse {
		requireBizCompany(schemaName)
		return process.process(schemaName, id) ?: notFoundCounsel()
	}

	@Operation(summary = "자문 진행 히스토리", description = "시간 오름차순. 이메일 수신 이력은 /emails 로 따로 준다.")
	@GetMapping("/{id}/history")
	fun history(@PathVariable schemaName: String, @PathVariable id: String): ListResponse<CounselHistoryResponse> {
		requireBizCompany(schemaName)
		val items = process.history(schemaName, id) ?: notFoundCounsel()
		return ListResponse(items, items.size.toLong())
	}

	@Operation(summary = "자문 이메일 정보", description = "최신순. 스마트 이메일로 수신한 메일이다.")
	@GetMapping("/{id}/emails")
	fun emails(@PathVariable schemaName: String, @PathVariable id: String): ListResponse<CounselEmailResponse> {
		requireBizCompany(schemaName)
		val items = process.emails(schemaName, id) ?: notFoundCounsel()
		return ListResponse(items, items.size.toLong())
	}
}

data class RecentCounselResponse(
	val counselId: String,
	@Schema(description = "작업 당시 기록된 자문명. 기록이 없으면 빈 문자열")
	val name: String,
	@Schema(description = "그 자문에 한 가장 최근 작업", example = "UPDATE")
	val lastOperation: OperationType,
	@Schema(description = "가장 최근 작업 시각(UTC)")
	val operatedAt: java.time.Instant,
	@Schema(description = "작업자 이름")
	val operator: String,
)
