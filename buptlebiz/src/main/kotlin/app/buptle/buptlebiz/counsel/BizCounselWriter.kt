package app.buptle.buptlebiz.counsel

import app.buptle.buptlebiz.BizEnums
import app.buptle.buptlebiz.db.BizWriteDatabase
import app.buptle.core.error.BusinessException
import app.buptle.core.error.CommonErrorCode
import java.sql.Timestamp
import java.time.Instant
import org.springframework.beans.factory.ObjectProvider
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate
import org.springframework.stereotype.Component

/**
 * 자문 수정. 수정 팝업에서 수정 가능으로 정한 값만 Biz DB 에 쓴다.
 * 삭제는 Biz 와 같이 isdeleted · delete_time 으로 남기고 행은 지우지 않는다. 대상이 없으면 null.
 */
@Component
class BizCounselWriter(
	private val write: ObjectProvider<BizWriteDatabase>,
	private val bizEnums: BizEnums,
) {

	fun update(schema: String, viewCode: String, r: CounselUpdateRequest): Int? = db().forTenant(schema) { jdbc ->
		val id = counselId(jdbc, viewCode) ?: return@forTenant null
		val current = jdbc.queryForMap("select title, status, counsel_type, show_range_type, create_time, update_time, isdeleted from counsel_bcounsel where id = :id for update", mapOf("id" to id))
		val s = Sets()
		r.name?.trim()?.takeIf { it != current["title"] }?.let {
			if (it.isEmpty()) throw invalid("자문명을 입력해 주세요.")
			s.set("title", it)
		}
		r.status?.takeIf { it != current["status"] }?.let { s.set("status", it.takeIf { v -> v in bizEnums.activeCodes("BIZ_COUNSEL_STATUS") } ?: throw invalid("선택할 수 없는 상태입니다: $it")) }
		r.counselType?.takeIf { it != current["counsel_type"] }?.let { s.set("counsel_type", code("BIZ_COUNSEL_TYPE", it)) }
		r.showRangeType?.takeIf { it != current["show_range_type"] }?.let { s.set("show_range_type", code("BIZ_COUNSEL_SHOW_RANGE", it)) }
		r.createdAt?.let { s.set("create_time", ts(it)) }
		r.deleted?.takeIf { it != current["isdeleted"] }?.let { s.deleted(it) }
		var changed = s.count
		r.projects?.let { changed += updateProjects(jdbc, id, it) }
		if (r.updatedAt != null) {
			s.set("update_time", ts(r.updatedAt))
			changed++
		}
		if (changed > 0) {
			if (r.updatedAt == null) s.raw("update_time", "now()")
			s.run(jdbc, "counsel_bcounsel", id)
		}
		changed
	}

	/** 연결 프로젝트를 이름 목록에 맞춘다. 새 이름은 이미 있는 프로젝트(epic_bepic)여야 한다. 바뀌면 1 */
	private fun updateProjects(jdbc: NamedParameterJdbcTemplate, counselId: Long, names: List<String>): Int {
		val linked = jdbc.query(
			"select ec.id, e.name from epic_bepic_counsel ec join epic_bepic e on e.id = ec.epic_id where ec.counsel_id = :id and ec.isdeleted = false",
			mapOf("id" to counselId),
		) { rs, _ -> rs.getLong("id") to rs.getString("name").orEmpty() }
		val wanted = names.map { it.trim() }.filter { it.isNotEmpty() }.distinct()
		val removed = linked.filter { it.second !in wanted }
		val added = wanted.filter { name -> linked.none { it.second == name } }
		removed.forEach { (linkId, _) ->
			jdbc.update("update epic_bepic_counsel set isdeleted = true, delete_time = now(), update_time = now() where id = :id", mapOf("id" to linkId))
		}
		added.forEach { name ->
			val epics = jdbc.query("select id from epic_bepic where name = :name and isdeleted = false", mapOf("name" to name)) { rs, _ -> rs.getLong(1) }
			if (epics.size != 1) throw invalid(if (epics.isEmpty()) "등록된 프로젝트가 아닙니다: $name" else "같은 이름의 프로젝트가 여러 개입니다: $name")
			jdbc.update(
				"insert into epic_bepic_counsel (create_time, update_time, isdeleted, epic_id, counsel_id) values (now(), now(), false, :epic, :counsel)",
				mapOf("epic" to epics.first(), "counsel" to counselId),
			)
		}
		return if (removed.isEmpty() && added.isEmpty()) 0 else 1
	}

	fun updateHistory(schema: String, viewCode: String, historyId: String, r: CounselHistoryUpdateRequest): Int? = db().forTenant(schema) { jdbc ->
		val counselId = counselId(jdbc, viewCode) ?: return@forTenant null
		val id = historyId.removePrefix("h").toLongOrNull() ?: return@forTenant null
		if (!exists(jdbc, "select count(*) from counsel_bcounsel_history where id = :id and counsel_id = :cid", id, counselId)) return@forTenant null
		val s = Sets()
		r.comment?.let { s.set("comment", it) }
		r.at?.let { s.set("create_time", ts(it)) }
		r.deleted?.let { s.deleted(it) }
		r.user?.let { name ->
			// 이 자문의 참여 유저만 액션 유저로 고를 수 있다
			val userId = jdbc.query(
				"""
				select u.id from users_user u join main_userprofile p on p.user_id = u.id
				where u.first_name = :name and p.id in (
				    select creator_id from counsel_bcounsel where id = :cid
				    union select userprofile_id from counsel_bapproval where counsel_id = :cid
				    union select userprofile_id from counsel_bcounsel_related where counsel_id = :cid
				    union select userprofile_id from counsel_bcounsel_circulation where counsel_id = :cid
				    union select l.user_profile_id from counsel_bcounsel_external_lawyer e join manage_blawfirmuserprofile l on l.id = e.lawfirm_userprofile_id where e.counsel_id = :cid)
				order by u.id limit 1
				""".trimIndent(),
				mapOf("name" to name, "cid" to counselId),
			) { rs, _ -> rs.getLong(1) }.firstOrNull() ?: throw invalid("이 자문의 참여 유저가 아닙니다: $name")
			s.set("create_user_id", userId)
			s.set("name", name)
		}
		val changed = s.count
		if (changed > 0) {
			s.raw("update_time", "now()")
			s.run(jdbc, "counsel_bcounsel_history", id)
			syncReplyFromHistory(jdbc, counselId, id, r)
		}
		changed
	}

	/** "코멘트 추가" 이력은 댓글의 복사본(extra_info.comment_id)이라, 내용 · 삭제를 댓글에도 맞춘다 */
	private fun syncReplyFromHistory(jdbc: NamedParameterJdbcTemplate, counselId: Long, historyId: Long, r: CounselHistoryUpdateRequest) {
		val replyId = jdbc.query(
			"select extra_info ->> 'comment_id' from counsel_bcounsel_history where id = :id and action_type = 'COMMENT'",
			mapOf("id" to historyId),
		) { rs, _ -> rs.getString(1)?.toLongOrNull() }.firstOrNull() ?: return
		if (!exists(jdbc, "select count(*) from counsel_bccomment where id = :id and counsel_id = :cid", replyId, counselId)) return
		val s = Sets()
		r.comment?.let { s.set("comment", it) }
		r.deleted?.let { s.deleted(it) }
		if (s.count == 0) return
		s.raw("update_time", "now()")
		s.run(jdbc, "counsel_bccomment", replyId)
	}

	/** 질문 · 답변은 삭제 유무만 바꾼다. 본문은 Biz 가 암호화해 저장해서 고치지 않는다 */
	fun updateContent(schema: String, viewCode: String, contentId: Long, r: CounselContentUpdateRequest): Int? = db().forTenant(schema) { jdbc ->
		val counselId = counselId(jdbc, viewCode) ?: return@forTenant null
		val deleted = jdbc.query(
			"select isdeleted from counsel_bccontent where id = :id and counsel_id = :cid for update",
			mapOf("id" to contentId, "cid" to counselId),
		) { rs, _ -> rs.getBoolean(1) }.firstOrNull() ?: return@forTenant null
		if (r.deleted == deleted) return@forTenant 0
		val s = Sets()
		s.deleted(r.deleted)
		s.raw("update_time", "now()")
		s.run(jdbc, "counsel_bccontent", contentId)
		1
	}

	fun updateReply(schema: String, viewCode: String, contentId: Long, replyId: Long, r: CounselReplyUpdateRequest): Int? = db().forTenant(schema) { jdbc ->
		val counselId = counselId(jdbc, viewCode) ?: return@forTenant null
		val current = jdbc.query(
			"select comment, isdeleted from counsel_bccomment where id = :id and counsel_id = :cid and content_id = :content for update",
			mapOf("id" to replyId, "cid" to counselId, "content" to contentId),
		) { rs, _ -> rs.getString(1).orEmpty() to rs.getBoolean(2) }.firstOrNull() ?: return@forTenant null
		val s = Sets()
		r.text?.takeIf { it != current.first }?.let {
			if (it.isBlank()) throw invalid("댓글 내용을 입력해 주세요.")
			s.set("comment", it)
		}
		r.deleted?.takeIf { it != current.second }?.let { s.deleted(it) }
		val changed = s.count
		if (changed > 0) {
			s.raw("update_time", "now()")
			s.run(jdbc, "counsel_bccomment", replyId)
			syncHistoryFromReply(jdbc, counselId, replyId, r)
		}
		changed
	}

	/** 댓글을 고치면 그 댓글을 복사해 둔 진행 이력도 같이 고친다 */
	private fun syncHistoryFromReply(jdbc: NamedParameterJdbcTemplate, counselId: Long, replyId: Long, r: CounselReplyUpdateRequest) {
		val ids = jdbc.query(
			"select id from counsel_bcounsel_history where counsel_id = :cid and action_type = 'COMMENT' and extra_info ->> 'comment_id' = :reply",
			mapOf("cid" to counselId, "reply" to replyId.toString()),
		) { rs, _ -> rs.getLong(1) }
		for (historyId in ids) {
			val s = Sets()
			r.text?.let { s.set("comment", it) }
			r.deleted?.let { s.deleted(it) }
			if (s.count == 0) return
			s.raw("update_time", "now()")
			s.run(jdbc, "counsel_bcounsel_history", historyId)
		}
	}

	/** 참여 유저 수정. 부서 · 전화번호는 유저 정보(main_userprofile)라 모든 화면에 반영된다 */
	fun updateMember(schema: String, viewCode: String, memberId: String, r: CounselMemberUpdateRequest): Int? = db().forTenant(schema) { jdbc ->
		val counselId = counselId(jdbc, viewCode) ?: return@forTenant null
		if (!memberId.startsWith("u")) throw invalid("유저 계정이 연결되지 않은 외부 변호사는 수정할 수 없습니다.")
		val profileId = memberId.removePrefix("u").toLongOrNull() ?: return@forTenant null
		val current = rolesOf(jdbc, counselId, profileId)
		if (current.isEmpty()) return@forTenant null
		var changed = 0

		val profile = jdbc.queryForMap("select department, tel_num from main_userprofile where id = :id", mapOf("id" to profileId))
		r.dept?.takeIf { it != (profile["department"] as? String).orEmpty() }?.let {
			jdbc.update("update main_userprofile set department = :v where id = :id", mapOf("v" to it, "id" to profileId))
			changed++
		}
		r.phone?.takeIf { it != (profile["tel_num"] as? String).orEmpty() }?.let {
			jdbc.update("update main_userprofile set tel_num = :v where id = :id", mapOf("v" to it, "id" to profileId))
			changed++
		}

		val active = current.filter { !it.value }.keys
		r.deleted?.let { deleted ->
			if (deleted != active.isEmpty()) {
				if (deleted && BizCounselReader.CREATOR in active) throw invalid("기안자는 삭제할 수 없습니다.")
				// 되살리면 회람인이 늘 수 있어 Biz 의 인원 제한을 확인한다
				if (!deleted && BizCounselReader.CIRCULATION in current.keys) requireCirculatorRoom(jdbc, counselId)
				current.keys.filter { it != BizCounselReader.CREATOR }.forEach { setRoleDeleted(jdbc, counselId, profileId, it, deleted) }
				changed++
			}
		}
		changed
	}

	/**
	 * 담당자 교체: [memberId] 가 맡은 역할을 다른 사내 유저에게 넘긴다. 기존 사람의 그 역할 행은 삭제 처리하고 새 행을 만든다
	 * (Biz 의 승인자 변경과 같다. 승인 역할은 마지막 행이 담당자라 되살리지 않고 항상 새로 넣는다). 새 담당자의 참여 ID
	 */
	fun replaceMember(schema: String, viewCode: String, r: CounselMemberReplaceRequest): String? = db().forTenant(schema) { jdbc ->
		val counselId = counselId(jdbc, viewCode) ?: return@forTenant null
		jdbc.query("select id from counsel_bcounsel where id = :id for update", mapOf("id" to counselId)) { rs, _ -> rs.getLong(1) }
		val role = roleCodes(listOf(r.role)).single()
		if (role == BizCounselReader.CREATOR) throw invalid("기안자는 교체할 수 없습니다.")
		val oldId = r.memberId.takeIf { it.startsWith("u") }?.removePrefix("u")?.toLongOrNull() ?: throw invalid("유저 계정이 연결되지 않은 참여자는 교체할 수 없습니다.")
		if (rolesOf(jdbc, counselId, oldId)[role] != false) throw invalid("그 역할을 맡고 있지 않습니다: ${r.role}")
		val newId = jdbc.query(
			"select p.id from main_userprofile p join users_user u on u.id = p.user_id where u.id = :id order by p.id limit 1",
			mapOf("id" to (r.userId.toLongOrNull() ?: throw invalid("user_id 는 숫자여야 합니다."))),
		) { rs, _ -> rs.getLong(1) }.firstOrNull() ?: throw invalid("사내 유저를 찾을 수 없습니다: ${r.userId}")
		if (newId == oldId) throw invalid("같은 유저로는 교체할 수 없습니다.")
		if (rolesOf(jdbc, counselId, newId)[role] == false) throw invalid("이미 그 역할을 맡고 있는 유저입니다.")
		setRoleDeleted(jdbc, counselId, oldId, role, true)
		addRole(jdbc, counselId, newId, role)
		"u$newId"
	}

	/** Biz 는 한 자문의 회람인을 [MAX_CIRCULATORS]명까지만 받는다 */
	private fun requireCirculatorRoom(jdbc: NamedParameterJdbcTemplate, counselId: Long) {
		val count = jdbc.queryForObject(
			"select count(distinct userprofile_id) from counsel_bcounsel_circulation where counsel_id = :cid and active = true and isdeleted = false",
			mapOf("cid" to counselId),
			Int::class.java,
		) ?: 0
		if (count >= MAX_CIRCULATORS) throw invalid("회람인은 ${MAX_CIRCULATORS}명까지만 둘 수 있습니다.")
	}

	/** 이 자문에서 유저가 가진 역할 → 삭제됐는지 */
	private fun rolesOf(jdbc: NamedParameterJdbcTemplate, counselId: Long, profileId: Long): Map<String, Boolean> {
		val rows = jdbc.query(
			"""
			select 'CREATOR' as role, false as deleted from counsel_bcounsel where id = :cid and creator_id = :pid
			union all select case approval_type when 'DEPT' then 'DEPT' when 'FINAL' then 'FINAL' else 'REVIEW' end, isdeleted from counsel_bapproval where counsel_id = :cid and userprofile_id = :pid
			union all select 'RELATED', isdeleted from counsel_bcounsel_related where counsel_id = :cid and userprofile_id = :pid
			union all select 'CIRCULATION', isdeleted from counsel_bcounsel_circulation where counsel_id = :cid and userprofile_id = :pid and active = true
			union all select 'EXTERNAL', e.isdeleted from counsel_bcounsel_external_lawyer e join manage_blawfirmuserprofile l on l.id = e.lawfirm_userprofile_id where e.counsel_id = :cid and l.user_profile_id = :pid
			""".trimIndent(),
			mapOf("cid" to counselId, "pid" to profileId),
		) { rs, _ -> rs.getString("role") to rs.getBoolean("deleted") }
		return rows.groupBy({ it.first }, { it.second }).mapValues { (_, deleted) -> deleted.all { it } }
	}

	/** 역할을 더한다. 삭제해 둔 행이 있으면 되살리고, 없으면 새로 넣는다 */
	private fun addRole(jdbc: NamedParameterJdbcTemplate, counselId: Long, profileId: Long, role: String) {
		if (role == BizCounselReader.CREATOR) throw invalid("기안자는 추가할 수 없습니다.")
		if (role == BizCounselReader.CIRCULATION) requireCirculatorRoom(jdbc, counselId)
		val approval = role == BizCounselReader.DEPT || role == BizCounselReader.REVIEW || role == BizCounselReader.FINAL
		if (!approval && setRoleDeleted(jdbc, counselId, profileId, role, false) > 0) return
		val p = mapOf("cid" to counselId, "pid" to profileId, "type" to role)
		val sql = when (role) {
			BizCounselReader.DEPT, BizCounselReader.REVIEW, BizCounselReader.FINAL ->
				"insert into counsel_bapproval (counsel_id, userprofile_id, status, approval_type, create_time, update_time, isdeleted) values (:cid, :pid, 'REGISTERED', :type, now(), now(), false)"
			BizCounselReader.RELATED ->
				"insert into counsel_bcounsel_related (create_time, update_time, isdeleted, counsel_id, userprofile_id, approval_type) values (now(), now(), false, :cid, :pid, 'RELATED')"
			BizCounselReader.CIRCULATION ->
				"""
				insert into counsel_bcounsel_circulation (counsel_id, status, active, userprofile_id, create_userprofile_id, update_userprofile_id, create_time, update_time, isdeleted)
				select id, 'PROGRESS', true, :pid, creator_id, creator_id, now(), now(), false from counsel_bcounsel where id = :cid
				""".trimIndent()
			else -> {
				val lawyer = jdbc.query("select id from manage_blawfirmuserprofile where user_profile_id = :pid order by id limit 1", p) { rs, _ -> rs.getLong(1) }.firstOrNull()
					?: throw invalid("외부 변호사로 등록된 유저가 아닙니다.")
				jdbc.update(
					"""
					insert into counsel_bcounsel_external_lawyer (counsel_id, lawfirm_userprofile_id, create_userprofile_id, create_time, update_time, isdeleted)
					select id, :lawyer, creator_id, now(), now(), false from counsel_bcounsel where id = :cid
					""".trimIndent(),
					mapOf("cid" to counselId, "lawyer" to lawyer),
				)
				return
			}
		}
		jdbc.update(sql, p)
	}

	/** 한 역할의 행을 삭제 처리하거나 되살린다. 바뀐 행 수 */
	private fun setRoleDeleted(jdbc: NamedParameterJdbcTemplate, counselId: Long, profileId: Long, role: String, deleted: Boolean): Int {
		if (role == BizCounselReader.CREATOR) return 0
		val p = mapOf("cid" to counselId, "pid" to profileId, "deleted" to deleted, "type" to role)
		val set = "set isdeleted = :deleted, delete_time = case when :deleted then now() else null end, update_time = now()"
		val where = "where counsel_id = :cid and isdeleted <> :deleted"
		val sql = when (role) {
			BizCounselReader.DEPT, BizCounselReader.FINAL -> "update counsel_bapproval $set $where and userprofile_id = :pid and approval_type = :type"
			BizCounselReader.REVIEW -> "update counsel_bapproval $set $where and userprofile_id = :pid and approval_type not in ('DEPT', 'FINAL')"
			BizCounselReader.RELATED -> "update counsel_bcounsel_related $set $where and userprofile_id = :pid"
			BizCounselReader.CIRCULATION -> "update counsel_bcounsel_circulation $set $where and userprofile_id = :pid and active = true"
			else -> "update counsel_bcounsel_external_lawyer $set $where and lawfirm_userprofile_id in (select id from manage_blawfirmuserprofile where user_profile_id = :pid)"
		}
		return jdbc.update(sql, p)
	}

	private fun roleCodes(labels: List<String>): List<String> {
		val byLabel = bizEnums.codes(BizCounselReader.ROLE_SET)
		return labels.map { byLabel[it] ?: throw invalid("알 수 없는 역할입니다: $it") }.distinct()
	}

	private fun code(set: String, value: String): String = value.takeIf { it in bizEnums.labels(set) } ?: throw invalid("선택할 수 없는 값입니다: $value")

	private fun counselId(jdbc: NamedParameterJdbcTemplate, viewCode: String): Long? =
		jdbc.query("select id from counsel_bcounsel where view_code = :code order by isdeleted, id desc limit 1", mapOf("code" to viewCode)) { rs, _ -> rs.getLong(1) }.firstOrNull()

	private fun exists(jdbc: NamedParameterJdbcTemplate, sql: String, id: Long, counselId: Long) =
		(jdbc.queryForObject(sql, mapOf("id" to id, "cid" to counselId), Int::class.java) ?: 0) > 0

	private fun ts(at: Instant) = Timestamp.from(at)

	private fun invalid(message: String) = BusinessException(CommonErrorCode.INVALID_REQUEST, message)

	private fun db(): BizWriteDatabase = write.ifAvailable ?: throw IllegalStateException("Biz DB 쓰기 연결이 없습니다 (BIZ_DB_URL).")

	private companion object {
		const val MAX_CIRCULATORS = 5
	}

	/** UPDATE 의 SET 절을 모은다. 표와 컬럼 이름은 코드에 정해 둔 것만 넣고 값은 바인딩한다 */
	private class Sets {
		private val parts = mutableListOf<String>()
		private val params = mutableMapOf<String, Any?>()
		var count = 0
			private set

		fun set(column: String, value: Any?) {
			val key = "p" + parts.size
			parts += "$column = :$key"
			params[key] = value
			count++
		}

		fun raw(column: String, expression: String) {
			parts += "$column = $expression"
		}

		/** 삭제 유무와 삭제 일시를 함께 바꾼다. 한 항목으로 센다 */
		fun deleted(value: Boolean) {
			set("isdeleted", value)
			raw("delete_time", if (value) "now()" else "null")
		}

		fun run(jdbc: NamedParameterJdbcTemplate, table: String, id: Long) {
			jdbc.update("update $table set ${parts.joinToString(", ")} where id = :rowId", params + ("rowId" to id))
		}
	}
}
