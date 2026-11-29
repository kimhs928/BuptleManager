import { useEffect, useState } from 'react'
import { contractApi } from '../lib/contractApi'
import type { DocumentVersionApi } from '../lib/contractApi'

type State = { key: string; docs: DocumentVersionApi[]; error: boolean }

/** 계약의 문서 행. 문서 탭과 진행 히스토리의 계약 문서 표시에서 쓴다 */
export function useDocumentVersions(schema: string, contractId: string) {
  const [state, setState] = useState<State>({ key: '', docs: [], error: false })
  const key = `${schema}|${contractId}`

  useEffect(() => {
    const controller = new AbortController()
    contractApi
      .documentVersions(schema, contractId, controller.signal)
      .then((r) => setState({ key, docs: r.items, error: false }))
      .catch((e: unknown) => {
        if (e instanceof DOMException && e.name === 'AbortError') return
        setState({ key, docs: [], error: true })
      })
    return () => controller.abort()
  }, [key, schema, contractId])

  const ready = state.key === key
  return { docs: ready ? state.docs : [], loading: !ready, error: ready && state.error }
}
