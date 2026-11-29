import { useState } from 'react'
import { SearchIcon } from '../../components/icons'
import { Alert, EditModal, Field, FieldGroup, Select, TextInput } from '../../components/ui'
import type { Change } from '../../components/ui'
import { useCompanyUsers } from '../../hooks/useCompanyUsers'
import { useEnumLabels } from '../../hooks/useEnumLabels'
import type { Audit } from '../../lib/apiWrite'
import { formatDateTime } from '../../lib/date'
import { currentCompany } from '../../lib/selectedCompany'
import type { CounselMember } from '../../mocks/counsel'
import { texts } from '../../texts'
import { makeAudit } from '../contract/audit'

const t = texts.counsel.memberReplace
const search = texts.contract.memberAdd.search
const SEARCH_LIMIT = 30

type Props = {
  members: CounselMember[]
  onClose: () => void
  onSave: (memberId: string, role: string, userId: string, audit: Audit) => Promise<void>
}

/** 담당자 교체: 한 역할을 다른 사내 유저에게 넘긴다. 기안자는 바꿀 수 없다 */
export function MemberReplaceModal({ members, onClose, onSave }: Props) {
  const creator = useEnumLabels('BIZ_COUNSEL_PARTICIPANT_ROLE').label('CREATOR')
  const [slot, setSlot] = useState('')
  const [query, setQuery] = useState('')
  const [userId, setUserId] = useState('')
  const [ticket, setTicket] = useState('')
  const [reason, setReason] = useState('')
  const [openedAt] = useState(() => formatDateTime())
  const directory = useCompanyUsers(currentCompany().schema)

  // 지금 맡고 있는 (사람, 역할). 계정이 없는 참여자와 기안자는 제외한다
  const slots = members.filter((m) => !m.deleted && m.userId).flatMap((m) => m.roles.filter((r) => r !== creator).map((role) => ({ key: `${m.id}|${role}`, member: m, role })))
  const current = slots.find((s) => s.key === slot)
  const holds = (pk: string) => !!current && members.some((m) => !m.deleted && m.userId === pk && m.roles.includes(current.role))
  const picked = directory.users.find((u) => u.pk === userId)
  const q = query.trim().toLowerCase()
  const found = current ? directory.users.filter((u) => u.active && (q === '' || [u.pk, u.name, u.email].some((v) => v.toLowerCase().includes(q)))) : []

  const reset = () => {
    setSlot('')
    setUserId('')
    setQuery('')
  }
  const changes: Change[] = current && picked ? [{ field: current.role, before: current.member.name, after: `${picked.name} (${picked.pk})`, reset }] : []

  return (
    <EditModal
      title={t.title}
      description={t.description}
      saveLabel="실행"
      changes={changes}
      onResetAll={reset}
      canSubmit={!!current && !!picked}
      audit={makeAudit(t.action, openedAt)}
      ticket={ticket}
      onTicketChange={setTicket}
      reason={reason}
      onReasonChange={setReason}
      onClose={onClose}
      onSave={(_at, requester, readonly) => (current && picked ? onSave(current.member.id, current.role, picked.pk, { ticket: ticket.trim(), requester, reason: reason.trim(), readonly }) : undefined)}
    >
      <Alert tone="info">{t.note}</Alert>
      <FieldGroup title={t.groups.current} columns={1}>
        <Field label={t.slot} required>
          {(id) => (
            <Select
              id={id}
              value={slot}
              onChange={(e) => {
                setSlot(e.target.value)
                setUserId('')
              }}
            >
              <option value="">{t.slotPlaceholder}</option>
              {slots.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.role} · {s.member.name} ({s.member.email})
                </option>
              ))}
            </Select>
          )}
        </Field>
      </FieldGroup>
      {current && (
        <FieldGroup title={t.groups.next} columns={1}>
          <div className="flex flex-col gap-2.5 rounded-xl border border-primary/40 bg-[#eaf2fb] px-3.5 py-3">
            <h4 className="m-0 inline-flex items-center gap-1.5 text-[13px] font-bold text-primary">
              <SearchIcon size={14} strokeWidth={2.4} />
              {search.title}
            </h4>
            <Field label={t.search} required>
              {(id) => <TextInput id={id} autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)} />}
            </Field>
            <div className="overflow-hidden rounded-ctl border border-line-strong bg-surface">
              <div className="border-b border-line-soft bg-[#fafafb] px-3 py-1.5 text-[11.5px] font-medium text-ink-4">
                {directory.loading ? search.loading : directory.error ? search.error : search.count(found.length, SEARCH_LIMIT)}
              </div>
              {found.length > 0 && (
                <ul aria-label={search.listLabel} className="m-0 max-h-[220px] list-none overflow-y-auto p-0">
                  {found.slice(0, SEARCH_LIMIT).map((u) => {
                    const taken = holds(u.pk)
                    return (
                      <li key={u.id} className="border-t border-line-soft first:border-t-0">
                        <button
                          type="button"
                          disabled={taken}
                          aria-pressed={u.pk === userId}
                          onClick={() => setUserId(u.pk)}
                          className="grid w-full grid-cols-[minmax(0,0.6fr)_minmax(0,1fr)_minmax(0,1.4fr)] items-center gap-3 px-3 py-2 text-left text-[13px] hover:bg-hover aria-pressed:bg-primary-soft disabled:cursor-not-allowed disabled:text-ink-5 disabled:hover:bg-transparent"
                        >
                          <span className="truncate font-mono text-xs">{u.pk}</span>
                          <span className="truncate font-medium">{u.name}</span>
                          <span className="flex min-w-0 items-center justify-between gap-2">
                            <span className="truncate">{u.email}</span>
                            {taken && <span className="shrink-0 text-[11px]">{t.holds}</span>}
                          </span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </div>
        </FieldGroup>
      )}
    </EditModal>
  )
}
