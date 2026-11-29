package app.buptle.buptlebiz.company

import app.buptle.buptlebiz.db.BizDatabase
import app.buptle.company.domain.CompanyConfigRepository
import app.buptle.company.domain.CompanySnapshot
import app.buptle.company.domain.CompanySyncRepository
import app.buptle.company.domain.ServicePlatform
import app.buptle.company.domain.SyncRun
import app.buptle.company.domain.SyncRunRepository
import app.buptle.company.domain.SyncStatus
import app.buptle.company.domain.SyncTrigger
import app.buptle.core.error.BusinessException
import app.buptle.core.error.CommonErrorCode
import app.buptle.operation.log.OperationCategory
import app.buptle.operation.log.OperationLogRecorder
import app.buptle.operation.log.OperationRecord
import app.buptle.operation.log.OperationSubCategory
import app.buptle.operation.log.OperationType
import app.buptle.operation.user.CurrentUserProvider
import java.util.concurrent.atomic.AtomicBoolean
import java.time.Instant
import org.slf4j.LoggerFactory
import org.springframework.beans.factory.ObjectProvider
import org.springframework.stereotype.Service

/**
 * 실제 Biz DB 의 고객사(공용 스키마 companies_bcompany + 도메인 companies_domain)와 컨피그를 읽어
 * BuptleManager DB 의 사본에 반영한다. Biz DB 는 읽기만 한다.
 * 고객사는 스키마명으로 식별한다. 고객사별 유저 수는 각 테넌트 스키마의 users_user 에서 세고, 세지 못하면 기존 값을 유지한다.
 * 바뀐 내용은 작업 이력(연동)에, 실행 결과는 연동 이력(sync_runs)에 남긴다.
 */
