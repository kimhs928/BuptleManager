import { useEffect, useState } from 'react'
import { configApi } from '../lib/configApi'
import type { AllConfigsApi, ConfigsApi } from '../lib/configApi'
import { formatDateTime } from '../lib/date'
import type { SelectedCompany } from '../lib/selectedCompany'
import type { ManagedRow } from '../pages/configManage/types'

type Data = { rows: ManagedRow[]; syncedAt: string }

const EMPTY: Data = { rows: [], syncedAt: '-' }

const base = (i: ConfigsApi['publicItems'][number]) => ({ name: i.name, value: i.value ?? '', description: i.description ?? '', appliedAt: i.appliedAt, appliedBy: i.appliedBy || 'SYSTEM' })

function toData(r: AllConfigsApi | ConfigsApi, company: SelectedCompany | null): Data {
  const publicRows: ManagedRow[] = r.publicItems.map((i) => ({ ...base(i), id: `p${i.id}`, scope: 'PUBLIC', customerId: '', customerName: '' }))
  const rows: ManagedRow[] = r.items.map((i) => {
    const schema = 'schemaName' in i ? i.schemaName : (company?.schema ?? '')
    const name = 'companyName' in i ? i.companyName : (company?.name ?? '')
    return { ...base(i), id: `${schema}-${i.id}`, scope: i.scope, customerId: schema, customerName: name }
  })
  return { rows: [...publicRows, ...rows], syncedAt: r.syncedAt ? formatDateTime(new Date(r.syncedAt)) : '-' }
}

type State = { key: string; data: Data; error: boolean }

/** 컨피그 관리 화면의 목록. company 가 null 이면 전체 고객사, 아니면 그 고객사 */
export function useManagedConfigs(company: SelectedCompany | null) {
  const [state, setState] = useState<State>({ key: '', data: EMPTY, error: false })
  const schema = company?.schema ?? ''
  const name = company?.name ?? ''
  const platform = company?.platform ?? 'BUPTLE_BIZ'
  const key = `${platform}|${schema}`
  // Nova 고객사의 컨피그는 아직 가져오지 않는다
  const enabled = platform === 'BUPTLE_BIZ'

  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    const target: SelectedCompany | null = schema ? { platform: 'BUPTLE_BIZ', schema, name } : null
    const request: Promise<AllConfigsApi | ConfigsApi> = schema ? configApi.list(schema, controller.signal) : configApi.all(controller.signal)
    request
      .then((r) => setState({ key, data: toData(r, target), error: false }))
      .catch((e: unknown) => {
        if (e instanceof DOMException && e.name === 'AbortError') return
        setState({ key, data: EMPTY, error: true })
      })
    return () => controller.abort()
  }, [enabled, key, schema, name])

  const ready = !enabled || state.key === key
  return { ...(enabled && ready ? state.data : EMPTY), loading: !ready, error: enabled && ready && state.error }
}
