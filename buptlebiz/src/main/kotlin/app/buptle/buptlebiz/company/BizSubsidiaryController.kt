package app.buptle.buptlebiz.company

import app.buptle.company.domain.CompanyRepository
import app.buptle.company.domain.ServicePlatform
import app.buptle.core.api.AuditRequest
import app.buptle.core.api.ChangeResponse
import app.buptle.core.api.ListResponse
import app.buptle.core.error.BusinessException
import app.buptle.core.error.CommonErrorCode
import app.buptle.operation.log.OperationCategory
import app.buptle.operation.log.OperationLogRecorder
import app.buptle.operation.log.OperationRecord
import app.buptle.operation.log.OperationSubCategory
import app.buptle.operation.log.OperationType
import io.swagger.v3.oas.annotations.Operation
import io.swagger.v3.oas.annotations.media.Schema
import io.swagger.v3.oas.annotations.tags.Tag
import jakarta.validation.Valid
import jakarta.validation.constraints.Size
import java.time.Instant
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PatchMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController

data class CompanySubsidiary(
	@Schema(description = "main_bsubsidiary.id") val id: Long,
	@Schema(description = "계열사명") val name: String,
	@Schema(description = "법인명") val corporationName: String,
	val subsidiaryCode: String,
	val ceoName: String,
	@Schema(description = "사업자번호") val bizRegnum: String,
	val address: String,
	val createdAt: Instant?,
	val updatedAt: Instant?,
)

@Schema(description = "바꿀 항목만 보낸다.")
data class SubsidiaryUpdateRequest(
	@field:Size(max = 100) val name: String? = null,
	@field:Size(max = 100) val corporationName: String? = null,
	@field:Size(max = 50) val subsidiaryCode: String? = null,
	@field:Size(max = 50) val ceoName: String? = null,
	@field:Size(max = 100) val bizRegnum: String? = null,
	@field:Size(max = 200) val address: String? = null,
	@Schema(description = "true 면 이 계열사에 속한 유저(main_userprofile)의 subsidiary_name, subsidiary_code 를 저장 후 값으로 맞춘다")
	val applyToUsers: Boolean = false,
	@field:Valid val audit: AuditRequest,
)

@Tag(name = "특정 고객사 > 고객사 정보")
@RestController
@RequestMapping("/api/biz/companies/{schemaName}/subsidiaries")
class BizSubsidiaryController(
	private val companies: CompanyRepository,
	private val dao: BizSubsidiaryDao,
	private val recorder: OperationLogRecorder,
) {

	private fun requireBizCompany(schemaName: String) =
		companies.findBySchemaName(schemaName)?.takeIf { it.platform == ServicePlatform.BUPTLE_BIZ }
			?: throw BusinessException(CommonErrorCode.NOT_FOUND, "고객사를 찾을 수 없습니다.")

	@Operation(summary = "계열사 목록", description = "삭제되지 않은 계열사. 없으면 빈 목록.")
	@GetMapping
	fun list(@PathVariable schemaName: String): ListResponse<CompanySubsidiary> {
		requireBizCompany(schemaName)
		val items = dao.list(schemaName)
		return ListResponse(items, items.size.toLong())
	}

	@Operation(summary = "계열사 수정", description = "바꿀 항목만 보낸다. 계열사 코드가 겹치면 409. applyToUsers 면 소속 유저의 계열사명·코드도 갱신한다. 수정 내용은 작업 이력에 남는다.")
	@PatchMapping("/{id}")
	fun update(
		@PathVariable schemaName: String,
		@PathVariable id: Long,
		@Valid @RequestBody request: SubsidiaryUpdateRequest,
	): ChangeResponse<CompanySubsidiary> {
		requireBizCompany(schemaName)
		val (before, after, appliedUsers) = dao.update(schemaName, id, request) ?: throw BusinessException(CommonErrorCode.NOT_FOUND, "계열사를 찾을 수 없습니다.")
		val b = values(before)
		val a = values(after)
		val keys = a.keys.filter { b[it] != a[it] }
		val logId = recorder.record(
			OperationRecord(
				ServicePlatform.BUPTLE_BIZ, schemaName, OperationCategory.COMPANY, OperationSubCategory.COMPANY_BASIC, OperationType.UPDATE,
				id.toString(), "계열사 ${after.name}",
				keys.associateWith { b[it] },
				keys.associateWith { a[it] } + if (appliedUsers == null) emptyMap() else mapOf("소속 유저 일괄 적용" to "${appliedUsers}명"),
				request.audit.ticket.trim(), request.audit.requester.trim(), request.audit.reason.trim(), request.audit.readonly,
			),
		)
		return ChangeResponse(after, keys.size, listOf(logId))
	}

	/** 작업 이력에 남길 이름 → 값 */
	private fun values(s: CompanySubsidiary): Map<String, Any?> = linkedMapOf(
		"계열사명" to s.name,
		"법인명" to s.corporationName,
		"계열사 코드" to s.subsidiaryCode,
		"대표자" to s.ceoName,
		"사업자번호" to s.bizRegnum,
		"주소" to s.address,
	)
}
