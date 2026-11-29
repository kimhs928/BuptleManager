package app.buptle.buptlebiz.contract

import app.buptle.buptlebiz.BizEnums
import app.buptle.buptlebiz.db.BizWriteDatabase
import app.buptle.core.error.BusinessException
import app.buptle.core.error.CommonErrorCode
import app.buptle.operation.enums.EnumCatalogRepository
import java.math.BigDecimal
import java.sql.Timestamp
import java.time.Instant
import java.util.UUID
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import org.springframework.beans.factory.ObjectProvider
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate
import org.springframework.stereotype.Component
import tools.jackson.databind.JsonNode
import tools.jackson.databind.ObjectMapper

/** 워크플로우 수정 결과. newRev 가 oldRev 와 다르면 계약 전용 버전을 만든 것이고, latestRev 는 새 계약용으로 다시 만든 최신 버전 */
data class WorkflowUpdateResult(val changeCount: Int, val oldRev: String, val newRev: String, val latestRev: String?)

/**
 * Biz DB 의 계약 데이터를 고친다 (쓰기 연결 사용). Django 의 저장 로직(이력 기록, 캐시, 시그널)은 거치지 않고 컬럼 값만 바꾼다.
 * 쿼리에는 코드에 정해 둔 컬럼명만 쓰고 값은 모두 바인딩으로 넘긴다.
 * 값의 이름(역할, 서명 방식 등)은 BuptleManager enum 표에서 코드로 바꾼다.
 */
