package app.buptle.company.domain

import java.time.Instant

enum class SyncTrigger {
	/** 관리자 화면(또는 API)에서 직접 실행 */
	MANUAL,

	/** 서버를 켤 때 실행 */
	AUTO,
}

enum class SyncStatus { SUCCEEDED, FAILED }

/** 고객사·컨피그 연동 1회 실행 결과 */
data class SyncRun(
	val id: Long? = null,
	val platform: ServicePlatform,
	val trigger: SyncTrigger,
	/** 실행한 운영 유저 이름. 자동 실행은 null */
	val operator: String? = null,
	val status: SyncStatus,
	val startedAt: Instant,
	val finishedAt: Instant,
	val scanned: Int = 0,
	val created: Int = 0,
	val updated: Int = 0,
	val unchanged: Int = 0,
	/** 컨피그가 바뀐 곳 수 */
	val configChanged: Int = 0,
	val failureMessage: String? = null,
)

interface SyncRunRepository {
	/** 저장하고 ID 와 실행자 이름을 채워 돌려준다 */
	fun save(run: SyncRun, operatorUserId: Long?): SyncRun

	/** 최신순 */
	fun findRecent(platform: ServicePlatform, limit: Int): List<SyncRun>
}
