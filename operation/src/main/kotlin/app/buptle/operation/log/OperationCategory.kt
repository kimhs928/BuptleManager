package app.buptle.operation.log

/** 작업 대상 영역 (category1). 세부 영역은 [OperationSubCategory] (category2) */
enum class OperationCategory(val label: String) {
	COMPANY("고객사 정보"),
	CONTRACT("계약"),
	COUNSEL("자문"),
	LAWSUIT("소송"),
	USER("유저"),
	ERROR_REPORT("오류 리포트"),
	SYNC("연동"),
}
