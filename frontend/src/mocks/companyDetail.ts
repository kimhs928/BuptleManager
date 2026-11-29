// TODO: 백엔드 연동 시 제거
import type { ServicePlatform } from '../lib/platform'

export type CompanyDetail = {
  platform: ServicePlatform
  name: string
  schema: string
  domain: string
  active: boolean
  representative: string
  businessNo: string
  phone: string
  createdAt: string
  users: number
  userLimit: number
  address: string
}

export const MOCK_COMPANY_DETAIL: CompanyDetail = {
  platform: 'BUPTLE_BIZ',
  name: '에이스테크놀로지(주)',
  schema: 'acetech',
  domain: 'ace-tech.buptle.app',
  active: true,
  representative: '김민수',
  businessNo: '123-45-67890',
  phone: '02-1234-5678',
  createdAt: '2024-03-15',
  users: 128,
  userLimit: 200,
  address: '서울특별시 강남구 테헤란로 123, 에이스빌딩 12층',
}

/** 운영 현황 (현재 접속·적용 컨피그 수는 화면에서 계산) */
export const MOCK_OPS = { jobs: 9, tickets: 2 } as const

export const MOCK_RECENT_JOBS = [
  { id: 'job1', title: '계약 CT-2024-0315 참여 유저 수정', meta: '박민지 · TKT-2024-0523-002 · 2일 전' },
  { id: 'job2', title: '세션 강제 로그아웃 (1명)', meta: '김효선 · TKT-2024-0521-007 · 4일 전' },
  { id: 'job3', title: '유저 데이터 추출 (128명)', meta: '이준호 · TKT-2024-0518-011 · 1주 전' },
]

export type LiveUser = {
  id: string
  name: string
  email: string
  employeeNo: string
  ip: string
  session: string
  /** 세션 ID 전체. 강제 로그아웃할 때 서버로 보낸다 (화면에는 가려서 보여 준다) */
  sessionId?: string
  lastActive: string
  /** 최근 활동 중(초록 점) 여부 */
  recent: boolean
  loginAt: string
}
