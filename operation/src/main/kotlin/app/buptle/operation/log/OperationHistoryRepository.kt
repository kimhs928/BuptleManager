package app.buptle.operation.log

import app.buptle.company.domain.ServicePlatform
import java.time.Instant

/** 작업 이력에서 찾은 최근 작업 대상 1건 (같은 대상은 가장 최근 작업 하나만) */
data class RecentTarget(
	/** Buptle Cloud 쪽 대상 ID (계약 ID 등) */
	val targetId: String,
	/** 작업 당시 스냅샷에 남은 이름. 없으면 null */
	val name: String?,
	val lastType: OperationType,
	val lastOperatedAt: Instant,
	val operatorName: String,
)

/** 작업 이력 1건 (처리 내역 화면용). 대상은 보통 1건이라 첫 번째 대상만 담는다 */
data class OperationHistoryItem(
	val id: Long,
	val occurredAt: Instant,
	val actorName: String,
	val ticket: String?,
	val zendeskTicketId: String?,
	val reason: String?,
	val category1: OperationCategory,
	val category2: OperationSubCategory?,
	val type: OperationType,
	/** 작업 대상 고객사. 고객사와 무관한 작업이면 null */
	val platform: ServicePlatform?,
	val schemaName: String?,
	val companyName: String?,
	val targetId: String?,
	val targetName: String?,
	val before: Map<String, Any?>?,
	val after: Map<String, Any?>?,
	/** 팝업에 '수정불가'로 보였던 값 */
	val readonly: Map<String, String>?,
)

interface OperationHistoryRepository {
	/**
	 * 작업 이력을 최신순으로 [limit] 건 찾는다. 조건은 주어진 것만 적용한다.
	 * [schemaName] 은 [platform] 과 함께 그 고객사를 대상으로 한 작업, [targetId] 는 대상 ID(계약 ID 등)가 같은 작업.
	 */
	fun findHistory(platform: ServicePlatform?, schemaName: String?, category: OperationCategory?, targetId: String?, limit: Int): List<OperationHistoryItem>

	/** 고객사에서 [category] 대상으로 작업한 이력 중 대상별 가장 최근 작업을 최신순으로 [limit] 건 찾는다. */
	fun findRecentTargets(platform: ServicePlatform, schemaName: String, category: OperationCategory, limit: Int): List<RecentTarget>
}
