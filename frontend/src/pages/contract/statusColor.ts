/** 상태 분류 코드(enum BIZ_CONTRACT_STATUS 의 그룹)별 점 색. 이름이 아니라 색만 여기서 정한다 */
const groupColor: Record<string, string> = {
  CONT_GRP_STS_DRAFT: 'bg-ink-5',
  CONT_GRP_STS_WAIT_COMPLETE: 'bg-[#3da5d9]',
  CONT_GRP_STS_SIGN: 'bg-[#3da5d9]',
  CONT_GRP_STS_DOC_CONTRACT_POST_PROC: 'bg-[#3da5d9]',
  CONT_GRP_STS_DONE: 'bg-danger',
  CONT_GRP_STS_STOP: 'bg-[#e8590c]',
}

/** 계약 완료 상태 코드. 종료 분류 안에서 이 상태만 성공 색을 쓴다 */
const COMPLETE_CODE = '120'

/** 계약 상태의 점 색. 분류를 모르면 진행 중 색 */
export function statusColor(code?: string, groupCode?: string | null): string {
  if (code === COMPLETE_CODE) return 'bg-success'
  return groupColor[groupCode ?? ''] ?? 'bg-[#fec601]'
}
