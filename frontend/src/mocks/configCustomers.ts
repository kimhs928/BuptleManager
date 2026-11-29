// TODO: 백엔드 연동 시 제거 (컨피그 관리 화면의 임시 고객사·컨피그)
import type { ConfigRow, PublicConfigRow } from '../lib/configApi'

export type HistoryCustomer = { id: string; name: string; code: string }

export const HISTORY_CUSTOMERS: HistoryCustomer[] = [
  { id: 'acetech', name: '에이스테크놀로지(주)', code: 'acetech' },
  { id: 'hanbit', name: '한빛솔루션(주)', code: 'hanbit' },
  { id: 'nuri', name: '누리건설(주)', code: 'nuri' },
  { id: 'mirae', name: '미래로지스틱스(주)', code: 'mirae' },
  { id: 'daon', name: '다온헬스케어(주)', code: 'daon' },
  { id: 'cheongun', name: '청운테크(주)', code: 'cheongun' },
]

/** 현재 선택된 고객사 (고객사 선택 후 화면) */
export const HISTORY_CURRENT_CUSTOMER = HISTORY_CUSTOMERS[0]

/** 값이 매우 긴 컨피그 예시 (200명 분의 수신 제외 대상) */
const NOTIFY_DISABLED_LIST_VALUE = JSON.stringify({ excludedUserIds: Array.from({ length: 200 }, (_, i) => `U-${String(1001 + i).padStart(5, '0')}`) }, null, 2)

export const MOCK_CONFIGS: ConfigRow[] = [
  { id: 'c1', scope: 'MODULES', name: 'FILE_ATTACH_REQUIRED_IN_NEW_CONTRACT', description: '신규 계약 생성 시 파일 첨부를 필수로 지정', value: '', appliedAt: '2024-03-15', appliedBy: '이준호' },
  { id: 'c2', scope: 'MODULES', name: 'COMPONENT', description: '컴포넌트 기능 모듈 사용', value: '', appliedAt: '2024-03-15', appliedBy: '이준호' },
  { id: 'c3', scope: 'MODULES', name: 'COUNSEL_MANAGE', description: '자문 관리 모듈 사용', value: '', appliedAt: '2024-05-02', appliedBy: '박민지' },
  { id: 'c4', scope: 'COMPONENT', name: 'ENABLE_PDF_UPLOAD', description: '계약서 PDF 파일 업로드 기능 사용', value: '', appliedAt: '2024-03-15', appliedBy: '이준호' },
  { id: 'c5', scope: 'COMPONENT', name: 'CMPNT055_CONTRACT_LIST_BY_DEPT', description: '부서별 계약 목록 조회 기능', value: '', appliedAt: '2024-06-11', appliedBy: '박민지' },
  { id: 'c6', scope: 'MODULES', name: 'ENABLE_PDF_UPLOAD', description: 'PDF 업로드 모듈 사용', value: '', appliedAt: '2024-03-15', appliedBy: '이준호' },
  { id: 'c7', scope: 'COMPONENT', name: 'CMPNT416_MENTION_SERVICE', description: '코멘트 내 사용자 멘션(@) 기능', value: '', appliedAt: '2024-03-20', appliedBy: '이준호' },
  { id: 'c8', scope: 'STANDALONE', name: 'NOTIFY_DISABLED_LIST', description: '알림 수신 제외 대상 목록', value: NOTIFY_DISABLED_LIST_VALUE, appliedAt: '2024-03-15', appliedBy: '이준호' },
  // 디자인 시안에 컨피그명이 비어 있던 행. 이름은 임시 값이며 API 연동 시 실제 값으로 대체
  { id: 'c9', scope: 'STANDALONE', name: 'SESSION_TIMEOUT_MINUTES', description: '세션 만료 시간(분)', value: '60', appliedAt: '2024-03-15', appliedBy: '이준호' },
  { id: 'c10', scope: 'STANDALONE', name: 'BLOCK_DUPLICATE_LOGIN', description: '동일 계정 동시 로그인 차단', value: 'true', appliedAt: '2024-09-02', appliedBy: '김효선' },
  { id: 'c11', scope: 'STANDALONE', name: 'MAIL_SENDER_NAME', description: '발송 메일 표시 이름', value: '에이스테크 법무팀', appliedAt: '2024-04-08', appliedBy: '박민지' },
  { id: 'c12', scope: 'COMPONENT', name: 'WORKFLOW_LOCK_PREVIOUS_VERSION', description: '워크플로우 개정 시 이전 버전 자동 잠금', value: '', appliedAt: '2024-07-19', appliedBy: '박민지' },
]

/** 값이 없는 PUBLIC 컨피그 */
export const MOCK_PUBLIC_CONFIGS: PublicConfigRow[] = [
  { id: 'p1', name: 'PUBLIC_SERVICE_NOTICE', description: '서비스 공지 배너 노출', appliedAt: '2024-03-15', appliedBy: '이준호' },
  { id: 'p2', name: 'PUBLIC_TERMS_V3', description: '이용약관 v3 동의 절차 적용', appliedAt: '2024-08-01', appliedBy: '김효선' },
  { id: 'p3', name: 'PUBLIC_MAINTENANCE_MODE', description: '정기 점검 시간 접속 제한 안내', appliedAt: '2024-09-10', appliedBy: '박민지' },
]

export const MOCK_CONFIG_SYNCED_AT = '오늘 08:30'
