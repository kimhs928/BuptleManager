/** Biz 고객사 컨피그 API (/api/biz/companies/{schema}/configs). 고객사 연동 때 가져온 값 */
export type ConfigScope = 'COMPONENT' | 'MODULES' | 'STANDALONE'

export type ConfigRow = {
  /** 목록 key (같은 이름이 타입별로 중복될 수 있음) */
  id: string
  scope: ConfigScope
  name: string
  description: string
  /** 값이 있는 컨피그(STANDALONE)만 사용 */
  value: string
  appliedAt: string
  appliedBy: string
}

export type PublicConfigRow = Omit<ConfigRow, 'scope' | 'value'> & { value?: string }

type ItemApi = { id: number; name: string; value: string | null; description: string | null; appliedAt: string; appliedBy: string | null }

export type ConfigsApi = { syncedAt: string | null; items: (ItemApi & { scope: ConfigScope })[]; publicItems: ItemApi[] }

export type AllConfigsApi = {
  syncedAt: string | null
  items: (ItemApi & { scope: ConfigScope; schemaName: string; companyName: string })[]
  publicItems: ItemApi[]
}

export const configApi = {
  all: async (signal?: AbortSignal): Promise<AllConfigsApi> => {
    const res = await fetch('/api/biz/configs', { signal })
    if (!res.ok) throw new Error(String(res.status))
    return res.json() as Promise<AllConfigsApi>
  },
  list: async (schema: string, signal?: AbortSignal): Promise<ConfigsApi> => {
    const res = await fetch(`/api/biz/companies/${encodeURIComponent(schema)}/configs`, { signal })
    if (!res.ok) throw new Error(String(res.status))
    return res.json() as Promise<ConfigsApi>
  },
}
