package app.buptle.buptlebiz

import app.buptle.operation.enums.EnumCatalogRepository
import org.springframework.stereotype.Component

/** 화면에 보일 이름과 Biz 값의 대응. 코드에 박지 않고 enum 표에서 읽는다 */
@Component
class BizEnums(private val enums: EnumCatalogRepository) {

	/** 값 → 이름. 사용 안 함으로 둔 값도 표시에는 쓴다 */
	fun labels(set: String): Map<String, String> = enums.findDetail(set)?.values?.associate { it.code to it.label }.orEmpty()

	/** 값의 이름. 표에 없으면 DEFAULT 값의 이름, 그것도 없으면 값 그대로 */
	fun label(set: String, code: Any): String = labels(set).let { it[code.toString()] ?: it["DEFAULT"] ?: code.toString() }

	/** 순서대로 (값, 이름) */
	fun values(set: String): List<Pair<String, String>> = enums.findDetail(set)?.values?.sortedBy { it.sortOrder }?.map { it.code to it.label }.orEmpty()

	/** [selectable] 표에 있는 값만, 이름은 [set] 표에서 읽는다. 순서는 [selectable] 을 따른다 */
	fun selectable(selectable: String, set: String): List<Pair<String, String>> {
		val names = labels(set)
		return values(selectable).map { (code, label) -> code to (names[code] ?: label) }
	}

	/** 새로 고를 수 있는(사용 중인) 값 */
	fun activeCodes(set: String): Set<String> = enums.findDetail(set)?.values?.filter { it.active }?.map { it.code }?.toSet().orEmpty()

	/** 이름 → 값 */
	fun codes(set: String): Map<String, String> = values(set).associate { (code, label) -> label to code }
}
