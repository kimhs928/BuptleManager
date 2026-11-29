import { useState } from 'react'
import { useSignTypeOptions } from '../../hooks/useSignTypeOptions'
import { useLanguages, useMemberOptions } from '../../hooks/useMemberOptions'
import { fromSignList, SIGN_NONE, toSignList } from './signOptions'
import { CheckGroup, GroupField, Alert, EditModal, Field, FieldGroup, Select, TextInput } from '../../components/ui'
import type { Change } from '../../components/ui'
import { CheckIcon, CloseIcon, SearchIcon } from '../../components/icons'
import { cn } from '../../lib/cn'
import { formatDateTime } from '../../lib/date'
import { currentCompany } from '../../lib/selectedCompany'
import { useCompanyUsers } from '../../hooks/useCompanyUsers'
import type { ContractMember, MemberKind } from '../../mocks/contract'
import { texts } from '../../texts'
import { makeAudit } from './audit'
import { joinList } from './format'
import type { Audit } from '../../lib/apiWrite'

/** 새 참여자의 서명 상태. 완료는 이 화면에서 만들 수 없다 */

const t = texts.contract.memberAdd

type Form = {
  name: string
  email: string
  userId: string
  company: string
  dept: string
  phone: string
  lang: ContractMember['lang']
  roles: string[]
  perm: string[]
  signMethod: string
  signType: string
  signStatus: string
}

const emptyForm: Form = {
  name: '',
  email: '',
  userId: '',
  company: '',
  dept: '',
  phone: '',
  lang: 'ko',
  roles: [],
  perm: [],
  signMethod: SIGN_NONE,
  signType: SIGN_NONE,
  signStatus: '',
}

type Match = 'idle' | 'ok' | 'bad' | 'joined'

/** 검색 결과로 보여 주는 최대 유저 수 */
const SEARCH_LIMIT = 30

const matchTone: Record<Match, string> = {
  idle: 'border-line-strong bg-[#f2f2f5] text-ink',
  ok: 'border-success-line bg-success-soft text-success-ink',
  bad: 'border-danger-line bg-danger-soft text-danger-ink',
  joined: 'border-danger-line bg-danger-soft text-danger-ink',
}

type Props = {
  kind: MemberKind
  /** 이미 참여 중인 유저 (삭제된 유저 포함) */
  members: ContractMember[]
  onClose: () => void
  onSave: (member: ContractMember, audit: Audit) => void | Promise<void>
}

