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

/** 연동으로 바뀐 컨피그 묶음 (고객사 하나, 또는 PUBLIC). 키는 '타입 · 컨피그명' */
data class ConfigChange(
	/** PUBLIC 컨피그는 null */
	val schemaName: String?,
	val companyName: String,
	val before: Map<String, String>,
	val after: Map<String, String>,
)

data class ConfigSyncResult(val applied: Int, val changes: List<ConfigChange>)

/** 어느 고객사에 적용됐는지를 함께 담은 컨피그 */
data class CompanyAppliedConfig(val schemaName: String, val companyName: String, val config: AppliedConfig)

interface CompanyConfigRepository {
	/** 동기화로 가져온 컨피그를 [snapshots] 로 바꾼다. 운영관리에서 직접 등록한 컨피그는 건드리지 않는다. 바뀐 내용을 함께 돌려준다 */
	fun sync(platform: ServicePlatform, snapshots: List<ConfigSnapshot>): ConfigSyncResult

	/** 고객사에 적용된 컨피그. 타입, 이름 순 */
	fun findByCompany(platform: ServicePlatform, schemaName: String): List<AppliedConfig>

	/** 활성 고객사 전체에 적용된 컨피그. 고객사명, 타입, 이름 순 */
	fun findAllApplied(platform: ServicePlatform): List<CompanyAppliedConfig>

	/** PUBLIC 컨피그. 이름 순 */
	fun findPublic(): List<AppliedConfig>
}
