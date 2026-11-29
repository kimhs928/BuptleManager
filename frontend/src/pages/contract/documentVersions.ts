import type { DocumentVersionApi } from '../../lib/contractApi'

export type VersionRow = {
  doc: DocumentVersionApi
  /** 만든 순서대로 매긴 번호 (딸린 문서는 원본 번호를 따라간다) */
  no: number
  /** 바로 앞 버전과 파일 이름이 다르다 */
  changed: boolean
  /** 지금 쓰는 문서 (삭제되지 않은 '저장완료' 중 가장 나중) */
  current: boolean
  /** 검토본 등 딸린 문서 */
  children: DocumentVersionApi[]
}

/** 저장완료 상태 코드 (contract_bdocument.status) */
const SAVED = 1

/** 다중 계약서 묶음(group)별로 나눠, 최신 버전이 위로 오게 정리한다 */
export function toVersionGroups(docs: DocumentVersionApi[]): { group: number | null; rows: VersionRow[] }[] {
  const ids = new Set(docs.map((d) => d.id))
  const roots = docs.filter((d) => d.parentId === null || !ids.has(d.parentId))
  const childrenOf = (id: number) => docs.filter((d) => d.parentId === id && d.id !== id)
  const groups = [...new Set(roots.map((d) => d.group))]
  return groups.map((group) => {
    const own = roots.filter((d) => d.group === group)
    const current = [...own].reverse().find((d) => !d.deleted && !d.hidden && d.status?.code === SAVED)
    const rows = own.map((doc, i) => {
      const prev = own[i - 1]
      return {
        doc,
        no: i + 1,
        changed: !prev || prev.fileName !== doc.fileName || prev.scanFileName !== doc.scanFileName,
        current: doc.id === current?.id,
        children: childrenOf(doc.id),
      }
    })
    return { group, rows: rows.reverse() }
  })
}
