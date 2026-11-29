/** 고객사 계열사 API (/api/biz/companies/{schema}/subsidiaries). 서버 응답과 같은 모양 */
import { sendJson } from './apiWrite'
import type { Audit } from './apiWrite'

export type Subsidiary = {
  id: number
  name: string
  corporationName: string
  subsidiaryCode: string
  ceoName: string
  bizRegnum: string
  address: string
  /** ISO 8601 (UTC) */
  createdAt: string | null
  updatedAt: string | null
}

export type SubsidiaryFields = Pick<Subsidiary, 'name' | 'corporationName' | 'subsidiaryCode' | 'ceoName' | 'bizRegnum' | 'address'>

const base = (schema: string) => `/api/biz/companies/${encodeURIComponent(schema)}/subsidiaries`

export const subsidiaryApi = {
  list: async (schema: string, signal?: AbortSignal): Promise<{ items: Subsidiary[] }> => {
    const res = await fetch(base(schema), { signal })
    if (!res.ok) throw new Error(String(res.status))
    return res.json() as Promise<{ items: Subsidiary[] }>
  },
  update: (schema: string, id: number, body: Partial<SubsidiaryFields> & { applyToUsers?: boolean; audit: Audit }) =>
    sendJson<{ item: Subsidiary; changeCount: number; historyIds: number[] }>('PATCH', `${base(schema)}/${id}`, body),
}
