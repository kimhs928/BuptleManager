package app.buptle.infra.operation

import app.buptle.company.domain.ServicePlatform
import app.buptle.operation.log.OperationCategory
import app.buptle.operation.log.OperationHistoryItem
import app.buptle.operation.log.OperationHistoryRepository
import app.buptle.operation.log.OperationRecord
import app.buptle.operation.log.RecentTarget
import jakarta.persistence.EntityManager
import org.springframework.stereotype.Repository
import org.springframework.transaction.annotation.Transactional

@Repository
@Transactional(readOnly = true)
class OperationHistoryRepositoryAdapter(
	private val em: EntityManager,
) : OperationHistoryRepository {

	override fun findHistory(platform: ServicePlatform?, schemaName: String?, category: OperationCategory?, targetId: String?, limit: Int): List<OperationHistoryItem> {
		val where = mutableListOf<String>()
		val params = mutableMapOf<String, Any>()
		if (schemaName != null) {
			where += "exists (select 1 from l.companies c where c.schemaName = :schema" + (if (platform != null) " and c.servicePlatform = :platform" else "") + ")"
			params["schema"] = schemaName
			if (platform != null) params["platform"] = platform
		} else if (platform != null) {
			where += "exists (select 1 from l.companies c where c.servicePlatform = :platform)"
			params["platform"] = platform
		}
		if (category != null) {
			where += "l.category1 = :category"
			params["category"] = category
		}
		if (targetId != null) {
			where += "exists (select 1 from l.targets t where t.externalTargetId = :targetId)"
			params["targetId"] = targetId
		}
		val query = em.createQuery(
			"select l from OperationLogEntity l join fetch l.actor" + (if (where.isEmpty()) "" else " where " + where.joinToString(" and ")) + " order by l.occurredAt desc, l.id desc",
			OperationLogEntity::class.java,
		)
		params.forEach { (k, v) -> query.setParameter(k, v) }
		return query.setMaxResults(limit).resultList.map { l ->
			val company = l.companies.firstOrNull()
			val target = l.targets.firstOrNull()
			OperationHistoryItem(
				id = checkNotNull(l.id),
				occurredAt = l.occurredAt,
				// 자동 작업은 작업 유저 자리에 개발 계정이 들어가 있어 '시스템' 으로 보여 준다
				actorName = if (l.requestData?.get("requester") == OperationRecord.SYSTEM_REQUESTER) "시스템" else l.actor.name,
				ticket = l.ticketNumber,
				zendeskTicketId = l.zendeskTicketId,
				reason = l.reason,
				category1 = l.category1,
				category2 = l.category2,
				type = l.type,
				platform = company?.servicePlatform,
				schemaName = company?.schemaName,
				companyName = company?.companyName,
				targetId = target?.externalTargetId,
				targetName = (target?.targetData?.get("name") ?: target?.afterData?.get("name")) as? String,
				before = target?.beforeData,
				after = target?.afterData,
				readonly = target?.readonlyData,
			)
		}
	}

	override fun findRecentTargets(platform: ServicePlatform, schemaName: String, category: OperationCategory, limit: Int): List<RecentTarget> {
		// 같은 대상이 여러 번 나오므로 넉넉히 읽은 뒤 대상별 최신 1건만 남긴다
		val rows = em.createQuery(
			"""
			select t from OperationTargetEntity t
			join fetch t.operationLog l
			join fetch l.actor
			join l.companies c
			where t.targetType = :category and t.externalTargetId is not null
			  and c.schemaName = :schema and c.servicePlatform = :platform
			order by l.occurredAt desc, t.id desc
			""".trimIndent(),
			OperationTargetEntity::class.java,
		)
			.setParameter("category", category)
			.setParameter("schema", schemaName)
			.setParameter("platform", platform)
			.setMaxResults(limit * FETCH_FACTOR)
			.resultList

		return rows
			.distinctBy { it.externalTargetId }
			.take(limit)
			.map {
				val log = it.operationLog
				RecentTarget(
					targetId = it.externalTargetId!!,
					name = (it.targetData?.get("name") ?: it.afterData?.get("name")) as? String,
					lastType = log.type,
					lastOperatedAt = log.occurredAt,
					operatorName = log.actor.name,
				)
			}
	}

	private companion object {
		const val FETCH_FACTOR = 20
	}
}
