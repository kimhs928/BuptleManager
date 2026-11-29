package app.buptle.company.biz

import app.buptle.company.domain.CompanyConfigRepository
import app.buptle.company.domain.CompanyRepository
import app.buptle.company.domain.ConfigScope
import app.buptle.company.domain.ServicePlatform
import app.buptle.core.api.ListResponse
import app.buptle.core.api.notImplemented
import app.buptle.core.error.BusinessException
import app.buptle.core.error.CommonErrorCode
import io.swagger.v3.oas.annotations.Operation
import io.swagger.v3.oas.annotations.Parameter
import io.swagger.v3.oas.annotations.responses.ApiResponse
import io.swagger.v3.oas.annotations.tags.Tag
import java.time.ZoneId
import jakarta.validation.constraints.Max
import jakarta.validation.constraints.Min
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController

/** Biz 고객사 정보 중 BuptleManager DB 에 저장된 데이터(기본 정보, 운영 현황, 최근 작업, 적용된 컨피그) */
@Tag(name = "특정 고객사 > 고객사 정보")
@RestController
@RequestMapping("/api/biz/companies/{schemaName}")
class BizCompanyController(
	private val companies: CompanyRepository,
	private val companyConfigs: CompanyConfigRepository,
) {

	@Operation(summary = "고객사 기본 정보", description = "조회 전용. 없는 스키마명이면 404.")
	@ApiResponse(responseCode = "404", description = "고객사를 찾을 수 없음")
	@GetMapping
	fun detail(@PathVariable schemaName: String): CompanyDetailResponse {
		val company = companies.findBySchemaName(schemaName)
			?: throw BusinessException(CommonErrorCode.NOT_FOUND, "고객사를 찾을 수 없습니다.")
		return CompanyDetailResponse.from(company)
	}

	@Operation(summary = "운영 현황")
	@GetMapping("/ops")
	fun ops(@PathVariable schemaName: String): OpsResponse = notImplemented()

	@Operation(
		summary = "이 고객사의 최근 작업(최근 히스토리)",
		description = "- 최신순으로 최대 10건 화면에 노출\n " +
			"- total 은 이 고객사의 전체 히스토리 건수이고, 10건을 넘으면 10개 이외의 내역은 '전체 보기'로 확인 가능.\n" +
			"- 최근 작업 = 2일 이내 처리내역.",
	)
	@GetMapping("/recent-jobs")
	fun recentJobs(
		@PathVariable schemaName: String,
		@Parameter(description = "가져올 건수 (기본 10, 최대 10)") @RequestParam(defaultValue = "10") @Min(1) @Max(10) limit: Int,
	): ListResponse<RecentJobResponse> = notImplemented()

	@Operation(summary = "적용된 컨피그", description = "PUBLIC 컨피그는 값에 이 고객사의 스키마명이 포함된 것만 내려준다.")
	@GetMapping("/configs")
	fun configs(
		@PathVariable schemaName: String,
		@Parameter(description = "컨피그명 부분 일치") @RequestParam(required = false) q: String?,
		@Parameter(description = "생략하면 전체") @RequestParam(required = false) scope: ConfigScope?,
	): CompanyConfigsResponse {
		val company = companies.findBySchemaName(schemaName)?.takeIf { it.platform == ServicePlatform.BUPTLE_BIZ }
			?: throw BusinessException(CommonErrorCode.NOT_FOUND, "고객사를 찾을 수 없습니다.")
		val keyword = q?.trim().orEmpty()
		fun matches(name: String) = keyword.isEmpty() || name.contains(keyword, ignoreCase = true)
		val kst = ZoneId.of("Asia/Seoul")
		val items = if (scope == ConfigScope.PUBLIC) emptyList() else companyConfigs.findByCompany(company.platform, schemaName)
			.filter { (scope == null || it.scope == scope) && matches(it.name) }
			.map { CompanyConfigItem(it.id, it.scope, it.name, it.description, it.value, it.appliedAt.atZone(kst).toLocalDate(), it.appliedBy) }
		// PUBLIC 컨피그는 값에 이 고객사의 스키마명이 들어 있는 것만 보여 준다.
		// 'ai' 가 'main' 에 걸리지 않도록 앞뒤가 이름 글자가 아닐 때만 포함으로 본다
		val mentionsSchema = Regex("(?<![A-Za-z0-9_-])" + Regex.escape(schemaName) + "(?![A-Za-z0-9_-])", RegexOption.IGNORE_CASE)
		val publicItems = if (scope != null && scope != ConfigScope.PUBLIC) emptyList() else companyConfigs.findPublic()
			.filter { matches(it.name) && it.value?.let(mentionsSchema::containsMatchIn) == true }
			.map { PublicConfigItem(it.id, it.name, it.value, it.description, it.appliedAt.atZone(kst).toLocalDate(), it.appliedBy) }
		return CompanyConfigsResponse(company.syncedAt, items, publicItems)
	}
}
