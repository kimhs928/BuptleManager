import { useEffect, useState } from 'react'
import { contractApi } from '../lib/contractApi'
import type { ContractFilesApi } from '../lib/contractApi'

type State = { key: string; files: ContractFilesApi; error: boolean }

const empty: ContractFilesApi = { attachments: [], scans: [] }

/** 계약의 첨부파일과 스캔본 등록 파일 */
export function useDocumentFiles(schema: string, contractId: string) {
  const [state, setState] = useState<State>({ key: '', files: empty, error: false })
  const key = `${schema}|${contractId}`

  useEffect(() => {
    const controller = new AbortController()
    contractApi
      .documentFiles(schema, contractId, controller.signal)
      .then((files) => setState({ key, files, error: false }))
      .catch((e: unknown) => {
        if (e instanceof DOMException && e.name === 'AbortError') return
        setState({ key, files: empty, error: true })
      })
    return () => controller.abort()
  }, [key, schema, contractId])

  const ready = state.key === key
  return { files: ready ? state.files : empty, loading: !ready, error: ready && state.error }
}
