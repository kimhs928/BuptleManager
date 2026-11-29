package app.buptle.buptlebiz.company

import app.buptle.company.domain.SyncRun
import app.buptle.company.domain.SyncTrigger
import app.buptle.core.api.ListResponse
import app.buptle.core.error.BusinessException
import app.buptle.core.error.CommonErrorCode
import io.swagger.v3.oas.annotations.Operation
import io.swagger.v3.oas.annotations.tags.Tag
import org.slf4j.LoggerFactory
import org.springframework.beans.factory.annotation.Value
import org.springframework.boot.ApplicationArguments
import org.springframework.boot.ApplicationRunner
import org.springframework.core.annotation.Order
import org.springframework.stereotype.Component
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController

/** Biz 고객사 동기화를 수동으로 실행한다. */
@Tag(name = "고객사 > Biz 연동")
@RestController
@RequestMapping("/api/biz/companies")
class BizCompanySyncController(
	private val service: BizCompanySyncService,
) {

	@Operation(
		summary = "Biz 고객사·컨피그 수동 연동",
		description = "실제 Biz DB 의 고객사를 읽어 BuptleManager 고객사 목록에 반영한다. 없던 고객사는 만들고, 있던 고객사는 값을 고치고, Biz 에 없는 Biz 고객사는 비활성으로 바꾼다(삭제하지 않는다). 컨피그도 함께 가져온다. 이미 실행 중이면 409.",
	)
	@PostMapping("/sync")
	fun sync(): SyncRun = service.sync(SyncTrigger.MANUAL) ?: throw BusinessException(CommonErrorCode.INTERNAL_ERROR, "Biz DB 가 연결되어 있지 않습니다 (BIZ_DB_URL).")

	@Operation(summary = "연동 이력", description = "최신순")
	@GetMapping("/sync/runs")
	fun runs(@RequestParam(defaultValue = "20") limit: Int): ListResponse<SyncRun> {
		val items = service.recentRuns(limit.coerceIn(1, 100))
		return ListResponse(items, items.size.toLong())
	}
}

/** 서버를 켤 때 한 번 동기화한다. Biz DB 가 없거나 실패해도 서버는 그대로 뜬다. 끄려면 buptle.biz.company-sync-on-startup=false */
@Component
@Order(2)
class BizCompanySyncRunner(
	private val service: BizCompanySyncService,
	@Value("\${buptle.biz.company-sync-on-startup:true}") private val enabled: Boolean,
) : ApplicationRunner {

	private val log = LoggerFactory.getLogger(javaClass)

	override fun run(args: ApplicationArguments) {
		if (!enabled) return
		try {
			service.sync(SyncTrigger.AUTO)
		} catch (e: Exception) {
			log.warn("시작 시 Biz 고객사 동기화에 실패했습니다: {}", e.message)
		}
	}
}
