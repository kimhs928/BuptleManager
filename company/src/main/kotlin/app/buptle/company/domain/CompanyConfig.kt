package app.buptle.company.domain

import java.time.Instant

/** 서비스 운영 DB 에서 읽어 온 컨피그 한 건. [schemaName] 이 null 이면 고객사와 무관한 PUBLIC 컨피그 */
data class ConfigSnapshot(
	val schemaName: String?,
	val scope: ConfigScope,
	val name: String,
	val value: String?,
	val description: String?,
	val appliedAt: Instant?,
)

/** BuptleManager 에 저장된 컨피그 한 건 (조회용) */
data class AppliedConfig(
	val id: Long,
	val scope: ConfigScope,
	val name: String,
	val value: String?,
	val description: String?,
	val appliedAt: Instant,
	/** 운영관리에서 등록한 유저. 동기화로 가져온 컨피그는 null */
	val appliedBy: String?,
)

interface CompanyConfigRepository {
	/** 동기화로 가져온 컨피그를 [snapshots] 로 바꾼다. 운영관리에서 직접 등록한 컨피그는 건드리지 않는다. 저장한 적용 건수 */
	fun sync(platform: ServicePlatform, snapshots: List<ConfigSnapshot>): Int

	/** 고객사에 적용된 컨피그. 타입, 이름 순 */
	fun findByCompany(platform: ServicePlatform, schemaName: String): List<AppliedConfig>

	/** PUBLIC 컨피그. 이름 순 */
	fun findPublic(): List<AppliedConfig>
}
