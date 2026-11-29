import { useEnumSet } from './useEnumSet'

/** 계약 단계 이름(상태) → 단계 순서. 상태가 속한 분류의 순서를 enum 표(BIZ_CONTRACT_STATUS)에서 읽는다 */
export function useStageOrder(): Record<string, number> {
  const { data } = useEnumSet('BIZ_CONTRACT_STATUS')
  const groups = new Map((data?.groups ?? []).map((g) => [g.code, g.sortOrder]))
  return Object.fromEntries((data?.values ?? []).map((v) => [v.label, groups.get(v.groupCode ?? '') ?? 0]))
}
