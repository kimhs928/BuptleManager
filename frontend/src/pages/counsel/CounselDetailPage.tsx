import { counselApi } from '../../lib/counselApi'
import type { CounselAttachmentApi, CounselBasicExtraApi, CounselOpinionApi } from '../../lib/counselApi'
import { CounselDocumentsTab, CounselExtraInfo, CounselOpinions } from './sections'
import type { CounselHistoryUpdateBody, CounselMemberUpdateBody, CounselUpdateBody } from '../../lib/counselApi'
import { diffOf, localToIso } from '../../lib/apiWrite'
import type { Audit } from '../../lib/apiWrite'
import { useState } from 'react'
import { CloseIcon, SearchIcon } from '../../components/icons'
import { CompanyShell } from '../../components/layout/CompanyShell'
import { Button } from '../../components/ui'
import { cn } from '../../lib/cn'
import { useCounselBundle } from '../../hooks/useCounselBundle'
import type { CaseEmail } from '../../mocks/contract'
import type { CounselComment, CounselDetail, CounselHistoryRow, CounselMember, CounselWorkflow, CounselReply } from '../../mocks/counsel'
import { texts } from '../../texts'
import { BasicTab } from './BasicTab'
import { CommentsTab } from './CommentsTab'
import { MembersTab } from './MembersTab'
import { ProcessTab } from './ProcessTab'
import { StatusDot } from './shared'
import { currentCompany, replaceUrl } from '../../lib/selectedCompany'
import { toComment, toCounselDetail, toEmail, toHistoryRow, toMember, toProcess } from './counselAdapter'
import type { ProcessView } from './counselAdapter'

const t = texts.counsel

/** 기본 정보 · 참여 유저 · 프로세스 · 히스토리 · 코멘트 */
export type CounselTab = 'basic' | 'members' | 'process' | 'documents' | 'comments'

const tabKeys: CounselTab[] = ['basic', 'members', 'process', 'documents', 'comments']

type Props = {
  /** 보여 줄 자문 ID */
  counselId: string
  initialTab?: CounselTab
}

const dot = <span aria-hidden="true" className="size-[3px] rounded-full bg-ink-5" />

/** 자문 상세. 기본 정보 · 참여 유저 · 프로세스 · 히스토리 · 이메일은 Biz DB 에서 불러온다 */
export function CounselDetailPage({ counselId, initialTab = 'basic' }: Props) {
  const { data, loading, error } = useCounselBundle(currentCompany().schema, counselId)
  const l = t.detailLoad

  if (data) {
    return (
      <CounselDetailView
        key={data.detail.id}
        initial={toCounselDetail(data.detail)}
        initialMembers={data.members.map(toMember)}
        initialHistory={data.history.map(toHistoryRow)}
        processView={toProcess(data.process)}
        emails={data.emails.map(toEmail)}
        initialComments={data.comments.map(toComment)}
        extra={data.extra}
        attachments={data.attachments}
        opinions={data.opinions}
        initialTab={initialTab}
      />
    )
  }

  const notFound = error !== null && /찾을 수 없/.test(error)
  return (
    <CompanyShell active="counsel" trail={[{ label: t.breadcrumb.features }, { label: t.breadcrumb.counsel, href: '/counsel' }, { label: counselId }]}>
      <div className="mx-auto w-full max-w-[1100px] py-16 text-center text-[14px] text-ink-3">
        {loading ? <p role="status">{l.loading}</p> : <p role="alert">{notFound ? l.notFound(counselId) : l.error(error ?? '')}</p>}
        {!loading && (
          <a href="/counsel" className="mt-4 inline-block text-[13px] text-link hover:underline">
            {t.breadcrumb.counsel}
          </a>
        )}
      </div>
    </CompanyShell>
  )
}

type ViewProps = {
  initial: CounselDetail
  initialMembers: CounselMember[]
  initialHistory: CounselHistoryRow[]
  processView: ProcessView
  emails: CaseEmail[]
  initialComments: CounselComment[]
  extra: CounselBasicExtraApi
  attachments: CounselAttachmentApi[]
  opinions: CounselOpinionApi
  initialTab: CounselTab
}

