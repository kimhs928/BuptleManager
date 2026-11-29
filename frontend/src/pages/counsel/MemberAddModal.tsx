import { useState } from 'react'
import { CheckIcon, CloseIcon, SearchIcon } from '../../components/icons'
import { CheckGroup, EditModal, Field, FieldGroup, GroupField, TextInput } from '../../components/ui'
import type { Change } from '../../components/ui'
import { useCompanyUsers } from '../../hooks/useCompanyUsers'
import { useEnumLabels } from '../../hooks/useEnumLabels'
import type { Audit } from '../../lib/apiWrite'
import { cn } from '../../lib/cn'
import { formatDateTime } from '../../lib/date'
import { currentCompany } from '../../lib/selectedCompany'
import type { CounselMember } from '../../mocks/counsel'
import { texts } from '../../texts'
import { makeAudit } from '../contract/audit'
import { joinList } from '../contract/format'

const t = texts.counsel.memberAdd
const search = texts.contract.memberAdd.search

type Match = 'idle' | 'ok' | 'bad' | 'joined' | 'deletedJoined'

const SEARCH_LIMIT = 30

const matchTone: Record<Match, string> = {
  idle: 'border-line-strong bg-[#f2f2f5] text-ink',
  ok: 'border-success-line bg-success-soft text-success-ink',
  bad: 'border-danger-line bg-danger-soft text-danger-ink',
  joined: 'border-danger-line bg-danger-soft text-danger-ink',
  deletedJoined: 'border-danger-line bg-danger-soft text-danger-ink',
}

type Props = {
  /** 이미 참여 중인 유저 (삭제된 유저 포함) */
  members: CounselMember[]
  onClose: () => void
  onSave: (userId: string, roles: string[], audit: Audit) => Promise<void>
}