/** 계약 참여 유저 추가 (내부·외부 유저 공용) */
export function MemberAddModal({ kind, members, onClose, onSave }: Props) {
  const [form, setForm] = useState<Form>(emptyForm)
  const [ticket, setTicket] = useState('')
  const [reason, setReason] = useState('')
  const [openedAt] = useState(() => formatDateTime())

  const opt = useMemberOptions()
  const languages = useLanguages()
  const internal = kind === 'internal'
  const kindLabel = texts.contract.members.kind[kind]
  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => ({ ...f, [key]: value }))

  const name = form.name.trim()
  const email = form.email.trim()
  const userId = form.userId.trim()
  const joined = email !== '' && members.some((m) => m.email.toLowerCase() === email.toLowerCase())
  // 사내 유저(활성)와 이름 · 이메일 · user_id(users_user.id)가 모두 일치해야 한다
  const directory = useCompanyUsers(currentCompany().schema)
  const inDirectory = directory.users.some((u) => u.active && u.name === name && u.email.toLowerCase() === email.toLowerCase() && u.pk === userId)

  // 내부 유저는 사내 유저(이름·이메일·user_id)와 모두 일치해야 하고, 이미 참여 중이면 안 된다
  const match: Match = joined ? 'joined' : inDirectory ? 'ok' : name && email && userId && !directory.loading ? 'bad' : 'idle'
  const signTypeOptions = useSignTypeOptions()
  // user_id · 이름 · 이메일에 입력한 글자가 모두 들어 있는 사내 유저(활성)를 찾아 고르게 한다
  const has = (value: string, query: string) => value.toLowerCase().includes(query.toLowerCase())
  const searching = internal && match !== 'ok' && (userId !== '' || name !== '' || email !== '')
  const found = searching
    ? directory.users.filter((u) => u.active && (userId === '' || has(u.pk, userId)) && has(u.name, name) && has(u.email, email))
    : []
  const isMember = (mail: string) => members.some((m) => m.email.toLowerCase() === mail.toLowerCase())
  const pick = (u: (typeof directory.users)[number]) => setForm((f) => ({ ...f, userId: u.pk, name: u.name, email: u.email, dept: u.departmentName || u.dept, phone: u.phone }))
  // 내부 유저는 권한에 '서명'이 체크되어 있을 때만 서명 방식·종류를 고른다 (아니면 '-')
  const signLocked = internal && !form.perm.includes(opt.signPerm)
  // 서명 방식·종류는 서명 권한이 있는 내부 유저만 필수다. 외부 유저는 비워도 된다
  const signRequired = internal && !signLocked
  const baseFilled = name !== '' && email !== '' && (!signRequired || (form.signMethod !== SIGN_NONE && form.signType !== SIGN_NONE))
  const valid = internal ? match === 'ok' && baseFilled && form.roles.length > 0 && form.perm.length > 0 : baseFilled && !joined

  // 사용자가 직접 입력하거나 기본값에서 바꾼 항목만 보여 준다
  const changes: Change[] = []
  const f = t.fields
  // 각 항목은 그 입력만 처음 값(비움 또는 기본값)으로 되돌린다
  const reset = (key: keyof Form) => () => set(key, emptyForm[key])
  const add = (field: string, value: string, changed: boolean, key: keyof Form) => changed && value.trim() !== '' && changes.push({ field, after: value, reset: reset(key) })
  add(f.name, name, true, 'name')
  add(f.email, email, true, 'email')
  if (internal) add(f.userId, userId, true, 'userId')
  else add(f.company, form.company, true, 'company')
  add(f.dept, form.dept, true, 'dept')
  add(f.phone, form.phone, true, 'phone')
  add(f.lang, languages.label(form.lang), form.lang !== emptyForm.lang, 'lang')
  if (internal) {
    add(f.roles, joinList(form.roles, ''), true, 'roles')
    add(f.perm, joinList(form.perm, ''), true, 'perm')
  }
  if (!signLocked) {
    add(f.signMethod, form.signMethod, form.signMethod !== emptyForm.signMethod, 'signMethod')
    add(f.signType, form.signType, form.signType !== emptyForm.signType, 'signType')
  }

  const save = (_at: string, requester: string, readonly: Record<string, string>) => {
    const now = formatDateTime().replace(' ', 'T')
    const member: ContractMember = {
      id: `m${members.length + 1}`,
      kind,
      roles: internal ? form.roles : [opt.externalRole],
      name,
      email,
      company: internal ? currentCompany().name : form.company.trim() || '-',
      dept: form.dept.trim() || '-',
      phone: form.phone.trim() || '-',
      perm: internal ? form.perm : [],
      signMethod: signLocked ? SIGN_NONE : form.signMethod,
      signType: signLocked ? SIGN_NONE : form.signType,
      signStatus: opt.signPending,
      lang: form.lang,
      // 시스템 내 역할은 저장 후 서버가 알려 준다
      sysRoles: [],
      deleted: false,
      joinedAt: now,
      updatedAt: now,
      deletedAt: '',
    }
    return onSave(member, { ticket: ticket.trim(), requester, reason: reason.trim(), readonly })
  }

  return (
    <EditModal
      title={t.title}
      description={t.description(kindLabel)}
      saveLabel={t.save}
      changes={changes}
      onResetAll={() => setForm(emptyForm)}
      canSubmit={valid}
      changesTitle={t.changesTitle}
      changesEmpty={t.changesEmpty}
      audit={makeAudit(t.action, openedAt)}
      ticket={ticket}
      onTicketChange={setTicket}
      reason={reason}
      onReasonChange={setReason}
      onClose={onClose}
      onSave={save}
    >
      <FieldGroup title={t.groups.info}>
        {internal ? (
          // 세 칸이 하나의 검색 영역임이 보이도록 제목과 테두리로 묶는다
          <div role="group" aria-labelledby="member-search-title" className="col-span-2 flex flex-col gap-2.5 rounded-xl border border-primary/40 bg-[#eaf2fb] px-3.5 py-3">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <h4 id="member-search-title" className="m-0 inline-flex items-center gap-1.5 self-center text-[13px] font-bold text-primary">
                <SearchIcon size={14} strokeWidth={2.4} />
                {t.search.title}
              </h4>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)_minmax(0,1.4fr)]">
              <Field label={f.userId} required>
                {(id) => <TextInput id={id} autoComplete="off" placeholder={t.userIdPlaceholder} value={form.userId} onChange={(e) => set('userId', e.target.value)} />}
              </Field>
              <Field label={f.name} required>
                {(id) => <TextInput id={id} autoComplete="off" value={form.name} onChange={(e) => set('name', e.target.value)} />}
              </Field>
              <Field label={f.email} required>
                {(id) => <TextInput id={id} autoComplete="off" value={form.email} onChange={(e) => set('email', e.target.value)} aria-invalid={joined || undefined} />}
              </Field>
            </div>
            {searching && (
              <div className="overflow-hidden rounded-ctl border border-line-strong bg-surface">
                <div className="border-b border-line-soft bg-[#fafafb] px-3 py-1.5 text-[11.5px] font-medium text-ink-4">
                  {directory.loading ? t.search.loading : directory.error ? t.search.error : t.search.count(found.length, SEARCH_LIMIT)}
                </div>
                {found.length > 0 && (
                  <ul aria-label={t.search.listLabel} className="m-0 max-h-[220px] list-none overflow-y-auto p-0">
                    {found.slice(0, SEARCH_LIMIT).map((u) => {
                      const taken = isMember(u.email)
                      return (
                        <li key={u.id} className="border-t border-line-soft first:border-t-0">
                          <button
                            type="button"
                            disabled={taken}
                            onClick={() => pick(u)}
                            className="grid w-full grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)_minmax(0,1.4fr)] items-center gap-3 px-3 py-2 text-left text-[13px] hover:bg-hover disabled:cursor-not-allowed disabled:text-ink-5 disabled:hover:bg-transparent"
                          >
                            <span className="truncate font-mono text-xs">{u.pk}</span>
                            <span className="truncate font-medium">{u.name}</span>
                            <span className="flex min-w-0 items-center justify-between gap-2">
                              <span className="truncate">{u.email}</span>
                              {taken && <span className="shrink-0 text-[11px]">{t.search.joined}</span>}
                            </span>
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </div>
            )}
            <div role="status" className={cn('flex items-start gap-2.5 rounded-[10px] border px-3.5 py-3 text-[13px] leading-normal', matchTone[match])}>
              {match !== 'idle' && (
                <span aria-hidden="true" className="mt-px inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-current">
                  {match === 'ok' ? <CheckIcon size={11} strokeWidth={3} className="text-white" /> : <CloseIcon size={11} strokeWidth={3} className="text-white" />}
                </span>
              )}
              <span>{t.match[match]}</span>
            </div>
          </div>
        ) : (
          <>
            <Field label={f.name} required>
              {(id) => <TextInput id={id} value={form.name} onChange={(e) => set('name', e.target.value)} />}
            </Field>
            <Field label={f.email} required hint={joined ? t.duplicateEmail : undefined}>
              {(id) => <TextInput id={id} type="email" value={form.email} onChange={(e) => set('email', e.target.value)} aria-invalid={joined || undefined} />}
            </Field>
          </>
        )}
        <Field label={f.kind} readOnlyHint>
          {(id) => <TextInput id={id} readOnly value={kindLabel} />}
        </Field>
        <Field label={f.company} readOnlyHint={internal}>
          {(id) =>
            internal ? <TextInput id={id} readOnly value={currentCompany().name} /> : <TextInput id={id} value={form.company} onChange={(e) => set('company', e.target.value)} />
          }
        </Field>
        <Field label={f.dept}>{(id) => <TextInput id={id} value={form.dept} onChange={(e) => set('dept', e.target.value)} />}</Field>
        <Field label={f.phone}>{(id) => <TextInput id={id} type="tel" value={form.phone} onChange={(e) => set('phone', e.target.value)} />}</Field>
        <Field label={f.lang}>
          {(id) => (
            <Select id={id} value={form.lang} onChange={(e) => set('lang', e.target.value as Form['lang'])}>
              {languages.options.map((o) => (
                <option key={o.code} value={o.code}>
                  {o.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label={f.sysRoles} readOnlyHint>
          {(id) => <TextInput id={id} readOnly value={internal ? t.sysRolesInternal : '-'} />}
        </Field>
        {!internal && (
          <Alert tone="info" className="col-span-2">
            {t.externalEmailNote}
          </Alert>
        )}
      </FieldGroup>

      <FieldGroup title={t.groups.roles}>
        {internal ? (
          <>
            <GroupField label={f.roles} hint={t.multi} required>
              <CheckGroup label={f.roles} options={opt.roles} value={form.roles} onChange={(v) => set('roles', v)} />
            </GroupField>
            <GroupField label={f.perm} hint={t.multi} required>
              <CheckGroup label={f.perm} options={opt.perms} value={form.perm} onChange={(v) => set('perm', v)} />
            </GroupField>
          </>
        ) : (
          <>
            <Field label={f.roles} readOnlyHint>
              {(id) => <TextInput id={id} readOnly value={opt.externalRole} />}
            </Field>
            <Field label={f.perm} readOnlyHint>
              {(id) => <TextInput id={id} readOnly value="-" />}
            </Field>
            <Alert tone="info" className="col-span-2">
              {t.externalRoleNote}
            </Alert>
          </>
        )}
      </FieldGroup>

      <FieldGroup title={t.groups.sign}>
        {signLocked && (
          <Alert tone="warn" className="col-span-2">
            {texts.contract.memberEdit.signLockedNote}
          </Alert>
        )}
        <GroupField label={f.signMethod} hint={t.multi} required={signRequired}>
          <CheckGroup label={f.signMethod} disabled={signLocked} options={opt.signMethods} value={toSignList(form.signMethod)} onChange={(v) => set('signMethod', fromSignList(v))} />
        </GroupField>
        <GroupField label={f.signType} hint={t.multi} required={signRequired}>
          <CheckGroup label={f.signType} disabled={signLocked} options={signTypeOptions} value={toSignList(form.signType)} onChange={(v) => set('signType', fromSignList(v))} />
        </GroupField>
        {/* 새로 추가하는 참여자의 서명 상태는 항상 대기. 완료는 유저가 직접 서명해야 된다 */}
        <Field label={f.signStatus} readOnlyHint>
          {(id) => <TextInput id={id} readOnly value={opt.signPending} />}
        </Field>
      </FieldGroup>

      <Alert tone="info">{t.dateNote()}</Alert>
    </EditModal>
  )
}
