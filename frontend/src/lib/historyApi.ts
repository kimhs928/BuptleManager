/** 처리 내역 API (/api/history). 서버 응답과 같은 모양 */
import type { ServicePlatform } from './platform'

export type CodeLabel = { code: string; label: string }

export type HistoryApi = {
  id: number
  /** ISO 8601 (UTC) */
  occurredAt: string
  actor: string
  ticket: string | null
  zendeskTicketId: string | null
  reason: string | null
  category1: CodeLabel
  category2: CodeLabel | null
  type: CodeLabel
  platform: ServicePlatform | null
  schemaName: string | null
  companyName: string | null
  targetId: string | null
  targetName: string | null
  before: Record<string, unknown> | null
  after: Record<string, unknown> | null
  /** 팝업에 '수정불가'로 보인 값 (항목 이름 → 값) */
  readonly: Record<string, string> | null
}

export type HistoryQuery = {
  platform?: ServicePlatform
  schema?: string
  /** CONTRACT, COUNSEL, LAWSUIT, USER 등 (OperationCategory) */
  category?: string
  targetId?: string
  limit?: number
}

export const historyApi = {
  list: async (q: HistoryQuery, signal?: AbortSignal): Promise<{ items: HistoryApi[]; total: number }> => {
    const params = new URLSearchParams()
    for (const [k, v] of Object.entries(q)) if (v !== undefined && v !== '') params.set(k, String(v))
    const res = await fetch(`/api/history?${params}`, { signal })
    if (!res.ok) throw new Error(String(res.status))
    return res.json() as Promise<{ items: HistoryApi[]; total: number }>
  },
}