function CounselDetailView({ initial, initialMembers, initialHistory, processView, emails, initialComments, extra, attachments, opinions, initialTab }: ViewProps) {
  const counselId = initial.id
  const [tab, setTab] = useState<CounselTab>(initialTab)
  const [counsel, setCounsel] = useState<CounselDetail>(initial)
  const [members, setMembers] = useState<CounselMember[]>(initialMembers)
  const workflow: CounselWorkflow = processView.workflow
  const [history, setHistory] = useState<CounselHistoryRow[]>(initialHistory)
  const [comments, setComments] = useState<CounselComment[]>(initialComments)
  const [toast, setToast] = useState('')
  const [query, setQuery] = useState(counselId)

  const schema = currentCompany().schema
  const iso = (local: string) => localToIso(local.replace(' ', 'T'))

  // 저장은 바뀐 값만 보내고, 서버가 돌려준 값으로 화면을 다시 맞춘다
  const saveBasic = async (next: CounselDetail, count: number, audit: Audit) => {
    const body: CounselUpdateBody = { ...diffOf(counsel, next, ['name', 'status', 'counselType', 'showRangeType', 'deleted']), audit }
    if (next.projects.join('|') !== counsel.projects.join('|')) body.projects = next.projects
    if (next.createdAt !== counsel.createdAt) body.createdAt = iso(next.createdAt)
    if (next.updatedAt !== counsel.updatedAt) body.updatedAt = iso(next.updatedAt)
    const res = await counselApi.update(schema, counselId, body)
    setCounsel(toCounselDetail(res.item))
    setToast(t.toast.basicSaved(res.changeCount || count, audit.ticket))
  }

  const saveMember = async (next: CounselMember, audit: Audit) => {
    const before = members.find((m) => m.id === next.id)
    if (!before) return
    const body: CounselMemberUpdateBody = { ...diffOf(before, next, ['dept', 'phone', 'deleted']), audit }
    const saved = toMember((await counselApi.updateMember(schema, counselId, next.id, body)).item)
    setMembers((prev) => prev.map((m) => (m.id === saved.id ? saved : m)))
    setToast(t.toast.memberSaved(saved.name, audit.ticket))
  }

  const replaceMember = async (memberId: string, role: string, userId: string, audit: Audit) => {
    const res = await counselApi.replaceMember(schema, counselId, { memberId, role, userId, audit })
    setMembers(res.item.map(toMember))
    setToast(t.toast.memberReplaced(role, audit.ticket))
  }

  const saveHistory = async (next: CounselHistoryRow, fields: string[], audit: Audit) => {
    const before = history.find((h) => h.id === next.id)
    if (!before) return
    const body: CounselHistoryUpdateBody = { ...diffOf(before, next, ['user', 'deleted', 'comment']), audit }
    if (next.at !== before.at) body.at = iso(next.at)
    const saved = toHistoryRow((await counselApi.updateHistory(schema, counselId, next.id, body)).item)
    // 본문은 수정 응답과 상관없이 그대로 둔다
    setHistory((prev) => prev.map((h) => (h.id === saved.id ? { ...saved, body: h.body } : h)))
    if (saved.replyId) {
      setComments((prev) => prev.map((c) => ({ ...c, replies: c.replies.map((r) => (r.id === saved.replyId ? { ...r, text: saved.comment, deleted: saved.deleted } : r)) })))
    }
    setToast(t.toast.historySaved(saved.action, fields.join(', '), audit.ticket))
  }

  const saveComment = async (next: CounselComment, audit: Audit) => {
    const res = await counselApi.updateComment(schema, counselId, next.id, { deleted: next.deleted, audit })
    const saved = toComment(res.item)
    setComments((prev) => prev.map((c) => (c.id === saved.id ? saved : c)))
    setToast(t.toast.commentSaved(audit.ticket))
  }

  const saveReply = async (commentId: string, next: CounselReply, audit: Audit) => {
    const before = comments.find((c) => c.id === commentId)?.replies.find((r) => r.id === next.id)
    if (!before) return
    await counselApi.updateReply(schema, counselId, commentId, next.id, { ...diffOf(before, next, ['text', 'deleted']), audit })
    setComments((prev) => prev.map((c) => (c.id === commentId ? { ...c, replies: c.replies.map((r) => (r.id === next.id ? next : r)) } : c)))
    setHistory((prev) => prev.map((h) => (h.replyId === next.id ? { ...h, comment: next.text, deleted: next.deleted } : h)))
    setToast(t.toast.replySaved(audit.ticket))
  }

  const changeTab = (next: CounselTab) => {
    setTab(next)
    // 새로고침해도 같은 탭이 열리도록 주소만 갱신한다
    replaceUrl(`/counsel/${encodeURIComponent(counsel.id)}`, next === 'basic' ? {} : { tab: next })
  }

  const counts: Partial<Record<CounselTab, number>> = { members: members.length, documents: attachments.length, comments: comments.length }

  return (
    <CompanyShell active="counsel" trail={[{ label: t.breadcrumb.features }, { label: t.breadcrumb.counsel, href: '/counsel' }, { label: counsel.id }]}>
      <div className="mx-auto flex w-full max-w-[1100px] flex-col gap-6">
        <div className="flex flex-col gap-[18px]">
          {toast && (
            <div role="status" className="flex items-center gap-3 rounded-xl border border-success-line bg-success-soft px-3.5 py-[11px] text-[13px] text-success-ink">
              <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-success" />
              <span className="flex-1 leading-[1.45]">{toast}</span>
              <button type="button" aria-label={t.toast.close} onClick={() => setToast('')} className="inline-flex size-6 items-center justify-center rounded-md hover:bg-success-line/60">
                <CloseIcon size={13} />
              </button>
            </div>
          )}

          <form
            role="search"
            className="flex flex-wrap items-center gap-2.5"
            onSubmit={(e) => {
              e.preventDefault()
              window.location.assign(`/counsel?q=${encodeURIComponent(query.trim())}`)
            }}
          >
            <label className="relative block max-w-[420px] flex-1">
              <span className="pointer-events-none absolute left-[11px] top-2.5 inline-flex text-ink-4">
                <SearchIcon size={15} strokeWidth={2.2} />
              </span>
              <input
                type="search"
                autoComplete="off"
                aria-label={t.header.searchLabel}
                placeholder={t.header.searchPlaceholder}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="h-9 w-full rounded-[10px] border-0 bg-[#ebebf0] pl-[34px] pr-3 text-[13.5px] text-ink placeholder:text-ink-4 focus:outline-none focus:shadow-[0_0_0_3px_rgb(35_100_170/0.22)]"
              />
            </label>
            <Button type="submit" variant="dark" icon={<SearchIcon size={14} strokeWidth={2.4} />} className="h-9 rounded-[10px] px-[18px] text-[13.5px] font-semibold">
              {t.header.searchSubmit}
            </Button>
            <span className="text-xs text-ink-4">{t.header.searchHint}</span>
          </form>

          <div className="flex min-w-0 flex-col gap-2">
            <h1 className="m-0 text-[26px] font-bold leading-tight tracking-[-0.02em]">{counsel.name}</h1>
            <div className="flex flex-wrap items-center gap-3 text-[13px]">
              <span className="inline-flex items-center gap-1.5">
                <span className="text-ink-4">ID</span>
                <span className="font-mono text-[12.5px] font-medium">{counsel.id}</span>
              </span>
              {dot}
              <span className="inline-flex items-center gap-1.5">
                <span className="text-ink-4">{t.header.status}</span>
                <span className="font-medium">
                  <StatusDot status={counsel.status} className="text-ink" />
                </span>
              </span>
              {counsel.managed && <span className="rounded-full bg-[#f2f2f5] px-[9px] py-px text-[11px] font-semibold text-ink-2">{t.header.managed}</span>}
              {counsel.deleted && <span className="rounded-full border border-danger-line bg-danger-soft px-[7px] py-px text-[11px] font-medium text-danger-ink">{t.header.deleted}</span>}
            </div>
          </div>

          <div role="tablist" aria-label={t.header.tabsLabel} className="flex gap-6 border-b border-line-strong">
            {tabKeys.map((key) => {
              const active = key === tab
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  id={`counsel-tab-${key}`}
                  aria-selected={active}
                  aria-controls="counsel-tabpanel"
                  onClick={() => changeTab(key)}
                  className={cn('-mb-px inline-flex items-center gap-1.5 whitespace-nowrap border-b-2 py-2.5 text-sm', active ? 'border-primary font-semibold text-ink' : 'border-transparent font-medium text-ink-3 hover:text-ink')}
                >
                  {t.header.tabs[key]}
                  {counts[key] !== undefined && <span className="text-xs font-normal tabular-nums text-ink-5">{counts[key]}</span>}
                </button>
              )
            })}
          </div>
        </div>

        <div id="counsel-tabpanel" role="tabpanel" aria-labelledby={`counsel-tab-${tab}`}>
          {tab === 'basic' && (
            <div className="flex flex-col gap-6">
              <BasicTab counsel={counsel} onSave={saveBasic} />
              <CounselExtraInfo extra={extra} />
            </div>
          )}
          {tab === 'documents' && <CounselDocumentsTab files={attachments} />}
          {tab === 'members' && <MembersTab counselId={counsel.id} members={members} onEdit={saveMember} onReplace={replaceMember} />}
          {tab === 'process' && (
            <ProcessTab
              counselId={counsel.id}
              status={counsel.status}
              workflow={workflow}
              history={history}
              comments={comments}
              emails={emails}
              guide={processView.guide}
              users={[...new Set(members.filter((m) => m.userId).map((m) => m.name))]}
              onSaveRow={saveHistory}
            />
          )}
          {tab === 'comments' && (
            <div className="flex flex-col gap-7">
              <CommentsTab counselId={counsel.id} comments={comments} onEdit={saveComment} onEditReply={saveReply} />
              <CounselOpinions opinions={opinions} />
            </div>
          )}
        </div>
      </div>
    </CompanyShell>
  )
}