@Service
class BizCompanySyncService(
	private val biz: ObjectProvider<BizDatabase>,
	private val repository: CompanySyncRepository,
	private val configs: CompanyConfigRepository,
	private val runs: SyncRunRepository,
	private val recorder: OperationLogRecorder,
	private val currentUser: ObjectProvider<CurrentUserProvider>,
) {

	private val log = LoggerFactory.getLogger(javaClass)
	private val running = AtomicBoolean(false)

	/** Biz DB 가 연결되어 있지 않으면 null. 이미 실행 중이면 409 */
	fun sync(trigger: SyncTrigger): SyncRun? {
		val db = biz.ifAvailable ?: return null
		if (!running.compareAndSet(false, true)) throw BusinessException(CommonErrorCode.CONFLICT, "이미 연동 중입니다.")
		try {
			return run(db, trigger)
		} finally {
			running.set(false)
		}
	}

	fun recentRuns(limit: Int): List<SyncRun> = runs.findRecent(ServicePlatform.BUPTLE_BIZ, limit)

	private fun run(db: BizDatabase, trigger: SyncTrigger): SyncRun {
		val started = Instant.now()
		val operatorId = if (trigger == SyncTrigger.MANUAL) currentUser.ifAvailable?.currentUser()?.id else null
		val base = SyncRun(platform = ServicePlatform.BUPTLE_BIZ, trigger = trigger, status = SyncStatus.SUCCEEDED, startedAt = started, finishedAt = started)

		val result = try {
			repository.sync(ServicePlatform.BUPTLE_BIZ, readCompanies(db), Instant.now())
		} catch (e: Exception) {
			log.warn("Biz 고객사 동기화에 실패했습니다: {}", e.message)
			return runs.save(base.copy(status = SyncStatus.FAILED, finishedAt = Instant.now(), failureMessage = "고객사 연동에 실패했습니다."), operatorId)
		}
		log.info("Biz 고객사 동기화: 전체 {}, 생성 {}, 수정 {}, 비활성 {}", result.total, result.created, result.updated, result.deactivated.size)
		result.changes.forEach {
			record(trigger, OperationSubCategory.SYNC_COMPANY, if (it.created) OperationType.ADD else OperationType.UPDATE, it.schemaName, it.name, it.before, it.after)
		}

		// 컨피그를 못 읽어도 고객사 동기화 결과는 유지한다
		var configChanged = 0
		var failure: String? = null
		try {
			val snapshots = BizConfigReader(db).read()
			// 한 건도 읽지 못하면 기존 값을 지우지 않는다
			if (snapshots.isNotEmpty()) {
				val synced = configs.sync(ServicePlatform.BUPTLE_BIZ, snapshots)
				configChanged = synced.changes.size
				log.info("Biz 컨피그 동기화: 읽음 {}, 고객사 적용 {}, 바뀐 곳 {}", snapshots.size, synced.applied, configChanged)
				synced.changes.forEach {
					record(trigger, OperationSubCategory.SYNC_CONFIG, OperationType.UPDATE, it.schemaName ?: PUBLIC, it.companyName, it.before, it.after)
				}
			}
		} catch (e: Exception) {
			log.warn("Biz 컨피그 동기화에 실패했습니다: {}", e.message)
			failure = "컨피그 연동에 실패했습니다."
		}

		return runs.save(
			base.copy(
				status = if (failure == null) SyncStatus.SUCCEEDED else SyncStatus.FAILED,
				finishedAt = Instant.now(),
				scanned = result.total,
				created = result.created,
				updated = result.updated + result.deactivated.size,
				unchanged = result.unchanged,
				configChanged = configChanged,
				failureMessage = failure,
			),
			operatorId,
		)
	}

	/** 바뀐 내용만 작업 이력에 남긴다. 이력 저장에 실패해도 연동은 계속한다 */
	private fun record(
		trigger: SyncTrigger,
		sub: OperationSubCategory,
		type: OperationType,
		schemaName: String,
		name: String,
		before: Map<String, Any?>?,
		after: Map<String, Any?>,
	) {
		try {
			val auto = trigger == SyncTrigger.AUTO
			recorder.record(
				OperationRecord(
					ServicePlatform.BUPTLE_BIZ, schemaName, OperationCategory.SYNC, sub, type, schemaName, name, before, after,
					ticket = "", requester = if (auto) OperationRecord.SYSTEM_REQUESTER else "", reason = if (auto) "서버 시작 시 자동 연동" else "수동 연동",
				),
			)
		} catch (e: Exception) {
			log.warn("{} 연동 이력을 남기지 못했습니다: {}", schemaName, e.message)
		}
	}

	private fun readCompanies(db: BizDatabase): List<CompanySnapshot> {
		val rows = db.forTenant(PUBLIC) { jdbc ->
			jdbc.query(
				"""
				select c.schema_name, c.name, c.ceo_name, c.biz_regnum, c.address, c.contact_tel, c.user_limit, c.create_time,
				       (select d.domain from public.companies_domain d where d.tenant_id = c.id order by d.is_primary desc, d.id limit 1) as domain
				from public.companies_bcompany c
				where c.isdeleted = false and c.schema_name <> 'public'
				order by c.id
				""".trimIndent(),
				emptyMap<String, Any>(),
			) { rs, _ ->
				Row(
					schema = rs.getString("schema_name"),
					name = rs.getString("name").orEmpty(),
					ceo = rs.getString("ceo_name"),
					bizNo = rs.getString("biz_regnum"),
					address = rs.getString("address"),
					tel = rs.getString("contact_tel"),
					userLimit = (rs.getObject("user_limit") as? Number)?.toInt(),
					created = rs.getTimestamp("create_time")?.toInstant(),
					domain = rs.getString("domain"),
				)
			}
		}
		return rows.map { r ->
			CompanySnapshot(
				schemaName = r.schema,
				name = r.name,
				domain = r.domain?.takeIf { it.isNotBlank() } ?: "${r.schema}.biz.invalid",
				representative = r.ceo?.takeIf { it.isNotBlank() },
				businessNumber = r.bizNo?.takeIf { it.isNotBlank() },
				telephoneNumber = r.tel?.takeIf { it.isNotBlank() },
				address = r.address?.takeIf { it.isNotBlank() },
				userLimit = r.userLimit,
				userCount = countUsers(db, r.schema),
				sourceCreatedAt = r.created,
			)
		}
	}

	/** 테넌트 스키마가 없거나 읽지 못하면 null */
	private fun countUsers(db: BizDatabase, schema: String): Int? = try {
		db.forTenant(schema) { jdbc -> jdbc.queryForObject("select count(*) from users_user where is_active = true", emptyMap<String, Any>(), Int::class.java) }
	} catch (e: Exception) {
		log.warn("Biz 고객사 {} 의 유저 수를 세지 못했습니다: {}", schema, e.message)
		null
	}

	private data class Row(
		val schema: String,
		val name: String,
		val ceo: String?,
		val bizNo: String?,
		val address: String?,
		val tel: String?,
		val userLimit: Int?,
		val created: Instant?,
		val domain: String?,
	)

	private companion object {
		const val PUBLIC = "public"
	}
}