/** 자문 참여 유저 추가. 이름 · 이메일 · user_id(users_user.id)가 사내 유저와 모두 일치해야 한다 */
export function MemberAddModal({ members, onClose, onSave }: Props) {
  const [form, setForm] = useState({ name: '', email: '', userId: '' })
  const [roles, setRoles] = useState<string[]>([])
  const roleOptions = useEnumLabels('BIZ_COUNSEL_PARTICIPANT_ROLE')
  const [ticket, setTicket] = useState('')
  const [reason, setReason] = useState('')
  const [openedAt] = useState(() => formatDateTime())
  const directory = useCompanyUsers(currentCompany().schema)

  const name = form.name.trim()
  const email = form.email.trim()
  const userId = form.userId.trim()
  const filled = name !== '' && email !== '' && userId !== ''

  const hit = filled ? directory.users.find((u) => u.active && u.name === name && u.email.toLowerCase() === email.toLowerCase() && u.pk === userId) : undefined
  const joinedAs = (mail: string, pk: string) => members.find((m) => m.email.toLowerCase() === mail.toLowerCase() || m.userId === pk)
  const taken = hit ? joinedAs(hit.email, hit.pk) : undefined
  const selected = hit && !taken ? hit : undefined
  const match: Match = taken ? (taken.deleted ? 'deletedJoined' : 'joined') : selected ? 'ok' : filled && !directory.loading ? 'bad' : 'idle'

  // 입력한 글자가 모두 들어 있는 사내 유저(활성)를 찾아 고르게 한다
  const has = (value: string, query: string) => value.toLowerCase().includes(query.toLowerCase())
  const searching = !hit && (userId !== '' || name !== '' || email !== '')
  const found = searching ? directory.users.filter((u) => u.active && (userId === '' || has(u.pk, userId)) && has(u.name, name) && has(u.email, email)) : []

  // 기안자는 한 명이라 추가할 수 없다
  const options = roleOptions.options.filter((o) => o.code !== 'CREATOR').map((o) => o.label)

  // 추가 모달은 변경 항목이 하나뿐이라, 되돌리면 입력을 모두 비운다
  const resetAll = () => {
    setForm({ name: '', email: '', userId: '' })
    setRoles([])
  }

  const changes: Change[] = selected ? [{ field: t.change, after: `${selected.name} (${selected.pk}) · ${joinList(roles, t.noRole)}`, reset: resetAll }] : []
  const set = (key: keyof typeof form, value: string) => setForm((f) => ({ ...f, [key]: value }))

  return (
    <EditModal
      title={t.title}
      description={t.description}
      saveLabel={t.save}
      changes={changes}
      onResetAll={resetAll}
      canSubmit={!!selected && roles.length > 0}
      audit={makeAudit(t.action, openedAt)}
      ticket={ticket}
      onTicketChange={setTicket}
      reason={reason}
      onReasonChange={setReason}
      onClose={onClose}
      onSave={(_at, requester, readonly) => (selected ? onSave(selected.pk, roles, { ticket: ticket.trim(), requester, reason: reason.trim(), readonly }) : undefined)}
    >
      <FieldGroup title={t.groups.info} columns={1}>
        <div role="status" className={cn('flex items-start gap-2.5 rounded-[10px] border px-3.5 py-3 text-[13px] leading-normal', matchTone[match])}>
          {match !== 'idle' && (
            <span aria-hidden="true" className="mt-px inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-current">
              {match === 'ok' ? <CheckIcon size={11} strokeWidth={3} className="text-white" /> : <CloseIcon size={11} strokeWidth={3} className="text-white" />}
            </span>
          )}
          <span>{t.match[match]}</span>
        </div>
        <div role="group" aria-labelledby="counsel-member-search" className="flex flex-col gap-2.5 rounded-xl border border-primary/40 bg-[#eaf2fb] px-3.5 py-3">
          <h4 id="counsel-member-search" className="m-0 inline-flex items-center gap-1.5 text-[13px] font-bold text-primary">
            <SearchIcon size={14} strokeWidth={2.4} />
            {search.title}
          </h4>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)_minmax(0,1.4fr)]">
            <Field label={t.fields.userId} required>
              {(id) => <TextInput id={id} autoComplete="off" placeholder={t.userIdPlaceholder} value={form.userId} onChange={(e) => set('userId', e.target.value)} />}
            </Field>
            <Field label={t.fields.name} required>
              {(id) => <TextInput id={id} autoComplete="off" value={form.name} onChange={(e) => set('name', e.target.value)} />}
            </Field>
            <Field label={t.fields.email} required>
              {(id) => <TextInput id={id} type="email" autoComplete="off" value={form.email} onChange={(e) => set('email', e.target.value)} />}
            </Field>
          </div>
          {searching && (
            <div className="overflow-hidden rounded-ctl border border-line-strong bg-surface">
              <div className="border-b border-line-soft bg-[#fafafb] px-3 py-1.5 text-[11.5px] font-medium text-ink-4">
                {directory.loading ? search.loading : directory.error ? search.error : search.count(found.length, SEARCH_LIMIT)}
              </div>
              {found.length > 0 && (
                <ul aria-label={search.listLabel} className="m-0 max-h-[220px] list-none overflow-y-auto p-0">
                  {found.slice(0, SEARCH_LIMIT).map((u) => {
                    const member = !!joinedAs(u.email, u.pk)
                    return (
                      <li key={u.id} className="border-t border-line-soft first:border-t-0">
                        <button
                          type="button"
                          disabled={member}
                          onClick={() => setForm({ userId: u.pk, name: u.name, email: u.email })}
                          className="grid w-full grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)_minmax(0,1.4fr)] items-center gap-3 px-3 py-2 text-left text-[13px] hover:bg-hover disabled:cursor-not-allowed disabled:text-ink-5 disabled:hover:bg-transparent"
                        >
                          <span className="truncate font-mono text-xs">{u.pk}</span>
                          <span className="truncate font-medium">{u.name}</span>
                          <span className="flex min-w-0 items-center justify-between gap-2">
                            <span className="truncate">{u.email}</span>
                            {member && <span className="shrink-0 text-[11px]">{search.joined}</span>}
                          </span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          )}
        </div>
        {selected && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[10px] bg-[#f2f2f5] px-3.5 py-2.5 text-[13px]">
            <span className="text-xs font-semibold text-ink-4">{t.confirmed}</span>
            <span>
              {currentCompany().name} · {selected.departmentName || selected.dept || '-'}
            </span>
            <span className="tabular-nums text-ink-3">{selected.phone || '-'}</span>
          </div>
        )}
      </FieldGroup>

      <FieldGroup title={t.groups.setting} columns={1}>
        <GroupField label={t.rolesLabel} hint={t.rolesNote} required>
          <CheckGroup label={t.rolesLabel} options={options} value={roles} onChange={setRoles} />
        </GroupField>
        <span className="text-xs text-ink-4">{t.activeNote}</span>
      </FieldGroup>
    </EditModal>
  )
}
