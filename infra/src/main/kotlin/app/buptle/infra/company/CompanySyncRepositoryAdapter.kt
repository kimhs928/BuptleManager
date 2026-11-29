package app.buptle.infra.company

import app.buptle.company.domain.CompanyChange
import app.buptle.company.domain.CompanySnapshot
import app.buptle.company.domain.CompanySyncRepository
import app.buptle.company.domain.CompanySyncResult
import app.buptle.company.domain.ServicePlatform
import java.time.Instant
import java.time.temporal.ChronoUnit
import org.slf4j.LoggerFactory
import org.springframework.stereotype.Repository
import org.springframework.transaction.annotation.Transactional

@Repository
class CompanySyncRepositoryAdapter(
	private val companies: CompanyJpaRepository,
) : CompanySyncRepository {

	private val log = LoggerFactory.getLogger(javaClass)

	@Transactional
	override fun sync(platform: ServicePlatform, snapshots: List<CompanySnapshot>, syncedAt: Instant): CompanySyncResult {
		// 고객사는 스키마명으로 식별한다
		val bySchema = companies.findAll().associateBy { it.schemaName }
		val existing = bySchema.values.filter { it.servicePlatform == platform }.associateBy { it.schemaName }
		var created = 0
		var updated = 0
		var unchanged = 0
		val changes = mutableListOf<CompanyChange>()

		for (s in snapshots) {
			val entity = existing[s.schemaName]
			if (entity == null) {
				// 스키마명은 서비스 구분과 상관없이 하나다
				if (s.schemaName in bySchema) {
					log.warn("고객사 동기화 건너뜀: {} (다른 서비스 구분에 같은 스키마명이 있음)", s.schemaName)
					continue
				}
				val added = CompanyEntity(s.schemaName, s.domain, s.name, platform).also { apply(it, s, syncedAt) }
				companies.save(added)
				created++
				changes += CompanyChange(s.schemaName, s.name, true, null, values(added).filterValues { it != null })
			} else {
				val before = values(entity)
				entity.domain = s.domain
				entity.companyName = s.name
				apply(entity, s, syncedAt)
				val after = values(entity)
				val keys = after.keys.filter { before[it] != after[it] }
				if (keys.isEmpty()) {
					unchanged++
				} else {
					updated++
					changes += CompanyChange(s.schemaName, s.name, false, keys.associateWith { before[it] }, keys.associateWith { after[it] })
				}
			}
		}

		val live = snapshots.map { it.schemaName }.toSet()
		val deactivated = existing.values.filter { it.schemaName !in live && it.active }.onEach {
			it.active = false
			it.syncedAt = syncedAt
			changes += CompanyChange(it.schemaName, it.companyName, false, mapOf(ACTIVE to "활성"), mapOf(ACTIVE to "비활성"))
		}.map { it.schemaName }
		if (deactivated.isNotEmpty()) log.warn("운영 DB 에 없는 {} 고객사를 비활성으로 바꿈: {}", platform, deactivated)
		return CompanySyncResult(snapshots.size, created, updated, unchanged, deactivated, changes)
	}

	/** 연동으로 바뀔 수 있는 값 (작업 이력에 남길 이름 → 값) */
	private fun values(e: CompanyEntity): Map<String, Any?> = linkedMapOf(
		"스키마명" to e.schemaName,
		"고객사명" to e.companyName,
		"도메인" to e.domain,
		"대표자" to e.ceoName,
		"사업자번호" to e.businessNumber,
		"전화번호" to e.telephoneNumber,
		"주소" to e.address,
		"유저 한도" to e.userLimit,
		"유저 수" to e.currentUserCount,
		"생성일" to e.sourceCreatedAt?.truncatedTo(ChronoUnit.MILLIS)?.toString(),
		ACTIVE to if (e.active) "활성" else "비활성",
	)

	private fun apply(e: CompanyEntity, s: CompanySnapshot, syncedAt: Instant) {
		e.ceoName = s.representative
		e.businessNumber = s.businessNumber
		e.address = s.address
		e.telephoneNumber = s.telephoneNumber
		e.userLimit = s.userLimit
		if (s.userCount != null) e.currentUserCount = s.userCount
		e.sourceCreatedAt = s.sourceCreatedAt
		e.active = true
		e.syncedAt = syncedAt
	}

	private companion object {
		const val ACTIVE = "활성 여부"
	}
}
