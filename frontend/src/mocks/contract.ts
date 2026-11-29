// TODO: 백엔드 연동 시 제거

/** 계약 기본 정보 (날짜는 datetime-local 형식 YYYY-MM-DDTHH:mm) */
export type ContractDetail = {
  id: string
  idPlain: string
  name: string
  summary: string
  startDate: string
  endDate: string
  amount: number
  lang: 'ko' | 'en' | 'ja' | 'zh'
  /** 상태 이름. 목업은 5개 문구, 실제 데이터는 BizContractStatus 의 이름 */
  status: string
  /** 실제 상태 코드 (BizContractStatus). 목업에는 없다 */
  statusCode?: string
  statusGroup?: string | null
  deleted: boolean
  createdAt: string
  updatedAt: string
  deletedAt: string
  migration: boolean
  kind: string
  signType: string
  grade: string
  autoRenew: boolean
  /** 계열사 (main_bsubsidiary). 없으면 null / 빈 문자열 */
  subsidiaryId?: number | null
  subsidiaryName?: string
}

export type MemberKind = 'internal' | 'external'

export type ContractMember = {
  id: string
  kind: MemberKind
  roles: string[]
  name: string
  email: string
  company: string
  dept: string
  phone: string
  /** 내부 유저의 계약 내 권한. 외부 유저는 비어 있다 */
  perm: string[]
  signMethod: string
  signType: string
  signStatus: string
  lang: 'ko' | 'en' | 'ja' | 'zh'
  sysRoles: string[]
  deleted: boolean
  joinedAt: string
  updatedAt: string
  deletedAt: string
  /** 계열사 (main_userprofile). 계약에서는 수정할 수 없다 */
  subsidiaryId?: number | null
  subsidiaryName?: string
  subsidiaryCode?: string
}

export type WorkflowAttr = {
  key: string
  label: string
  /** single: 하나 선택, multi: 복수 선택(0개 허용) */
  type: 'single' | 'multi'
  options: string[]
  value: string[]
}

export type Workflow = { name: string; rev: string; attrs: WorkflowAttr[] }

/** 계약 프로세스 단계와 담당자 */
export type GuideStage = { name: string; substages?: string[]; people: { name: string; dept: string }[] }

/** 워크플로우에 설정된 내부 유저 (역할별 담당자) */
export type WorkflowUser = {
  /** 워크플로우에서 맡은 역할 */
  role: string
  name: string
  email: string
  dept: string
  /** 이 유저가 처리하는 프로세스 단계 */
  stage: string
  /** 있으면 이 워크플로우 항목이 '불필요'일 때 사용하지 않는 유저로 보여 준다 */
  opt?: string
}

/**
 * 히스토리 한 건의 표시 유형 (contract_history.extra_info 의 html_type).
 * action_type에 따라 자동으로 정해지며, 타임라인 항목을 어떤 모양으로 그릴지 정한다.
 */
export type HtmlType = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9

/** 서명 구분 (sign_cls) */
export type SignCls = 0 | 1 | 2 | 3 | 4

/** 서명 방법 */
export type SignMethodCode = 0 | 1 | 2 | 3 | 4 | 22

/** 히스토리에 함께 저장되는 부가 정보 (extra_info) */
export type HistoryExtra = {
  htmlType: HtmlType
  /** true면 특정 문서 버전(docId)과 연결된 이력이다 */
  compareDoc: boolean
  /** 연결된 문서 버전 ID */
  docId?: string
  /** 다국어 메시지 틀에 끼워 넣는 값 */
  textVariable?: Record<string, string>
  signCls?: SignCls
  signMethod?: SignMethodCode
  /** html_type 2: 코멘트 작성자 */
  commenter?: string
  /** html_type 4: 스마트 이메일 */
  email?: { subject: string; body: string; attachments: string[] }
  /** html_type 5: 승인 결과 */
  result?: '승인' | '반려'
  /** html_type 7: 참여자 변경 목록 */
  participants?: { name: string; role: string; change: '추가' | '삭제' | '권한 변경' }[]
  /** html_type 8: 첨부파일 변경 목록 */
  scan?: { id: number; name: string }
  attachments?: { id: number; name: string; change: '추가' | '삭제' | '외부 발송' | '발송 취소' }[]
  /** html_type 9: 담당자 전환 정보 */
  transfer?: { kind: string; from: string; to: string }
}

export type HistoryRow = {
  id: string
  action: string
  /** YYYY-MM-DD HH:mm */
  at: string
  deleted: boolean
  comment: string
  from: string
  to: string
  /** 프로세스 단계가 실제로 바뀐 이력인지. 서버가 구분해서 내려준다 */
  stageMove: boolean
  user: string
  extra: HistoryExtra
}

/** 이메일 발송 내역 한 건 (계약 · 자문 · 소송 공통) */
export type CaseEmail = {
  id: string
  createdAt: string
  updatedAt: string
  sender: string
  senderMail: string
  receiver: string
  receiverMail: string
  subject: string
  link: string
  body: string
}

export type ContractEmail = CaseEmail & { contractId: string }
