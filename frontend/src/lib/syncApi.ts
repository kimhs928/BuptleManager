/** Biz 고객사·컨피그 연동 API (/api/biz/companies/sync). 서버 응답과 같은 모양 */
import { sendJson } from './apiWrite'

export type SyncStatus = 'SUCCEEDED' | 'FAILED'

export type SyncRunApi = {
  id: number
  trigger: 'MANUAL' | 'AUTO'
  /** 자동 실행은 null */
  operator: string | null
  status: SyncStatus
  /** ISO 8601 (UTC) */
  startedAt: string
  scanned: number
  created: number
  updated: number
  unchanged: number
  /** 컨피그가 바뀐 곳 수 */
  configChanged: number
  failureMessage: string | null
}

export const syncApi = {
  run: () => sendJson<SyncRunApi>('POST', '/api/biz/companies/sync', {}),
  runs: async (signal?: AbortSignal): Promise<{ items: SyncRunApi[] }> => {
    const res = await fetch('/api/biz/companies/sync/runs', { signal })
    if (!res.ok) throw new Error(String(res.status))
    return res.json() as Promise<{ items: SyncRunApi[] }>
  },
}
