import { useEffect, useState } from 'react'
import { historyApi } from '../lib/historyApi'
import type { HistoryApi } from '../lib/historyApi'
import { useEnumLabels } from './useEnumLabels'
import type { HistoryQuery } from '../lib/historyApi'
import { toHistoryRecord } from '../pages/history/historyModel'
import type { HistoryRecord } from '../pages/history/historyModel'

type State = { key: string; items: HistoryApi[]; error: boolean }

/** 처리 내역(운영관리 작업 이력)을 서버에서 가져온다. enabled 가 false 면 요청하지 않는다 */
export function useHistory(query: HistoryQuery, enabled = true) {
  const [state, setState] = useState<State>({ key: '', items: [], error: false })
  const key = JSON.stringify(query)
  const language = useEnumLabels('BIZ_LANGUAGE_CODE')

  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    historyApi
      .list(JSON.parse(key) as HistoryQuery, controller.signal)
      .then((r) => setState({ key, items: r.items, error: false }))
      .catch((e: unknown) => {
        if (e instanceof DOMException && e.name === 'AbortError') return
        setState({ key, items: [], error: true })
      })
    return () => controller.abort()
  }, [key, enabled])

  if (!enabled) return { records: [] as HistoryRecord[], loading: false, error: false }
  const ready = state.key === key
  return { records: ready ? state.items.map((a) => toHistoryRecord(a, language.label)) : [], loading: !ready, error: ready && state.error }
}
