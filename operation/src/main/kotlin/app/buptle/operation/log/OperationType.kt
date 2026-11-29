package app.buptle.operation.log

enum class OperationType(val label: String) {
	SEARCH("검색"),
	VIEW("조회"),
	UPDATE("수정"),
	ADD("추가"),
	DELETE("삭제"),
	TRANSFER("이관"),
	EXPORT("추출"),
	FORCE_LOGOUT("강제 로그아웃"),
}
