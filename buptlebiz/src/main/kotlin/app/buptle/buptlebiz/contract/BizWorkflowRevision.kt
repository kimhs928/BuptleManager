package app.buptle.buptlebiz.contract

import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate

/**
 * 워크플로우 한 버전(rev_num)의 설정을 새 rev_num 으로 복사한다. workflow_id 는 바꾸지 않는다.
 *
 * Biz 는 "삭제되지 않은 process 중 id 가 가장 큰 행의 rev_num" 을 최신 버전으로 보고 새 계약에 적용한다.
 * 그래서 한 계약만 고칠 때는 (1) 그 계약 전용 복사본을 만들고 (2) 원래 최신 버전을 한 번 더 복사해 다시 최신이 되게 한다.
 * rev_num 을 가진 표는 process, option, contractor 셋이다. 컬럼은 DB 에서 읽어 모두 그대로 옮긴다.
 */
internal object BizWorkflowRevision {

	private const val PROCESS = "workflows_bworkflow_process"
	private const val OPTION = "workflows_bworkflow_option"
	private const val CONTRACTOR = "workflows_bworkflow_contractor"

	/** 가장 최근에 넣은(=Biz 가 새 계약에 쓰는) rev_num. 없으면 null */
	fun latest(jdbc: NamedParameterJdbcTemplate, workflowId: Long): String? =
		jdbc.query(
			"select rev_num::text from $PROCESS where workflow_id = :wid and isdeleted = false order by id desc limit 1",
			mapOf("wid" to workflowId),
		) { rs, _ -> rs.getString(1) }.firstOrNull()

	/** [from] 의 삭제되지 않은 설정을 [to] 로 복사한다. 원본 process id → 새 process id */
	fun copy(jdbc: NamedParameterJdbcTemplate, workflowId: Long, from: String, to: String): Map<Long, Long> {
		val params = mapOf("wid" to workflowId, "from" to from)
		fun ids(table: String) = jdbc.query(
			"select id from $table where workflow_id = :wid and rev_num::text = :from and isdeleted = false order by id",
			params,
		) { rs, _ -> rs.getLong(1) }

		val processColumns = columns(jdbc, PROCESS)
		// 원본의 id 순서대로 넣어 새 행의 순서도 같게 한다
		val processes = ids(PROCESS).associateWith { insertCopy(jdbc, PROCESS, processColumns, it, to, null) }

		val optionColumns = columns(jdbc, OPTION)
		val options = jdbc.query(
			"select id, workflow_process_id from $OPTION where workflow_id = :wid and rev_num::text = :from and isdeleted = false order by id",
			params,
		) { rs, _ -> rs.getLong(1) to (rs.getObject(2) as? Number)?.toLong() }
		for ((id, processId) in options) {
			// 삭제된 process 에 달린 option 은 옮기지 않는다
			val mapped = processId?.let { processes[it] ?: continue }
			insertCopy(jdbc, OPTION, optionColumns, id, to, mapped)
		}

		val contractorColumns = columns(jdbc, CONTRACTOR)
		ids(CONTRACTOR).forEach { insertCopy(jdbc, CONTRACTOR, contractorColumns, it, to, null) }
		return processes
	}

	private fun columns(jdbc: NamedParameterJdbcTemplate, table: String): List<String> {
		val columns = jdbc.query(
			"select column_name from information_schema.columns where table_schema = current_schema() and table_name = :table and column_name <> 'id' order by ordinal_position",
			mapOf("table" to table),
		) { rs, _ -> rs.getString(1) }
		check("rev_num" in columns) { "$table 의 컬럼을 읽지 못했습니다." }
		return columns
	}

	private fun insertCopy(jdbc: NamedParameterJdbcTemplate, table: String, columns: List<String>, id: Long, rev: String, processId: Long?): Long {
		val names = columns.joinToString { "\"$it\"" }
		val values = columns.joinToString {
			when (it) {
				"rev_num" -> "cast(:rev as uuid)"
				"create_time", "update_time" -> "now()"
				"workflow_process_id" -> ":processId"
				else -> "\"$it\""
			}
		}
		return checkNotNull(
			jdbc.queryForObject(
				"insert into $table ($names) select $values from $table where id = :id returning id",
				mapOf("id" to id, "rev" to rev, "processId" to processId),
				Long::class.java,
			),
		)
	}
}
