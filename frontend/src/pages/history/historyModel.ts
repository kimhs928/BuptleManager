import { formatDateTime, formatDateTimeSec } from '../../lib/date'
import type { HistoryApi } from '../../lib/historyApi'
import { texts } from '../../texts'

/** 작동 기능 (작업 대상 영역, category1 의 이름) */
export type HistoryFunc = string
/** 작업 유형 (수정, 추가, 삭제, 이관, 추출, 강제 로그아웃 ...) */
export type HistoryType = string

/** 검색 조건의 작동 기능 선택지 (서버 OperationCategory 의 이름) */
export const HISTORY_FUNCS: HistoryFunc[] = ['계약', '자문', '소송', '유저', '오류 리포트', '고객사 정보', '연동']

/** 작동 기능 이름 → 서버 OperationCategory */
const CATEGORY_OF: Record<string, string> = { 계약: 'CONTRACT', 자문: 'COUNSEL', 소송: 'LAWSUIT', 유저: 'USER', '오류 리포트': 'ERROR_REPORT', '고객사 정보': 'COMPANY', 연동: 'SYNC' }

export const categoryOf = (func: HistoryFunc) => CATEGORY_OF[func] ?? ''

/** 값이 없는 상태 (변경 전 값이 이것이면 추가, 변경 후 값이 이것이면 삭제) */
export const HISTORY_EMPTY = '-'

export type HistoryDiffKind = '변경' | '추가' | '삭제'

/** 항목 하나의 원래 데이터와 수정한 데이터 */
export type HistoryDiff = { label: string; before: string; after: string; kind: HistoryDiffKind }

/** 바뀌지 않은 항목 (전체 데이터 비교에서 맥락을 보여 준다) */
export type HistoryField = { label: string; value: string }

export type HistoryRecord = {
  id: number
  /** 대상 문서 ID (계약 · 자문 · 소송). 문서와 관계없는 작업이면 빈 문자열 */
  docId: string
  /** YYYY-MM-DD HH:mm */
  at: string
  user: string
  customerId: string
  customerName: string
  ticket: string
  zendeskId: string
  func: HistoryFunc
  type: HistoryType
  target: string
  before: string
  after: string
  reason: string
  /** 바뀐 항목. 원래 데이터와 수정한 데이터를 항목마다 담는다 */
  diffs: HistoryDiff[]
  /** 바뀌지 않은 항목 (팝업에 수정불가로 보였던 값) */
  keep: HistoryField[]
}

const c = texts.contract
const u = texts.user.edit

/** 항목 이름(서버가 남긴 키)을 화면 이름으로. 세부 영역(category2)마다 다르고, 없으면 키를 그대로 보여 준다 */
const LABELS: Record<string, Record<string, string>> = {
  CONTRACT_BASIC: { ...c.basicEdit.fields, idPlain: c.basicEdit.fields.id, signType: c.basicEdit.fields.sign },
  CONTRACT_MEMBER: { ...c.memberEdit.fields, signType: c.memberEdit.fields.signType },
  CONTRACT_WORKFLOW_HISTORY_EMAIL: { comment: '코멘트', user: c.historyEdit.fields.user, at: c.historyEdit.fields.at, deleted: c.historyEdit.fields.deleted, action: c.historyEdit.fields.type, docId: c.historyEdit.fields.docId },
  CONTRACT_DOCUMENT: c.documents.edit.fields,
  USER_INFO: { ...u.labels, subsidiaryId: '계열사 ID', pk: 'PK', migrated: texts.user.list.fields.migrated },
}

/** 항목 이름이 가리키는 값 종류별 표시 (참/거짓을 '활성화/비활성화'로 보여 주는 항목 등) */
const BOOL_TEXT: Record<string, Record<string, [string, string]>> = {
  // [true 일 때, false 일 때]
  CONTRACT_BASIC: { deleted: ['비활성화', '활성화'], autoRenew: ['활성화', '비활성화'], migration: ['Y', 'N'] },
  CONTRACT_MEMBER: { deleted: ['비활성화', '활성화'] },
  CONTRACT_WORKFLOW_HISTORY_EMAIL: { deleted: ['비활성화', '활성화'] },
  USER_INFO: { active: ['활성화', '비활성화'], migrated: ['Y', 'N'] },
}

