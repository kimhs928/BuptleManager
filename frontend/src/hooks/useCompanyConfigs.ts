import { useEffect, useState } from 'react'
import { configApi } from '../lib/configApi'
import type { ConfigRow, ConfigsApi, PublicConfigRow } from '../lib/configApi'
import { formatDateTime } from '../lib/date'
import type { ServicePlatform } from '../lib/platform'

export type CompanyConfigs = { items: ConfigRow[]; publicItems: PublicConfigRow[]; syncedAt: string }

const EMPTY: CompanyConfigs = { items: [], publicItems: [], syncedAt: '-' }

function toRow(i: ConfigsApi['publicItems'][number]) {
  return { id: String(i.id), name: i.name, value: i.value ?? '', description: i.description ?? '', appliedAt: i.appliedAt, appliedBy: i.appliedBy || 'SYSTEM' }
}

type State = { key: string; data: CompanyConfigs; error: boolean }

/** 고객사의 컨피그. Biz 고객사만 서버에서 가져오고, 그 외에는 빈 목록이다 */
export function useCompanyConfigs(platform: ServicePlatform, schema: string) {
  const [state, setState] = useState<State>({ key: '', data: EMPTY, error: false })
  const enabled = platform === 'BUPTLE_BIZ'
  const key = `${platform}|${schema}`

  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    configApi
      .list(schema, controller.signal)
      .then((r) =>
        setState({
          key,
          data: {
            items: r.items.map((i) => ({ ...toRow(i), scope: i.scope })),
            publicItems: r.publicItems.map(toRow),
            syncedAt: r.syncedAt ? formatDateTime(new Date(r.syncedAt)) : '-',
          },
          error: false,
        }),
      )
      .catch((e: unknown) => {
        if (e instanceof DOMException && e.name === 'AbortError') return
        setState({ key, data: EMPTY, error: true })
      })
    return () => controller.abort()
  }, [enabled, schema, key])

  const ready = !enabled || state.key === key
  return { ...(enabled && ready ? state.data : EMPTY), loading: !ready, error: enabled && ready && state.error }
}
