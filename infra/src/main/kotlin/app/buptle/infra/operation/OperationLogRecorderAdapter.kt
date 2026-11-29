package app.buptle.infra.operation

import app.buptle.infra.company.CompanyEntity
import app.buptle.infra.user.ManagementUserEntity
import app.buptle.operation.log.OperationLogRecorder
import app.buptle.operation.log.OperationRecord
import app.buptle.operation.user.CurrentUserProvider
import jakarta.persistence.EntityManager
import java.time.Instant
import java.util.UUID
import org.springframework.stereotype.Repository
import org.springframework.transaction.annotation.Transactional

@Repository
class OperationLogRecorderAdapter(
	private val em: EntityManager,
	private val currentUser: CurrentUserProvider,
) : OperationLogRecorder {

	@Transactional
	override fun record(record: OperationRecord): Long {
		val actor = em.getReference(ManagementUserEntity::class.java, currentUser.currentUser().id)
		val log = OperationLogEntity(UUID.randomUUID(), actor, record.category1, record.type, Instant.now())
		log.category2 = record.category2
		log.ticketNumber = record.ticket.ifBlank { null }
		log.reason = record.reason
		log.requestData = mapOf("requester" to record.requester)
		log.resultData = mapOf("target" to record.targetId)
		em.createQuery("select c from CompanyEntity c where c.schemaName = :schema and c.servicePlatform = :platform", CompanyEntity::class.java)
			.setParameter("schema", record.schemaName).setParameter("platform", record.platform).resultList
			.forEach { log.companies.add(it) }
		val target = OperationTargetEntity(log, record.category1).also {
			it.externalTargetId = record.targetId
			it.targetData = mapOf("name" to record.targetName)
			it.beforeData = record.before
			it.afterData = record.after
			// 항목이 너무 많거나 값이 너무 길면 줄인다
			it.readonlyData = record.readonly?.entries?.take(MAX_READONLY)?.associate { (k, v) -> k.take(200) to v.take(2000) }?.takeIf { it.isNotEmpty() }
		}
		log.targets.add(target)
		em.persist(log)
		em.flush()
		return checkNotNull(log.id)
	}

	private companion object {
		const val MAX_READONLY = 100
	}
}
