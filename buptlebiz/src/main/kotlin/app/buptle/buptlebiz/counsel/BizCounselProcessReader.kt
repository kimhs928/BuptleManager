package app.buptle.buptlebiz.counsel

import app.buptle.buptlebiz.BizEnums
import app.buptle.buptlebiz.db.BizDatabase
import app.buptle.operation.enums.EnumCatalogRepository
import java.sql.ResultSet
import java.time.Instant
import org.springframework.beans.factory.ObjectProvider
import org.springframework.stereotype.Component
import tools.jackson.databind.JsonNode
import tools.jackson.databind.ObjectMapper

/**
 * 자문의 프로세스(설정 · 단계 안내), 진행 히스토리, 이메일을 Biz DB 에서 읽는다 (조회 전용).
 * 프로세스 설정은 고객사 컨피그(COUNSEL_*_SETTING)가 자문을 만들 때 counsel_bcounsel 컬럼으로 복사된 값을 쓴다.
 * 단계(분류)와 상태 이름은 BuptleManager 의 enum 표(BIZ_COUNSEL_STATUS)에서 가져온다.
 */
@Component
class BizCounselProcessReader(
	private val biz: ObjectProvider<BizDatabase>,
	private val enums: EnumCatalogRepository,
	private val reader: BizCounselReader,
	private val json: ObjectMapper,
	private val bizEnums: BizEnums,
) {

	/** 자문이 없으면 null */
	fun process(schema: String, viewCode: String): CounselProcessResponse? = db().forTenant(schema) { jdbc ->
		val id = reader.counselId(jdbc, viewCode) ?: return@forTenant null
		val cfg = jdbc.query(
			"select config_manage, ismanaged, is_circulation, is_que_reply, is_ans_reply from counsel_bcounsel where id = :id",
			mapOf("id" to id),
		) { rs, _ ->
			Settings(
				dept = rs.getString("config_manage") == "True",
				final = rs.getString("ismanaged") == BizCounselReader.FINAL_APPROVAL_REQUIRED,
				circulation = rs.getBoolean("is_circulation"),
				queReply = rs.getBoolean("is_que_reply"),
				ansReply = rs.getBoolean("is_ans_reply"),
			)
		}.first()

		fun pair(set: String) = bizEnums.label(set, "1") to bizEnums.label(set, "0")
		val need = pair("BIZ_WF_NEED_YN")
		val use = pair("BIZ_USE_YN")
		val attrs = listOf(
			attr("deptApproval", "부서장 승인", cfg.dept, need),
			attr("finalApproval", "최종 승인", cfg.final, need),
			attr("circulation", "회람", cfg.circulation, need),
			attr("queReply", "질문 댓글", cfg.queReply, use),
			attr("ansReply", "답변 댓글", cfg.ansReply, use),
		)

		val roleLabels = reader.labels(BizCounselReader.ROLE_SET)
		val sources = reader.sources(jdbc, id).filter { !it.deleted }
		val profiles = reader.profiles(jdbc, sources.mapNotNull { it.profileId }.distinct())
		val lawyers = reader.lawyers(jdbc, sources.mapNotNull { it.lawyerId }.distinct())
		fun people(roles: List<String>) = sources.filter { it.role in roles }.distinctBy { it.key + it.role }.map { s ->
			val profile = s.profileId?.let { profiles[it] }
			val name = profile?.name ?: s.lawyerId?.let { lawyers[it]?.name }.orEmpty()
			val dept = profile?.dept.orEmpty()
			CounselGuidePerson(name, listOf(dept, (roleLabels[s.role] ?: s.role)).filter { it.isNotEmpty() }.joinToString(" · "))
		}

		val detail = enums.findDetail(STATUS_SET)
		val guide = detail?.groups.orEmpty().sortedBy { it.sortOrder }.filter { it.code != STOP_GROUP }.map { g ->
			CounselGuideStageResponse(g.name, STAGE_OPTION[g.code], people(STAGE_ROLES[g.code].orEmpty()))
		}
		CounselProcessResponse(attrs, guide)
	}

	fun history(schema: String, viewCode: String): List<CounselHistoryResponse>? {
		val stages = stageNames()
		return db().forTenant(schema) { jdbc ->
			val id = reader.counselId(jdbc, viewCode) ?: return@forTenant null
			val rows = jdbc.query(
				"""
				select h.id, h.action_type, h.action_text, h.create_time, h.isdeleted, h.comment, h.file, h.extra_info::text as extra_info,
				       coalesce(nullif(h.name, ''), u.first_name, '') as user_name
				from counsel_bcounsel_history h
				left join users_user u on u.id = h.create_user_id
				where h.counsel_id = :id and h.action_type <> :receive
				order by h.create_time, h.id
				""".trimIndent(),
				mapOf("id" to id, "receive" to ACTION_BCC_RECEIVE),
			) { rs, _ ->
				val extra = parse(rs.getString("extra_info"))
				val origin = extra?.get("origin_status")?.asText().orEmpty()
				val target = extra?.get("status")?.asText().orEmpty()
				HistoryRow(
					rs.getLong("id"),
					rs.getString("action_type").orEmpty(),
					rs.getTimestamp("create_time")?.toInstant() ?: Instant.EPOCH,
					CounselHistoryResponse(
						id = "h${rs.getLong("id")}",
						action = rs.getString("action_text").orEmpty(),
						at = rs.getTimestamp("create_time")?.toInstant() ?: Instant.EPOCH,
						deleted = rs.getBoolean("isdeleted"),
						comment = rs.getString("comment").orEmpty(),
						body = "",
						from = stages[origin] ?: origin,
						to = stages[target] ?: target,
						stageMove = origin.isNotEmpty() && target.isNotEmpty() && origin != target,
						user = rs.getString("user_name").orEmpty(),
						attachments = files(jdbc, rs),
						replyId = if (rs.getString("action_type") == "COMMENT") extra?.get("comment_id")?.takeUnless { it.isNull }?.asText()?.let { "r$it" }.orEmpty() else "",
					),
				)
			}
			val bodies = contentLinks(jdbc, id, rows).values.filter { !it.deleted }.associate { it.historyId to it.text }
			rows.map {
				val body = bodies[it.id].orEmpty()
				val comment = it.response.comment
				// 답변 등록 이력은 코멘트 칸에도 답변 내용이 그대로 들어 있다. 본문과 같으면 코멘트로는 보여 주지 않는다
				val duplicated = body.isNotEmpty() && squash(comment) == squash(body)
				it.response.copy(body = body, comment = if (duplicated) "" else comment)
			}
		}
	}

	/**
	 * 본문(counsel_bccontent)은 이력과 직접 연결된 컬럼이 없다. 본문이 만들어지는 이력(질문=자문 생성, 답변=검토자 답변 완료/수정)에서
	 * 본문이 만들어진 시각과 가장 가까운 이력 한 줄에 붙인다. 본문 ID → 연결 (삭제된 본문 포함)
	 */
	private fun contentLinks(jdbc: org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate, counselId: Long, rows: List<HistoryRow>): Map<Long, ContentLink> {
		val contents = jdbc.query(
			"select id, status, content_text, create_time, isdeleted from counsel_bccontent where counsel_id = :id and coalesce(content_text, '') <> '' order by isdeleted desc, id",
			mapOf("id" to counselId),
		) { rs, _ -> Content(rs.getLong("id"), rs.getString("status").orEmpty(), rs.getString("content_text").orEmpty(), rs.getTimestamp("create_time")?.toInstant() ?: Instant.EPOCH, rs.getBoolean("isdeleted")) }
		val out = mutableMapOf<Long, ContentLink>()
		for (content in contents) {
			val types = CONTENT_ACTIONS[content.status] ?: continue
			val target = rows.filter { it.actionType in types }.minByOrNull { kotlin.math.abs(java.time.Duration.between(it.at, content.at).toMillis()) } ?: continue
			out[content.id] = ContentLink(target.id, cleanText(content.text), content.deleted)
		}
		return out
	}

	private data class ContentLink(val historyId: Long, val text: String, val deleted: Boolean)

	/** content_text 에는 &nbsp; 같은 HTML 글자와 줄바꿈 문자(CR)가 섞여 있어 읽기 좋게 정리한다 */
	private fun cleanText(raw: String): String =
		raw.replace("&nbsp;", " ").replace("&amp;", "&").replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", "\"")
			.replace(CRLF, "\n").replace(CR, "\n").lines().joinToString("\n") { it.trim() }.replace(BLANK_LINES, "\n\n").trim()

	/** 같은 내용인지 비교하려고 공백과 줄바꿈을 모두 뺀 글자 */
	private fun squash(text: String): String = cleanText(text).filter { !it.isWhitespace() }

	private data class HistoryRow(val id: Long, val actionType: String, val at: Instant, val response: CounselHistoryResponse)

	private data class Content(val id: Long, val status: String, val text: String, val at: Instant, val deleted: Boolean)

	/** 이메일 탭 = 스마트 이메일 수신 이력(action_type 'BCCRECEIVE'). 본문은 main_smart_email_content 에서 읽는다 */
	fun emails(schema: String, viewCode: String): List<CounselEmailResponse>? = db().forTenant(schema) { jdbc ->
		val id = reader.counselId(jdbc, viewCode) ?: return@forTenant null
		jdbc.query(
			"""
			select h.id, h.create_time, h.update_time, h.name, h.extra_info::text as extra_info,
			       coalesce(c.email_info ->> 'message_txt', c.email_info ->> 'message', '') as body
			from counsel_bcounsel_history h
			left join main_smart_email_content c on c.app_code = 'COUNSEL' and c.history_id = h.id and c.isdeleted = false
			where h.counsel_id = :id and h.action_type = :receive and h.isdeleted = false
			order by h.create_time desc, h.id desc
			""".trimIndent(),
			mapOf("id" to id, "receive" to ACTION_BCC_RECEIVE),
		) { rs, _ ->
			val extra = parse(rs.getString("extra_info"))
			val from = person(extra?.get("from")) ?: Person(rs.getString("name").orEmpty(), "")
			val to = person(extra?.get("to")) ?: Person("", "")
			CounselEmailResponse(
				id = "e${rs.getLong("id")}",
				createdAt = rs.instant("create_time") ?: Instant.EPOCH,
				updatedAt = rs.instant("update_time") ?: Instant.EPOCH,
				sender = from.name,
				senderMail = from.mail,
				receiver = to.name,
				receiverMail = to.mail,
				subject = extra?.get("subject")?.asText().orEmpty(),
				link = "",
				body = htmlToText(rs.getString("body").orEmpty()),
			)
		}
	}

	/** 이력의 file 컬럼에 적힌 첨부파일. 파일 행이 지워졌어도 ID 는 남긴다 */
	private fun files(jdbc: org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate, rs: ResultSet): List<CounselHistoryFile> {
		val ids = (rs.getArray("file")?.array as? Array<*>)?.mapNotNull { (it as? Number)?.toLong() }.orEmpty()
		if (ids.isEmpty()) return emptyList()
		val names = jdbc.query("select id, name from counsel_bcattachment where id in (:ids)", mapOf("ids" to ids)) { r, _ -> r.getLong(1) to r.getString(2).orEmpty() }.toMap()
		return ids.map { CounselHistoryFile(it, names[it].orEmpty()) }
	}

	/** 질문 · 답변(counsel_bccontent)과 거기 달린 댓글(counsel_bccomment). 삭제 포함. 자문이 없으면 null */
	fun comments(schema: String, viewCode: String): List<CounselCommentResponse>? {
		val types = reader.labels("BIZ_COUNSEL_CONTENT_STATUS")
		// 본문이 붙는 이력 줄을 히스토리와 같은 방법으로 찾는다
		val events = db().forTenant(schema) { jdbc ->
			val id = reader.counselId(jdbc, viewCode) ?: return@forTenant null
			jdbc.query(
				"select id, action_type, create_time from counsel_bcounsel_history where counsel_id = :id order by create_time, id",
				mapOf("id" to id),
			) { rs, _ -> rs.getLong("id") to (rs.getString("action_type").orEmpty() to (rs.getTimestamp("create_time")?.toInstant() ?: Instant.EPOCH)) }
		} ?: return null
		val rows = events.map { (hid, e) -> HistoryRow(hid, e.first, e.second, CounselHistoryResponse("h$hid", "", e.second, false, "", "", "", "", false, "")) }
		return db().forTenant(schema) { jdbc ->
			val id = reader.counselId(jdbc, viewCode) ?: return@forTenant null
			val links = contentLinks(jdbc, id, rows)
			val replies = jdbc.query(
				"""
				select c.id, c.content_id, c.comment, c.create_time, c.isdeleted, u.first_name
				from counsel_bccomment c left join users_user u on u.id = c.user_id
				where c.counsel_id = :id and c.content_id is not null
				order by c.create_time, c.id
				""".trimIndent(),
				mapOf("id" to id),
			) { rs, _ ->
				rs.getLong("content_id") to CounselReplyResponse(
					"r${rs.getLong("id")}", rs.getString("first_name").orEmpty(), rs.getString("comment").orEmpty(),
					rs.instant("create_time") ?: Instant.EPOCH, rs.getBoolean("isdeleted"),
				)
			}.groupBy({ it.first }, { it.second })
			jdbc.query(
				"""
				select c.id, c.status, c.content_text, c.create_time, c.update_time, c.delete_time, c.isdeleted, c.is_active, u.first_name
				from counsel_bccontent c
				left join main_userprofile p on p.id = c.userprofile_id
				left join users_user u on u.id = p.user_id
				where c.counsel_id = :id
				order by c.create_time, c.id
				""".trimIndent(),
				mapOf("id" to id),
			) { rs, _ ->
				val contentId = rs.getLong("id")
				val status = rs.getString("status").orEmpty()
				val text = cleanText(rs.getString("content_text").orEmpty())
				val deleted = rs.getBoolean("isdeleted")
				CounselCommentResponse(
					id = "c$contentId",
					text = text,
					type = types[status] ?: status,
					typeCode = status,
					author = rs.getString("first_name").orEmpty(),
					at = rs.instant("create_time") ?: Instant.EPOCH,
					updatedAt = rs.instant("update_time") ?: Instant.EPOCH,
					deleted = deleted,
					deletedAt = if (deleted) rs.instant("delete_time") else null,
					historyId = links[contentId]?.let { "h${it.historyId}" }.orEmpty(),
					replies = replies[contentId].orEmpty(),
					struck = !rs.getBoolean("is_active"),
				)
			}
		}
	}

	private fun attr(key: String, label: String, on: Boolean, options: Pair<String, String>) =
		CounselWorkflowAttrResponse(key, label, "single", listOf(options.first, options.second), listOf(if (on) options.first else options.second))

	/** 상태 코드 → 단계(분류) 이름. 히스토리의 이전/이후 단계 표시에 쓴다 */
	private fun stageNames(): Map<String, String> {
		val detail = enums.findDetail(STATUS_SET) ?: return emptyMap()
		val groups = detail.groups.associate { it.code to it.name }
		return detail.values.mapNotNull { v -> v.groupCode?.let { g -> groups[g]?.let { v.code to it } } }.toMap()
	}

	private data class Settings(val dept: Boolean, val final: Boolean, val circulation: Boolean, val queReply: Boolean, val ansReply: Boolean)

	private data class Person(val name: String, val mail: String)

	/** "이름 <주소>" 문자열 또는 그 목록(첫 번째 사람)을 이름과 주소로 나눈다 */
	private fun person(node: JsonNode?): Person? {
		val raw = when {
			node == null || node.isNull -> return null
			node.isArray -> node.values().firstOrNull()?.asText() ?: return null
			else -> node.asText()
		}.trim()
		if (raw.isEmpty()) return null
		val m = ADDRESS.matchEntire(raw)
		return if (m != null) Person(m.groupValues[1].trim().trim('"'), m.groupValues[2].trim()) else Person("", raw)
	}

	private fun parse(raw: String?): JsonNode? = raw?.let { runCatching { json.readTree(it) }.getOrNull() }

	private fun htmlToText(html: String): String =
		html.replace(Regex("(?i)<br\\s*/?>|</p>|</div>"), "\n").replace(Regex("<[^>]+>"), "").replace("&nbsp;", " ").replace("&amp;", "&").replace("&lt;", "<").replace("&gt;", ">").trim()

	private fun db(): BizDatabase = biz.ifAvailable ?: throw IllegalStateException("Biz DB 가 연결되어 있지 않습니다 (BIZ_DB_URL).")

	private fun ResultSet.instant(column: String): Instant? = getTimestamp(column)?.toInstant()

	private companion object {
		const val STATUS_SET = "BIZ_COUNSEL_STATUS"
		const val STOP_GROUP = "CNS_GRP_STOP"
		const val ACTION_BCC_RECEIVE = "BCCRECEIVE"
		const val CR = "\r"
		const val CRLF = "\r\n"
		val BLANK_LINES = Regex("\n{3,}")

		/** 본문 종류(counsel_bccontent.status) → 그 본문이 만들어지는 이력의 action_type */
		val CONTENT_ACTIONS = mapOf(
			"REQUESTED" to setOf("CREATE"),
			"ANSWERED" to setOf("ANSWER_REVIEWER", "EDIT_ANSWER"),
		)
		val ADDRESS = Regex("(.*)<([^>]*)>")

		/** 단계 → 거기서 일하는 사람의 출처 */
		val STAGE_ROLES = mapOf(
			"CNS_GRP_DRAFT" to listOf(BizCounselReader.CREATOR),
			"CNS_GRP_DEPT" to listOf(BizCounselReader.DEPT),
			"CNS_GRP_REVIEW" to listOf(BizCounselReader.REVIEW, BizCounselReader.EXTERNAL),
			"CNS_GRP_CIRCULATION" to listOf(BizCounselReader.CIRCULATION),
			"CNS_GRP_FINAL" to listOf(BizCounselReader.FINAL),
			"CNS_GRP_DONE" to listOf(BizCounselReader.CREATOR),
		)

		/** 단계가 어느 프로세스 설정을 따르는지. 그 설정이 '불필요'면 단계는 흐리게 보인다 */
		val STAGE_OPTION = mapOf(
			"CNS_GRP_DEPT" to "deptApproval",
			"CNS_GRP_CIRCULATION" to "circulation",
			"CNS_GRP_FINAL" to "finalApproval",
		)
	}
}
