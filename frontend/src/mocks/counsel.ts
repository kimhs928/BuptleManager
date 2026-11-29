// TODO: 백엔드 연동 시 제거

/** 자문 상태 코드 (counsel_bcounsel.status). 값과 이름은 enum 표 BIZ_COUNSEL_STATUS 에서 읽는다 */
export type CounselStatus = string

/** 검색 결과 한 줄 */
export type CounselSummary = {
  id: string
  name: string
  status: CounselStatus
  requester: string
  lawyer: string
  members: number
  createdAt: string
  deleted: boolean
  /** 검색어가 없을 때 "최근 조회한 자문"에 노출 */
  recent: boolean
}

/** 자문 종류 (counsel_type) */
export type CounselType = string

/** 자문 공개 범위 (show_range_type) */
export type ShowRangeType = string

export type CounselDetail = {
  id: string
  /** 하이픈 없는 ID */
  idPlain: string
  name: string
  status: CounselStatus
  /** YYYY-MM-DD HH:mm */
  createdAt: string
  updatedAt: string
  deleted: boolean
  /** 삭제되지 않았으면 빈 문자열 */
  deletedAt: string
  /** 관리 자문 여부 (ismanaged) */
  managed: boolean
  counselType: CounselType
  showRangeType: ShowRangeType
  /** 관련 프로젝트 이름. 여러 개 가능, 없으면 빈 배열 */
  projects: string[]
  /** 마이그레이션 데이터 여부 (migrated) */
  migrated: boolean
  /** 상위 카테고리 */
  categoryParent: string
  /** 카테고리 */
  category: string
}

/** 자문 승인 타입 (BApproval.approval_type: DEPT / REVIEW / FINAL) */
export type CounselApprovalType = string

/** 자문 승인 내역 */
export type CounselApprovalStatus = string

export type CounselMember = {
  id: string
  /** 사내 유저만 가진다 */
  userId?: string
  name: string
  email: string
  company: string
  phone: string
  roles: string[]
  dept: string
  /** 시스템 내 역할. 외부 유저는 빈 배열 (유저 관리에서 변경) */
  sysRoles: string[]
  /** 승인 타입. 승인 절차에 없는 유저는 빈 문자열 */
  approvalType: CounselApprovalType | ''
  /** 승인 내역. 승인 절차에 없는 유저는 빈 문자열 */
  approvalStatus: CounselApprovalStatus | ''
  deleted: boolean
  /** YYYY-MM-DD HH:mm. 삭제되지 않았으면 deletedAt 은 빈 문자열 */
  createdAt: string
  updatedAt: string
  deletedAt: string
}



export type DirectoryUser = { userId: string; name: string; email: string; company: string; phone: string; dept: string }

/** 참여 유저 추가 시 이름 · 이메일 · user_id 일치 여부를 확인하는 사내 유저 목록 */
export const MOCK_DIRECTORY_USERS: DirectoryUser[] = [
  { userId: 'A00112', name: '박지훈', email: 'jihoon.park@acetech.co.kr', company: '에이스테크놀로지(주)', phone: '010-2345-6789', dept: '구매팀' },
  { userId: 'A00145', name: '이민수', email: 'minsu.lee@acetech.co.kr', company: '에이스테크놀로지(주)', phone: '010-3456-7890', dept: '법무팀' },
  { userId: 'A00203', name: '김효선', email: 'kimhs928@acetech.co.kr', company: '에이스테크놀로지(주)', phone: '010-9284-1130', dept: '법무팀' },
  { userId: 'A00256', name: '최서연', email: 'seoyeon.choi@acetech.co.kr', company: '에이스테크놀로지(주)', phone: '010-4471-2058', dept: '인사팀' },
  { userId: 'A00271', name: '정우진', email: 'woojin.jung@acetech.co.kr', company: '에이스테크놀로지(주)', phone: '010-6612-7740', dept: '재무팀' },
  { userId: 'A00318', name: '오세라', email: 'sera.oh@acetech.co.kr', company: '에이스테크놀로지(주)', phone: '010-3390-5521', dept: '법무팀' },
  { userId: 'A00187', name: '한도윤', email: 'doyoon.han@acetech.co.kr', company: '에이스테크놀로지(주)', phone: '010-1122-3344', dept: '경영지원실' },
  { userId: 'A00342', name: '윤태호', email: 'taeho.yoon@acetech.co.kr', company: '에이스테크놀로지(주)', phone: '010-8813-4467', dept: '노무팀' },
  { userId: 'A00365', name: '강민지', email: 'minji.kang@acetech.co.kr', company: '에이스테크놀로지(주)', phone: '010-2058-9936', dept: '경영지원실' },
]

export type CounselWorkflowAttr = {
  key: string
  label: string
  /** single: 하나 선택, multi: 복수 선택(0개 허용) */
  type: 'single' | 'multi'
  options: string[]
  value: string[]
}

export type CounselWorkflow = { attrs: CounselWorkflowAttr[] }

/** 자문 프로세스 단계. opt가 있으면 해당 워크플로우 항목이 '필요'일 때만 들어간다 */
export type CounselGuideStage = { name: string; opt?: string; people: { name: string; dept: string }[] }

export type CounselHistoryRow = {
  id: string
  action: string
  /** YYYY-MM-DD HH:mm */
  at: string
  deleted: boolean
  comment: string
  /** 본문(질문/답변 내용). 본문이 없는 이력은 비어 있다 */
  body?: string
  from: string
  to: string
  /** 프로세스 단계가 실제로 바뀐 이력인지. 서버가 구분해서 내려준다 */
  stageMove: boolean
  user: string
}

/** 히스토리 액션 유저로 선택할 수 있는 이름 */
export const MOCK_COUNSEL_HISTORY_USERS = ['김효선', '박부장', '이법무', '장변호사', '최법무', '오재무', '한보안']

export type CommentType = string


/** 질문 · 답변에 달린 댓글 */
export type CounselReply = {
  id: string
  author: string
  text: string
  /** YYYY-MM-DD HH:mm */
  at: string
  deleted: boolean
}

export type CounselComment = {
  id: string
  text: string
  type: CommentType
  author: string
  /** YYYY-MM-DD HH:mm */
  at: string
  updatedAt: string
  deleted: boolean
  /** 삭제되지 않았으면 빈 문자열 */
  deletedAt: string
  /** 이 코멘트가 연결된 진행 히스토리 ID. 프로세스 탭의 해당 히스토리에 노출된다 */
  historyId: string
  /** 이 코멘트에 달린 댓글. 없으면 빈 배열 */
  replies: CounselReply[]
}