const KIND: Record<string, string> = { internal: '내부', external: '외부', ELECTRONIC: '전자계약', DOCUMENT: '문서계약', NORMAL: '일반(비보안)', SECURE: '보안' }

const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/

/** 서버가 남긴 값을 화면에 보일 글자로 바꾼다 */
function formatValue(code: string, key: string, v: unknown, langName: (code: string) => string): string {
  if (v === null || v === undefined || v === '') return HISTORY_EMPTY
  if (typeof v === 'boolean') {
    const [yes, no] = BOOL_TEXT[code]?.[key] ?? ['Y', 'N']
    return v ? yes : no
  }
  if (typeof v === 'number') return key === 'amount' ? v.toLocaleString('ko-KR') : String(v)
  if (typeof v === 'string') {
    if (ISO_TIME.test(v)) return formatDateTimeSec(new Date(v))
    if (key === 'lang') return langName(v)
    return KIND[v] ?? v
  }
  if (Array.isArray(v)) return v.length === 0 ? HISTORY_EMPTY : v.map((x) => formatValue(code, key, x, langName)).join(', ')
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>
    // 상태처럼 {code, label} 로 오는 값은 이름만 보여 준다
    if (typeof o.label === 'string') return o.label
    return JSON.stringify(v)
  }
  return String(v)
}

function kindOf(before: string, after: string): HistoryDiffKind {
  if (before === HISTORY_EMPTY) return '추가'
  if (after === HISTORY_EMPTY) return '삭제'
  return '변경'
}

const DOC_CATEGORIES = new Set(['CONTRACT', 'COUNSEL', 'LAWSUIT'])

/** 서버 응답을 화면이 쓰는 처리 내역으로 바꾼다 */
export function toHistoryRecord(a: HistoryApi, langName: (code: string) => string = (v) => v): HistoryRecord {
  const code = a.category2?.code ?? ''
  const label = (k: string) => LABELS[code]?.[k] ?? k
  const keys = [...new Set([...Object.keys(a.before ?? {}), ...Object.keys(a.after ?? {})])]
  const diffs: HistoryDiff[] = keys.map((k) => {
    const before = formatValue(code, k, a.before?.[k], langName)
    const after = formatValue(code, k, a.after?.[k], langName)
    return { label: label(k), before, after, kind: kindOf(before, after) }
  })
  const first = diffs[0]
  const more = diffs.length > 1 ? ` 외 ${diffs.length - 1}개` : ''
  const name = a.targetName ?? a.targetId ?? ''
  const id = a.targetId && a.targetName && a.targetId !== a.targetName ? ` (${a.targetId})` : ''
  return {
    id: a.id,
    docId: DOC_CATEGORIES.has(a.category1.code) ? (a.targetId ?? '') : '',
    at: formatDateTime(new Date(a.occurredAt)),
    user: a.actor,
    customerId: a.schemaName ?? '',
    customerName: a.companyName ?? '',
    ticket: a.ticket || '-',
    zendeskId: a.zendeskTicketId ?? '',
    func: a.category1.label,
    type: a.type.label,
    target: [a.category2?.label, `${name}${id}`].filter(Boolean).join(' · '),
    before: first ? `${first.label} ${first.before}${more}` : HISTORY_EMPTY,
    after: first ? `${first.label} ${first.after}${more}` : HISTORY_EMPTY,
    reason: a.reason ?? '',
    diffs,
    keep: Object.entries(a.readonly ?? {}).map(([k, v]) => ({ label: k, value: v === '' ? HISTORY_EMPTY : v })),
  }
}

/** 처리 내역 히스토리 화면을 해당 문서의 검색 조건으로 여는 주소 */
export function historyHref(func: HistoryFunc, docId: string): string {
  return `/history?func=${encodeURIComponent(func)}&docId=${encodeURIComponent(docId)}&mode=and`
}
