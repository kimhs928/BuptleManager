// TODO: 백엔드 연동 시 제거 (컨피그 관리 화면의 임시 고객사)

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
