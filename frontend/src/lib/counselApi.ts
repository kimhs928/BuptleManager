import { sendJson } from './apiWrite'
import type { Audit } from './apiWrite'

/** Biz 자문 API (/api/biz/companies/{schema}/counsels). 서버 응답과 같은 모양 */
export type CounselSummaryApi = {
  id: string
  name: string
  status: string
  requester: string
  lawyer: string
  members: number
  createdAt: string
  deleted: boolean
  recent: boolean
}

export type CounselPage = { items: CounselSummaryApi[]; page: number; size: number; total: number }

export type CounselDetailApi = {
  id: string
  idPlain: string
  name: string
  status: string
  createdAt: string
  updatedAt: string
  deleted: boolean
  deletedAt: string | null
  managed: boolean
  counselType: string
  showRangeType: string
  projects: string[]
  migrated: boolean
  categoryParent: string
  category: string
}

export type CounselMemberApi = {
  id: string
  userId: string | null
  name: string
  email: string
  company: string
  phone: string
  roles: string[]
  dept: string
  sysRoles: string[]
  approvalType: string
  approvalStatus: string
  approvalStatusCode: string
  deleted: boolean
  createdAt: string
  updatedAt: string
  deletedAt: string | null
}

export type CounselProcessApi = {
  attrs: { key: string; label: string; type: 'single' | 'multi'; options: string[]; value: string[] }[]
  guide: { name: string; opt: string | null; people: { name: string; dept: string }[] }[]
}

export type CounselHistoryApi = {
  id: string
  action: string
  at: string
  deleted: boolean
  comment: string
  body: string
  from: string
  to: string
  stageMove: boolean
  user: string
  attachments: { id: number; name: string }[]
  replyId: string
}

export type CounselEmailApi = {
  id: string
  createdAt: string
  updatedAt: string
  sender: string
  senderMail: string
  receiver: string
  receiverMail: string
  subject: string
  link: string
  body: string
}

export type CounselReplyApi = { id: string; author: string; text: string; at: string; deleted: boolean }

export type CounselCommentApi = {
  id: string
  text: string
  type: string
  typeCode: string
  author: string
  at: string
  updatedAt: string
  deleted: boolean
  deletedAt: string | null
  historyId: string
  struck: boolean
  replies: CounselReplyApi[]
}

export type CounselAttachmentApi = { id: number; name: string; path: string; status: string; link: string; createdAt: string | null; creator: string; deleted: boolean }

export type CounselOpinionApi = {
  circulations: {
    id: number
    name: string
    status: string
    statusCode: string
    requestComment: string
    comment: string
    active: boolean
    requester: string
    createdAt: string | null
    updatedAt: string | null
    deleted: boolean
  }[]
  externalLawyers: {
    id: number
    name: string
    requestComment: string
    requester: string
    createdAt: string | null
    deleted: boolean
    comments: { id: number; author: string; comment: string; createdAt: string | null; deleted: boolean }[]
  }[]
}

export type CounselBasicExtraApi = {
  subsidiaryName: string
  language: string
  detailType: string
  dueAt: string | null
  closedAt: string | null
  relatedCases: { type: string; caseId: string; name: string }[]
  tags: string[]
  costs: { id: number; item: string; amount: number; paymentDate: string | null; creator: string; deleted: boolean }[]
}

export type CounselUpdateBody = {
  name?: string
  status?: string
  counselType?: string
  showRangeType?: string
  projects?: string[]
  createdAt?: string
  updatedAt?: string
  deleted?: boolean
  audit: Audit
}
export type CounselMemberUpdateBody = { dept?: string; phone?: string; deleted?: boolean; audit: Audit }
export type CounselHistoryUpdateBody = { user?: string; at?: string; deleted?: boolean; comment?: string; audit: Audit }

type Changed<T> = { item: T; changeCount: number; historyIds: number[] }

const base = (schema: string) => `/api/biz/companies/${encodeURIComponent(schema)}/counsels`

async function get<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal })
  if (!res.ok) {
    const problem = (await res.json().catch(() => null)) as { detail?: string } | null
    throw new Error(problem?.detail ?? String(res.status))
  }
  return res.json() as Promise<T>
}

const one = (schema: string, id: string) => `${base(schema)}/${encodeURIComponent(id)}`

export const counselApi = {
  comments: (schema: string, id: string, signal?: AbortSignal) => get<{ items: CounselCommentApi[] }>(`${one(schema, id)}/comments`, signal),
  update: (schema: string, id: string, body: CounselUpdateBody) => sendJson<Changed<CounselDetailApi>>('PATCH', one(schema, id), body),
  extra: (schema: string, id: string, signal?: AbortSignal) => get<CounselBasicExtraApi>(`${one(schema, id)}/extra`, signal),
  attachments: (schema: string, id: string, signal?: AbortSignal) => get<{ items: CounselAttachmentApi[] }>(`${one(schema, id)}/attachments`, signal),
  opinions: (schema: string, id: string, signal?: AbortSignal) => get<CounselOpinionApi>(`${one(schema, id)}/opinions`, signal),
  updateMember: (schema: string, id: string, memberId: string, body: CounselMemberUpdateBody) =>
    sendJson<Changed<CounselMemberApi>>('PATCH', `${one(schema, id)}/members/${encodeURIComponent(memberId)}`, body),
  replaceMember: (schema: string, id: string, body: { memberId: string; role: string; userId: string; audit: Audit }) =>
    sendJson<Changed<CounselMemberApi[]>>('POST', `${one(schema, id)}/members/replace`, body),
  updateHistory: (schema: string, id: string, historyId: string, body: CounselHistoryUpdateBody) =>
    sendJson<Changed<CounselHistoryApi>>('PATCH', `${one(schema, id)}/history/${encodeURIComponent(historyId)}`, body),
  updateComment: (schema: string, id: string, commentId: string, body: { deleted: boolean; audit: Audit }) =>
    sendJson<Changed<CounselCommentApi>>('PATCH', `${one(schema, id)}/comments/${encodeURIComponent(commentId)}`, body),
  updateReply: (schema: string, id: string, commentId: string, replyId: string, body: { text?: string; deleted?: boolean; audit: Audit }) =>
    sendJson<Changed<CounselReplyApi>>('PATCH', `${one(schema, id)}/comments/${encodeURIComponent(commentId)}/replies/${encodeURIComponent(replyId)}`, body),
  search: (schema: string, q: string, includeDeleted: boolean, signal?: AbortSignal) =>
    get<CounselPage>(`${base(schema)}?q=${encodeURIComponent(q)}&includeDeleted=${includeDeleted}&size=50`, signal),
  detail: (schema: string, id: string, signal?: AbortSignal) => get<CounselDetailApi>(`${base(schema)}/${encodeURIComponent(id)}`, signal),
  members: (schema: string, id: string, signal?: AbortSignal) => get<{ items: CounselMemberApi[] }>(`${base(schema)}/${encodeURIComponent(id)}/members`, signal),
  process: (schema: string, id: string, signal?: AbortSignal) => get<CounselProcessApi>(`${base(schema)}/${encodeURIComponent(id)}/process`, signal),
  history: (schema: string, id: string, signal?: AbortSignal) => get<{ items: CounselHistoryApi[] }>(`${base(schema)}/${encodeURIComponent(id)}/history`, signal),
  emails: (schema: string, id: string, signal?: AbortSignal) => get<{ items: CounselEmailApi[] }>(`${base(schema)}/${encodeURIComponent(id)}/emails`, signal),
}
