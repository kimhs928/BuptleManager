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
