import { useEffect, useState } from 'react'
import { historyApi } from '../lib/historyApi'
import type { ServicePlatform } from '../lib/platform'
import type { CompanySummary } from './useCompanySearch'

export type RecentCompany = { schema: string; platform: ServicePlatform; name: string }

/** 최근 작업으로 보는 기간(일) */
const DAYS = 30
/** 보여 줄 고객사 수 */
const LIMIT = 10

type State = { items: RecentCompany[]; loading: boolean; error: boolean }

/**
 * 최근 한 달 안에 작업한 고객사. 처리 내역에서 최신 작업 순으로 고객사마다 한 번씩만 담는다.
 * 고객사 여러 곳에 한꺼번에 남는 '연동' 이력은 작업으로 보지 않고, 비활성 고객사는 뺀다.
 */
export function useRecentCompanies() {
  const [state, setState] = useState<State>({ items: [], loading: true, error: false })

  useEffect(() => {
    const controller = new AbortController()
    const since = Date.now() - DAYS * 24 * 60 * 60 * 1000
    const activeCompanies = fetch('/api/companies?limit=200', { signal: controller.signal }).then((res) => {
      if (!res.ok) throw new Error(String(res.status))
      return res.json() as Promise<CompanySummary[]>
    })
    Promise.all([historyApi.list({ limit: 1000 }, controller.signal), activeCompanies])
      .then(([history, companies]) => {
        const active = new Map(companies.map((c) => [`${c.platform}|${c.schemaName}`, c.name]))
        const found = new Map<string, RecentCompany>()
        for (const h of history.items) {
          if (found.size >= LIMIT) break
          if (!h.schemaName || !h.platform || h.category1.code === 'SYNC' || new Date(h.occurredAt).getTime() < since) continue
          const key = `${h.platform}|${h.schemaName}`
          if (active.has(key) && !found.has(key)) found.set(key, { schema: h.schemaName, platform: h.platform, name: active.get(key) || h.schemaName })
        }
        setState({ items: [...found.values()], loading: false, error: false })
      })
      .catch((e: unknown) => {
        if (e instanceof DOMException && e.name === 'AbortError') return
        setState({ items: [], loading: false, error: true })
      })
    return () => controller.abort()
  }, [])

  return state
}