@Component
class BizContractWriter(
	private val write: ObjectProvider<BizWriteDatabase>,
	private val enums: EnumCatalogRepository,
	private val json: ObjectMapper,
	private val bizEnums: BizEnums,
) {

	/** 계약 기본 정보를 고친다. 바뀐 항목 수. 계약이 없으면 null */
	fun updateBasic(schema: String, viewCode: String, r: ContractUpdateRequest): Int? = db().forTenant(schema) { jdbc ->
		val id = contractId(jdbc, viewCode) ?: return@forTenant null
		val s = Sets()
		r.name?.let { s.set("name", it) }
		r.summary?.let { s.set("description", it) }
		r.amount?.let { s.set("amount_finance", BigDecimal.valueOf(it)) }
		r.lang?.let { s.set("language_type", LANG_TO_BIZ[it] ?: throw invalid("지원하지 않는 언어입니다: $it")) }
		r.statusCode?.let { s.set("status_on_workflow", it) }
		r.startDate?.let { s.set("valid_from", ts(it.atStartOfDay(KST).toInstant())) }
		r.endDate?.let { s.set("valid_until", ts(it.atTime(LocalTime.of(23, 59, 59)).atZone(KST).toInstant())) }
		r.createdAt?.let { s.set("create_time", ts(it)) }
		r.autoRenew?.let { s.set("\"isAutoUpdateValid\"", it) }
		r.subsidiaryId?.let {
			val exists = jdbc.queryForObject("select count(*) from main_bsubsidiary where id = :sid and isdeleted = false", mapOf("sid" to it), Int::class.java) ?: 0
			if (exists == 0) throw invalid("선택할 수 없는 계열사입니다.")
			s.set("subsidiary_id", it)
		}
		r.deleted?.let {
			s.set("isdeleted", it)
			if (r.deletedAt == null) if (it) s.raw("delete_time", "now()") else s.set("delete_time", null)
		}
		r.deletedAt?.let { s.set("delete_time", ts(it)) }
		if (r.updatedAt != null) s.set("update_time", ts(r.updatedAt)) else s.raw("update_time", "now()")
		val changed = s.count - if (r.updatedAt == null) 1 else 0
		if (changed > 0) s.run(jdbc, "contract_bcontract", "id = :id", mapOf("id" to id))
		changed
	}

	/** 참여 유저(contract_bcontractor)를 고친다. memberId 는 "m" + id. 바뀐 항목 수. 없으면 null */
	fun updateMember(schema: String, viewCode: String, memberId: String, r: ContractMemberUpdateRequest): Int? = db().forTenant(schema) { jdbc ->
		val contractId = contractId(jdbc, viewCode) ?: return@forTenant null
		val id = memberId.removePrefix("m").toLongOrNull() ?: return@forTenant null
		val row = jdbc.query(
			"select id, user_id, classification, responsibility from contract_bcontractor where id = :id and contract_id = :cid",
			mapOf("id" to id, "cid" to contractId),
		) { rs, _ -> Member(rs.getLong("id"), (rs.getObject("user_id") as? Number)?.toLong(), rs.getInt("responsibility")) }.firstOrNull() ?: return@forTenant null
		val external = row.userId == null

		val s = Sets()
		if (external) {
			r.name?.let { s.set("name", it.trim()) }
			r.email?.let {
				val dup = jdbc.queryForObject(
					"select count(*) from contract_bcontractor where contract_id = :cid and id <> :id and isdeleted = false and lower(email) = lower(:email)",
					mapOf("cid" to contractId, "id" to id, "email" to it.trim()), Int::class.java,
				) ?: 0
				if (dup > 0) throw BusinessException(CommonErrorCode.CONFLICT, "DUPLICATE_MEMBER: 같은 이메일이 이미 참여 중입니다.")
				s.set("email", it.trim())
			}
			r.company?.let { s.set("company_name", it) }
		}
		r.dept?.let { s.set("dept_name", it) }
		r.phone?.let { s.set("mobile", it) }
		r.lang?.let { s.set("language", it) }
		if (!external) {
			r.roles?.let { s.set("classification", intArray(roleCodes(it)), "int[]") }
			r.perm?.let { s.set("responsibility", responsibility(it, row.responsibility)) }
		}
		r.signMethod?.let { s.set("sig_classification_restrict", intArray(signClassCodes(it)), "int[]") }
		r.signType?.let { s.set("sig_method_restrict", intArray(signMethodCodes(it)), "int[]") }
		r.joinedAt?.let { s.set("create_time", ts(it)) }
		r.deleted?.let {
			s.set("isdeleted", it)
			if (r.deletedAt == null) if (it) s.raw("delete_time", "now()") else s.set("delete_time", null)
		}
		r.deletedAt?.let { s.set("delete_time", ts(it)) }
		if (r.updatedAt != null) s.set("update_time", ts(r.updatedAt)) else s.raw("update_time", "now()")
		var changed = s.count - if (r.updatedAt == null) 1 else 0

		// 서명 상태는 이 화면에서 완료로 만들 수 없고, 완료된 서명을 취소(대기)하는 것만 가능하다.
		if (r.signStatus != null) {
			if (r.signStatus != bizEnums.label("BIZ_SIGN_STATUS", "PENDING")) throw invalid("서명 상태는 서명 취소(대기)로만 바꿀 수 있습니다.")
			val cancelled = jdbc.update(
				"update contract_bsignature set isdeleted = true, delete_time = now() where contractor_id = :id and isdeleted = false",
				mapOf("id" to id),
			)
			if (cancelled > 0) changed++
		}
		if (changed > 0) s.run(jdbc, "contract_bcontractor", "id = :id", mapOf("id" to id))
		changed
	}

	/** 참여 유저를 추가한다. 만든 참여 유저의 id("m" + id). 계약이 없으면 null */
	fun addMember(schema: String, viewCode: String, r: ContractMemberCreateRequest): String? = db().forTenant(schema) { jdbc ->
		val contractId = contractId(jdbc, viewCode) ?: return@forTenant null
		val external = r.kind == "external"
		val email = r.email.trim()
		val dup = jdbc.queryForObject(
			"select count(*) from contract_bcontractor where contract_id = :cid and isdeleted = false and lower(email) = lower(:email)",
			mapOf("cid" to contractId, "email" to email), Int::class.java,
		) ?: 0
		if (dup > 0) throw BusinessException(CommonErrorCode.CONFLICT, "DUPLICATE_MEMBER: 같은 이메일이 이미 참여 중입니다.")

		var userId: Long? = null
		var dept = r.dept.orEmpty()
		var phone = r.phone.orEmpty()
		if (!external) {
			val user = jdbc.query(
				"""
				select u.id, coalesce(nullif(p.department, ''), dep.department_name) as department, p.tel_num
				from users_user u
				left join main_userprofile p on p.user_id = u.id
				left join main_bdepartment dep on dep.id = p.legacy_department_id
				where lower(u.email) = lower(:email) and u.is_active = true order by u.id limit 1
				""".trimIndent(),
				mapOf("email" to email),
			) { rs, _ -> Triple(rs.getLong("id"), rs.getString("department").orEmpty(), rs.getString("tel_num").orEmpty()) }.firstOrNull()
				?: throw BusinessException(CommonErrorCode.NOT_FOUND, "사내 유저를 찾을 수 없습니다. 이메일을 확인해 주세요.")
			userId = user.first
			if (dept.isEmpty()) dept = user.second
			if (phone.isEmpty()) phone = user.third
		}
		val roles = if (external) listOf(EXTERNAL_ROLE_CODE) else roleCodes(r.roles ?: throw invalid("내부 유저는 역할이 필요합니다."))
		val resp = if (external) 0 else responsibility(r.perm.orEmpty(), 0)
		val params = mapOf(
			"cid" to contractId, "uid" to userId, "name" to r.name.trim(), "email" to email, "company" to r.company.orEmpty(), "mobile" to phone,
			"resp" to resp, "lang" to r.lang, "sigMethod" to intArray(signMethodCodes(r.signType)), "sigClass" to intArray(signClassCodes(r.signMethod)),
			"cls" to intArray(roles), "dept" to dept,
		)
		jdbc.queryForObject(
			"""
			insert into contract_bcontractor
			  (create_time, update_time, isdeleted, name, email, company_name, company_reg, mobile, responsibility, language,
			   sig_method_restrict, sig_classification_restrict, classification, user_id, contract_id, dept_name)
			values (now(), now(), false, :name, :email, :company, '', :mobile, :resp, :lang,
			   cast(:sigMethod as int[]), cast(:sigClass as int[]), cast(:cls as int[]), :uid, :cid, :dept)
			returning id
			""".trimIndent(),
			params, Long::class.java,
		)?.let { "m$it" }
	}

	/** 진행 히스토리를 고친다. historyId 는 "h" + id. 바뀐 항목 수. 없으면 null */
	fun updateHistory(schema: String, viewCode: String, historyId: String, r: ContractHistoryUpdateRequest): Int? = db().forTenant(schema) { jdbc ->
		val contractId = contractId(jdbc, viewCode) ?: return@forTenant null
		val id = historyId.removePrefix("h").toLongOrNull() ?: return@forTenant null
		val exists = jdbc.queryForObject("select count(*) from contract_bcontract_history where id = :id and contract_id = :cid", mapOf("id" to id, "cid" to contractId), Int::class.java) ?: 0
		if (exists == 0) return@forTenant null

		val s = Sets()
		r.comment?.let { s.set("comment", it) }
		r.at?.let { s.set("create_time", ts(it)) }
		r.deleted?.let {
			s.set("isdeleted", it)
			if (it) s.raw("delete_time", "now()") else s.set("delete_time", null)
		}
		r.user?.let { name ->
			// 이 계약의 참여 유저 이름만 허용한다
			val member = jdbc.query(
				"select ct.id, ct.user_id from contract_bcontractor ct left join users_user u on u.id = ct.user_id where ct.contract_id = :cid and coalesce(nullif(u.first_name, ''), ct.name) = :name order by ct.id limit 1",
				mapOf("cid" to contractId, "name" to name),
			) { rs, _ -> rs.getLong("id") to (rs.getObject("user_id") as? Number)?.toLong() }.firstOrNull() ?: throw invalid("이 계약의 참여 유저가 아닙니다: $name")
			s.set("contractor_id", member.first)
			s.set("create_user_id", member.second)
		}
		var changed = s.count
		r.docId?.let { docId -> changed += changeHistoryDoc(jdbc, contractId, id, docId, s) }
		s.raw("update_time", "now()")
		if (changed > 0) s.run(jdbc, "contract_bcontract_history", "id = :id", mapOf("id" to id))
		changed
	}

	/** 이력에 연결된 문서(extra_info.doc_id)를 바꾼다. 원래 값의 형식(숫자 · 글자)은 유지한다. 바뀌면 1 */
	private fun changeHistoryDoc(jdbc: NamedParameterJdbcTemplate, contractId: Long, historyId: Long, docId: Long, s: Sets): Int {
		val raw = jdbc.query("select extra_info::text from contract_bcontract_history where id = :id", mapOf("id" to historyId)) { rs, _ -> rs.getString(1) }.firstOrNull()
		val current = raw?.let { json.readTree(it).get("doc_id") }?.takeUnless { it.isNull } ?: throw invalid("문서가 연결되지 않은 이력은 doc_id 를 바꿀 수 없습니다.")
		if (current.asText() == docId.toString()) return 0
		val exists = jdbc.queryForObject("select count(*) from contract_bdocument where id = :id and contract_id = :cid", mapOf("id" to docId, "cid" to contractId), Int::class.java) ?: 0
		if (exists == 0) throw invalid("이 계약의 문서가 아닙니다: $docId")
		val value = if (current.isNumber) docId.toString() else "\"$docId\""
		// 컬럼이 json 이든 jsonb 든 맞도록 읽은 형식 그대로 되돌려 넣는다
		val type = jdbc.queryForObject(
			"select data_type from information_schema.columns where table_schema = current_schema() and table_name = 'contract_bcontract_history' and column_name = 'extra_info'",
			emptyMap<String, Any>(),
			String::class.java,
		)
		check(type == "json" || type == "jsonb") { "extra_info 의 형식을 알 수 없습니다: $type" }
		val patched = jdbc.queryForObject(
			"select jsonb_set(cast(:raw as jsonb), '{doc_id}', cast(:v as jsonb))::text",
			mapOf("raw" to raw, "v" to value),
			String::class.java,
		)
		s.set("extra_info", patched, type)
		return 1
	}

	/** 계약 문서의 파일 이름과 저장 경로를 바꾼다. 저장소의 파일은 옮기지 않는다. 바뀐 항목 수. 계약이나 문서가 없으면 null */
	fun updateDocument(schema: String, viewCode: String, documentId: Long, r: ContractDocumentUpdateRequest): Int? = db().forTenant(schema) { jdbc ->
		val contractId = contractId(jdbc, viewCode) ?: return@forTenant null
		val where = mapOf("id" to documentId, "cid" to contractId)
		val current = jdbc.query(
			"select file_name, file_obj, scanfile_name, scanfile_obj from contract_bdocument where id = :id and contract_id = :cid for update",
			where,
		) { rs, _ -> (1..4).map { rs.getString(it).orEmpty() } }.firstOrNull() ?: return@forTenant null

		val s = Sets()
		val (fileName, fileObj, scanName, scanObj) = current
		r.fileName?.takeIf { it != fileName }?.let { s.set("file_name", it) }
		r.fileObj?.takeIf { it != fileObj }?.let { s.set("file_obj", checkPath(schema, it)) }
		r.scanFileName?.takeIf { it != scanName }?.let { s.set("scanfile_name", it) }
		r.scanFileObj?.takeIf { it != scanObj }?.let { s.set("scanfile_obj", checkPath(schema, it)) }
		val changed = s.count
		if (changed > 0) {
			s.raw("update_time", "now()")
			s.run(jdbc, "contract_bdocument", "id = :id and contract_id = :cid", where)
		}
		changed
	}

	/** 다른 고객사의 파일을 가리키지 못하도록, 경로는 비우거나 이 스키마의 업로드 폴더 안이어야 한다 */
	private fun checkPath(schema: String, path: String): String {
		if (path.isEmpty()) return path
		val parts = path.split('/', '\\')
		if (!path.startsWith("uploads/$schema/") || parts.any { it == ".." || it == "." }) throw invalid("저장 경로는 uploads/$schema/ 아래여야 합니다.")
		return path
	}

	/**
	 * 한 계약의 워크플로우 설정만 바꾼다. 같은 rev_num 을 다른 계약이 쓰거나, 그 rev_num 이 새 계약에 쓰이는 최신 버전이면
	 * 계약 전용 rev_num 으로 복사해 거기에 반영하고, 원래 최신 버전을 한 번 더 복사해 새 계약에는 영향이 없게 한다.
	 * 이미 이 계약만 쓰고 최신도 아닌 rev_num 이면 그 자리에서 고친다. workflow_id 는 바꾸지 않는다.
	 * 계약이 없으면 null.
	 */
	fun updateWorkflow(schema: String, viewCode: String, r: WorkflowUpdateRequest): WorkflowUpdateResult? = db().forTenant(schema) { jdbc ->
		// 같은 계약을 동시에 고치지 않도록 계약 행을 잠근다
		val head = jdbc.query(
			"select id, workflow_id, workflow_rev_num::text as rev from contract_bcontract where view_code = :code order by isdeleted, id desc limit 1 for update",
			mapOf("code" to viewCode),
		) { rs, _ -> Triple(rs.getLong("id"), (rs.getObject("workflow_id") as? Number)?.toLong(), rs.getString("rev")) }.firstOrNull() ?: return@forTenant null
		val (contractId, workflowId, rev) = head
		if (workflowId == null || rev == null) throw invalid("워크플로우가 연결되지 않은 계약입니다.")

		val changes = workflowChanges(jdbc, workflowId, rev, r)
		if (changes.isEmpty()) return@forTenant WorkflowUpdateResult(0, rev, rev, null)

		val latest = BizWorkflowRevision.latest(jdbc, workflowId)
		val others = jdbc.queryForObject(
			"select count(*) from contract_bcontract where workflow_id = :wid and workflow_rev_num::text = :rev and id <> :cid",
			mapOf("wid" to workflowId, "rev" to rev, "cid" to contractId),
			Int::class.java,
		) ?: 0

		if (others == 0 && rev != latest) {
			changes.forEach { apply(jdbc, it, it.processId) }
			return@forTenant WorkflowUpdateResult(changes.size, rev, rev, null)
		}

		// 1) 이 계약 전용 복사본을 만들고 수정값을 넣는다
		val own = UUID.randomUUID().toString()
		val copied = BizWorkflowRevision.copy(jdbc, workflowId, rev, own)
		changes.forEach { apply(jdbc, it, checkNotNull(copied[it.processId])) }
		// 2) 원래 최신 버전을 다시 복사한다. 나중에 넣어야 id 가 커져 최신이 된다
		val renewed = latest?.let {
			val next = UUID.randomUUID().toString()
			BizWorkflowRevision.copy(jdbc, workflowId, it, next)
			next
		}
		jdbc.update(
			"update contract_bcontract set workflow_rev_num = cast(:rev as uuid), update_time = now() where id = :cid",
			mapOf("rev" to own, "cid" to contractId),
		)
		WorkflowUpdateResult(changes.size, rev, own, renewed)
	}

	/** 요청과 지금 값이 다른 항목만 (process 행, view_data 의 키, 새 값 JSON) 으로 만든다 */
	private fun workflowChanges(jdbc: NamedParameterJdbcTemplate, workflowId: Long, rev: String, r: WorkflowUpdateRequest): List<ProcessChange> {
		val rows = jdbc.query(
			"select id, classification, view_data::text as view_data from workflows_bworkflow_process where workflow_id = :wid and rev_num::text = :rev and isdeleted = false order by process_sort, id",
			mapOf("wid" to workflowId, "rev" to rev),
		) { rs, _ -> ProcessRow(rs.getLong("id"), rs.getInt("classification"), json.readTree(rs.getString("view_data"))) }
		val items = enums.findDetail("BIZ_WORKFLOW_ITEM")?.values.orEmpty().associateBy { it.code }
		val changes = mutableListOf<ProcessChange>()
		// 부서장 수정 권한은 같은 요청에서 바뀐 부서장 승인 값을 봐야 해서 마지막에 처리한다
		for (u in r.attrs.sortedBy { it.key == "dept_edit_allow" }) {
			if (u.key == "dept_edit_allow") {
				deptEditAllowChange(rows, changes, u.value.firstOrNull().orEmpty())?.let { changes += it }
				continue
			}
			val row = rows.firstOrNull { attrKey(it) == u.key } ?: throw invalid("워크플로우 항목을 찾을 수 없습니다: ${u.key}")
			val item = items[row.classification.toString()]
			val choices = item?.childSetCode?.let { enums.findDetail(it)?.values }.orEmpty().sortedBy { it.sortOrder }
			val codes = u.value.map { label -> choices.firstOrNull { it.label == label }?.code ?: throw invalid("선택할 수 없는 값입니다: ${u.key} = $label") }
			val current = row.data.get("key_value")
			val next = if (current != null && current.isArray) json.writeValueAsString(codes.map { asOriginalType(it, current) }) else json.writeValueAsString(codes.firstOrNull() ?: "")
			val same = if (current != null && current.isArray) current.values().map { it.asText() } == codes else (current?.asText().orEmpty() == (codes.firstOrNull() ?: ""))
			if (!same) changes += ProcessChange(row.id, "key_value", next)
		}
		return changes
	}

	/** 부서장 수정 권한(부서장 승인 단계의 view_data.dept_edit_allow). Biz 와 같이 부서장 승인이 필요할 때(1, 2)만 허용으로 저장한다 */
	private fun deptEditAllowChange(rows: List<ProcessRow>, pending: List<ProcessChange>, label: String): ProcessChange? {
		val row = rows.firstOrNull { it.data.get("key_name")?.asText() == "dept_confirm" } ?: throw invalid("부서장 승인 단계가 없는 워크플로우입니다.")
		val next = bizEnums.codes("BIZ_DEPT_EDIT_ALLOW")[label] ?: throw invalid("선택할 수 없는 값입니다: dept_edit_allow = $label")
		val approval = pending.lastOrNull { it.processId == row.id && it.key == "key_value" }?.value?.trim('"') ?: row.data.get("key_value")?.asText().orEmpty().trim('"')
		if (next == "1" && approval !in setOf("1", "2")) throw invalid("부서장 승인이 필요한 워크플로우에서만 부서장 수정 권한을 허용할 수 있습니다.")
		if ((row.data.get("dept_edit_allow")?.asText().orEmpty().trim('"').ifEmpty { "0" }) == next) return null
		return ProcessChange(row.id, "dept_edit_allow", "\"$next\"")
	}

	/** key 는 코드에서 정한 두 값(key_value, dept_edit_allow)만 온다 */
	private fun apply(jdbc: NamedParameterJdbcTemplate, change: ProcessChange, processId: Long) {
		jdbc.update(
			"update workflows_bworkflow_process set view_data = jsonb_set(view_data, '{${change.key}}', cast(:v as jsonb)), update_time = now() where id = :id",
			mapOf("v" to change.value, "id" to processId),
		)
	}

	private data class ProcessChange(val processId: Long, val key: String, val value: String)

	private fun attrKey(r: ProcessRow): String {
		val name = r.data.get("key_name")?.asText().orEmpty()
		return if (name in SHARED_KEYS) "${name}_${r.classification}" else name
	}

	/** 배열 안의 값이 원래 숫자였으면 숫자로 쓴다 (예: template_edit [1, 0]) */
	private fun asOriginalType(code: String, original: JsonNode): Any {
		val first = original.values().firstOrNull()
		return if (first != null && first.isNumber) code.toIntOrNull() ?: code else code
	}

	private fun roleCodes(labels: List<String>): List<Int> {
		val byLabel = enums.findDetail("BIZ_CONTRACTOR_ROLE")?.values.orEmpty().associate { it.label to it.code }
		return labels.map { (byLabel[it] ?: throw invalid("알 수 없는 역할입니다: $it")).toInt() }
	}

	private fun signClassCodes(text: String): List<Int> =
		bizEnums.codes("BIZ_SIGN_CLASS").let { byLabel -> split(text).map { (byLabel[it] ?: throw invalid("알 수 없는 서명 방식입니다: $it")).toInt() } }

	private fun signMethodCodes(text: String): List<Int> {
		val byLabel = enums.findDetail("BIZ_SIGN_METHOD")?.values.orEmpty().associate { it.label to it.code }
		return split(text).map { (byLabel[it] ?: throw invalid("알 수 없는 서명 종류입니다: $it")).toInt() }
	}

	/** ", " 로 이어 붙인 값을 나눈다. "-" 이거나 비면 빈 목록 */
	private fun split(text: String): List<String> = if (text.isBlank() || text == "-") emptyList() else text.split(", ").map { it.trim() }

	/** 권한 이름 → responsibility 비트마스크(2 조회, 1 서명, 4096 관리). 이 화면이 다루지 않는 비트는 그대로 둔다 */
	private fun responsibility(perm: List<String>, current: Int): Int {
		// 화면에서 고를 수 있는 권한의 비트만 다시 정하고 나머지 비트는 그대로 둔다
		val byLabel = bizEnums.selectable("BIZ_CONTRACTOR_PERM_SELECTABLE", "BIZ_CONTRACTOR_PERMISSION").associate { (code, label) -> label to code }
		val managed = byLabel.values.fold(0) { acc, bit -> acc or bit.toInt() }
		var bits = current and managed.inv()
		perm.forEach { bits = bits or (byLabel[it] ?: throw invalid("알 수 없는 권한입니다: $it")).toInt() }
		return bits
	}

	private fun intArray(list: List<Int>) = "{" + list.joinToString(",") + "}"

	private fun ts(instant: Instant) = Timestamp.from(instant)

	private fun contractId(jdbc: NamedParameterJdbcTemplate, viewCode: String): Long? =
		jdbc.query("select id from contract_bcontract where view_code = :code order by isdeleted, id desc limit 1", mapOf("code" to viewCode)) { rs, _ -> rs.getLong(1) }.firstOrNull()

	private fun invalid(message: String) = BusinessException(CommonErrorCode.INVALID_REQUEST, message)

	private fun db(): BizWriteDatabase = write.ifAvailable ?: throw IllegalStateException("Biz DB 쓰기 연결이 없습니다 (BIZ_DB_URL).")

	/** UPDATE 의 SET 절을 모은다. 컬럼명은 코드에 정해 둔 것만 넣고 값은 바인딩한다 */
	private class Sets {
		private val parts = mutableListOf<String>()
		private val params = mutableMapOf<String, Any?>()
		val count get() = parts.size

		fun set(column: String, value: Any?, cast: String? = null) {
			val key = "p" + parts.size
			parts += if (cast != null) "$column = cast(:$key as $cast)" else "$column = :$key"
			params[key] = value
		}

		fun raw(column: String, expression: String) {
			parts += "$column = $expression"
		}

		fun run(jdbc: NamedParameterJdbcTemplate, table: String, where: String, whereParams: Map<String, Any?>) {
			jdbc.update("update $table set ${parts.joinToString(", ")} where $where", params + whereParams)
		}
	}

	private data class Member(val id: Long, val userId: Long?, val responsibility: Int)

	private data class ProcessRow(val id: Long, val classification: Int, val data: JsonNode)

	private companion object {
		val KST: ZoneId = ZoneId.of("Asia/Seoul")
		val LANG_TO_BIZ = mapOf("ko" to "KOR", "en" to "ENG", "ja" to "JPN", "zh" to "CHA")
		const val EXTERNAL_ROLE_CODE = 1
		val SHARED_KEYS = setOf("user_confirm")
	}
}
