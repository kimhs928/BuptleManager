import { useEffect, useState } from 'react'
import { historyApi } from '../lib/historyApi'
import type { HistoryQuery } from '../lib/historyApi'
import { toHistoryRecord } from '../pages/history/historyModel'
import type { HistoryRecord } from '../pages/history/historyModel'

type State = { key: string; records: HistoryRecord[]; error: boolean }

/** 처리 내역(운영관리 작업 이력)을 서버에서 가져온다. enabled 가 false 면 요청하지 않는다 */
export function useHistory(query: HistoryQuery, enabled = true) {
  const [state, setState] = useState<State>({ key: '', records: [], error: false })
  const key = JSON.stringify(query)

  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    historyApi
      .list(JSON.parse(key) as HistoryQuery, controller.signal)
      .then((r) => setState({ key, records: r.items.map(toHistoryRecord), error: false }))
      .catch((e: unknown) => {
        if (e instanceof DOMException && e.name === 'AbortError') return
        setState({ key, records: [], error: true })
      })
    return () => controller.abort()
  }, [key, enabled])

  if (!enabled) return { records: [] as HistoryRecord[], loading: false, error: false }
  const ready = state.key === key
  return { records: ready ? state.records : [], loading: !ready, error: ready && state.error }
}
