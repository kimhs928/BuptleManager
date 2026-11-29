package app.buptle.operation

import app.buptle.company.domain.ServicePlatform
import app.buptle.core.api.ListResponse
import app.buptle.operation.log.OperationCategory
import app.buptle.operation.log.OperationHistoryItem
import app.buptle.operation.log.OperationHistoryRepository
import io.swagger.v3.oas.annotations.Operation
import io.swagger.v3.oas.annotations.media.Schema
import io.swagger.v3.oas.annotations.tags.Tag
import jakarta.validation.constraints.Max
import jakarta.validation.constraints.Min
import java.time.Instant
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController

data class CodeLabel(val code: String, val label: String)

data class HistoryResponse(
	val id: Long,
	val occurredAt: Instant,
	@Schema(description = "작업자(운영관리 유저) 이름") val actor: String,
	@Schema(description = "Zendesk 티켓 번호") val ticket: String?,
	val zendeskTicketId: String?,
	@Schema(description = "작업 사유") val reason: String?,
	@Schema(description = "작업 대상 영역 (category1)") val category1: CodeLabel,
	@Schema(description = "작업 대상 세부 영역 (category2). 세부 영역을 나누기 전의 이력은 null") val category2: CodeLabel?,
	val type: CodeLabel,
	val platform: ServicePlatform?,
	val schemaName: String?,
	val companyName: String?,
	@Schema(description = "대상 ID (계약 ID 등)") val targetId: String?,
	@Schema(description = "작업 당시 대상 이름") val targetName: String?,
	@Schema(description = "바뀐 항목의 수정 전 값 (항목 → 값)") val before: Map<String, Any?>?,
	@Schema(description = "바뀐 항목의 수정 후 값 (항목 → 값)") val after: Map<String, Any?>?,
	@Schema(description = "팝업에 '수정불가'로 보인 값 (항목 이름 → 값)") val readonly: Map<String, String>?,
) {
	companion object {
		fun from(i: OperationHistoryItem) = HistoryResponse(
			i.id, i.occurredAt, i.actorName, i.ticket, i.zendeskTicketId, i.reason,
			CodeLabel(i.category1.name, i.category1.label),
			i.category2?.let { CodeLabel(it.name, it.label) },
			CodeLabel(i.type.name, i.type.label),
			i.platform, i.schemaName, i.companyName, i.targetId, i.targetName, i.before, i.after, i.readonly,
		)
	}
}

/** 운영관리에서 한 작업 이력(처리 내역) 조회 */
@Tag(name = "변경 히스토리")
@RestController
@RequestMapping("/api/history")
class OperationHistoryController(
	private val history: OperationHistoryRepository,
) {

	@Operation(
		summary = "처리 내역 목록",
		description = "최신순. 고객사(platform + schema), 대상 영역, 대상 ID 로 좁힐 수 있다. 조건을 주지 않으면 전체에서 최신 limit 건.",
	)
	@GetMapping
	fun list(
		@RequestParam(required = false) platform: ServicePlatform?,
		@RequestParam(name = "schema", required = false) schemaName: String?,
		@RequestParam(required = false) category: OperationCategory?,
		@RequestParam(required = false) targetId: String?,
		@RequestParam(defaultValue = "500") @Min(1) @Max(MAX_LIMIT) limit: Int,
	): ListResponse<HistoryResponse> {
		val items = history.findHistory(platform, schemaName?.takeIf { it.isNotBlank() }, category, targetId?.takeIf { it.isNotBlank() }, limit).map(HistoryResponse::from)
		return ListResponse(items, items.size.toLong())
	}

	private companion object {
		const val MAX_LIMIT = 1000L
	}
}
