package app.buptle.company.biz

import app.buptle.company.domain.CompanyConfigRepository
import app.buptle.company.domain.CompanyRepository
import app.buptle.company.domain.ConfigScope
import app.buptle.company.domain.ServicePlatform
import io.swagger.v3.oas.annotations.Operation
import io.swagger.v3.oas.annotations.tags.Tag
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController

data class AllConfigItem(
	val id: Long,
	val schemaName: String,
	val companyName: String,
	val scope: ConfigScope,
	val name: String,
	val value: String?,
	val description: String?,
	val appliedAt: LocalDate,
	val appliedBy: String?,
)

data class AllConfigsResponse(
	/** 가장 최근 고객사 연동 시각 */
	val syncedAt: Instant?,
	val items: List<AllConfigItem>,
	val publicItems: List<PublicConfigItem>,
)

/** 고객사를 고르지 않은 컨피그 관리 화면용. 저장은 아직 지원하지 않는다 */
@Tag(name = "컨피그 관리")
@RestController
@RequestMapping("/api/biz/configs")
class BizConfigController(
	private val companies: CompanyRepository,
	private val configs: CompanyConfigRepository,
) {

	@Operation(summary = "전체 고객사 컨피그", description = "활성 Biz 고객사에 적용된 컨피그와 PUBLIC 컨피그. 검색 조건은 화면에서 적용한다.")
	@GetMapping
	fun all(): AllConfigsResponse {
		val kst = ZoneId.of("Asia/Seoul")
		val items = configs.findAllApplied(ServicePlatform.BUPTLE_BIZ).map { (schema, company, c) ->
			AllConfigItem(c.id, schema, company, c.scope, c.name, c.value, c.description, c.appliedAt.atZone(kst).toLocalDate(), c.appliedBy)
		}
		val publicItems = configs.findPublic().map { PublicConfigItem(it.id, it.name, it.value, it.description, it.appliedAt.atZone(kst).toLocalDate(), it.appliedBy) }
		val syncedAt = companies.search(ServicePlatform.BUPTLE_BIZ, null, MAX_COMPANIES).mapNotNull { it.syncedAt }.maxOrNull()
		return AllConfigsResponse(syncedAt, items, publicItems)
	}

	private companion object {
		const val MAX_COMPANIES = 1000
	}
}
