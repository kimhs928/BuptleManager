import { useEffect, useState } from 'react'
import { CheckGroup, EditModal, Field, FieldGroup, Select, Textarea, TextInput } from '../../components/ui'
import type { Change } from '../../components/ui'
import { formatDateTime } from '../../lib/date'
import { useEnumLabels } from '../../hooks/useEnumLabels'
import type { CompanyUser } from '../../mocks/user'
import { texts } from '../../texts'
import { makeAudit } from '../contract/audit'
import type { Audit } from '../../lib/apiWrite'
import { currentCompany } from '../../lib/selectedCompany'
import { subsidiaryApi } from '../../lib/subsidiaryApi'
import type { Subsidiary } from '../../lib/subsidiaryApi'

const t = texts.user.edit

type Key = keyof typeof t.labels
const keys = Object.keys(t.labels) as Key[]

function show(key: Key, u: CompanyUser): string {
  switch (key) {
    case 'subsidiaryName':
      return u.subsidiaryName || t.none
    case 'active':
      return u.active ? t.activeOptions.true : t.activeOptions.false
    case 'roles':
      return u.roles.join(', ') || t.none
    default:
      return String(u[key]) === '' ? t.none : String(u[key])
  }
}

/** datetime-local 입력용 값 */
const toInput = (v: string) => v.replace(' ', 'T')
const fromInput = (v: string) => v.replace('T', ' ')

type Props = {
  user: CompanyUser
  onClose: () => void
  onSave: (next: CompanyUser, audit: Audit) => void | Promise<void>
}

/** 유저 정보 수정 */
export function UserEditModal({ user, onClose, onSave }: Props) {
  const [form, setForm] = useState<CompanyUser>(user)
  // 시스템 내 역할 선택지는 enum 표(DB)에서 읽는다
  const roleOptions = useEnumLabels('BIZ_USER_SYSTEM_ROLE').options.map((o) => o.label)
  const [ticket, setTicket] = useState('')
  const [reason, setReason] = useState('')
  const [openedAt] = useState(() => formatDateTime())

  // 계열사 선택지 (삭제되지 않은 것만)
  const [subsidiaries, setSubsidiaries] = useState<Subsidiary[]>([])
  useEffect(() => {
    const controller = new AbortController()
    subsidiaryApi
      .list(currentCompany().schema, controller.signal)
      .then((r) => setSubsidiaries(r.items))
      // 못 불러오면 지금 값만 보인다
      .catch(() => undefined)
    return () => controller.abort()
  }, [])
  // 지금 연결된 계열사가 삭제된 것이면 목록에 없으므로 따로 보여 준다
  const currentMissing = user.subsidiaryId != null && !subsidiaries.some((s) => s.id === user.subsidiaryId)

  const set = <K extends keyof CompanyUser>(key: K, value: CompanyUser[K]) => setForm((f) => ({ ...f, [key]: value }))
  const changes: Change[] = keys.filter((k) => show(k, form) !== show(k, user)).map((k) => ({ field: t.labels[k], before: show(k, user), after: show(k, form), reset: () => {
    set(k, user[k])
    if (k === 'subsidiaryName') set('subsidiaryId', user.subsidiaryId)
  } }))

  return (
    <EditModal
      title={t.title(user.name)}
      description={t.description(user.email)}
      saveLabel="실행"
      changes={changes}
      onResetAll={() => setForm(user)}
      canSubmit={form.name.trim() !== '' && form.email.trim() !== ''}
      audit={makeAudit(t.action, openedAt)}
      ticket={ticket}
      onTicketChange={setTicket}
      reason={reason}
      onReasonChange={setReason}
      onClose={onClose}
      onSave={(_at, requester, readonly) => onSave(form, { ticket: ticket.trim(), requester, reason: reason.trim(), readonly })}
    >
      <div className="grid grid-cols-2 items-stretch gap-3.5">
        <FieldGroup title={`${t.groups.id} · ${t.idNote}`} className="col-span-2">
          <Field label="PK" readOnlyHint>
            {(id) => <TextInput id={id} readOnly value={user.pk} className="font-mono" />}
          </Field>
          <Field label={texts.user.list.fields.migrated} readOnlyHint>
            {(id) => <TextInput id={id} readOnly value={user.migrated ? 'Y' : 'N'} />}
          </Field>
        </FieldGroup>

        <FieldGroup title={t.groups.info} columns={1}>
          <Field label={t.labels.name} required>
            {(id) => <TextInput id={id} value={form.name} onChange={(e) => set('name', e.target.value)} />}
          </Field>
          <Field label={t.labels.email} required>
            {(id) => <TextInput id={id} type="email" value={form.email} onChange={(e) => set('email', e.target.value)} />}
          </Field>
          <Field label={t.labels.phone}>{(id) => <TextInput id={id} type="tel" value={form.phone} onChange={(e) => set('phone', e.target.value)} />}</Field>
        </FieldGroup>

        <FieldGroup title={t.groups.org} columns={1}>
          <Field label={t.labels.subsidiaryName}>
            {(id) => (
              <Select
                id={id}
                value={form.subsidiaryId ?? ''}
                onChange={(e) => {
                  const picked = subsidiaries.find((s) => String(s.id) === e.target.value)
                  if (picked) setForm((f) => ({ ...f, subsidiaryId: picked.id, subsidiaryName: picked.name }))
                }}
              >
                {user.subsidiaryId == null && <option value="">{t.none}</option>}
                {currentMissing && <option value={user.subsidiaryId ?? ''}>{user.subsidiaryName}</option>}
                {subsidiaries.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label={t.labels.empNo}>{(id) => <TextInput id={id} value={form.empNo} onChange={(e) => set('empNo', e.target.value)} />}</Field>
          <Field label={t.labels.dept}>{(id) => <TextInput id={id} value={form.dept} onChange={(e) => set('dept', e.target.value)} />}</Field>
          <Field label={t.labels.title}>{(id) => <TextInput id={id} value={form.title} onChange={(e) => set('title', e.target.value)} />}</Field>
        </FieldGroup>

        <FieldGroup title={`${t.groups.roles} · ${t.rolesNote}`} columns={1}>
          <CheckGroup label={t.groups.roles} options={roleOptions} value={form.roles} onChange={(next) => set('roles', next)} />
        </FieldGroup>

        <FieldGroup title={t.groups.status} columns={1}>
          <Field label={t.labels.active}>
            {(id) => (
              <Select id={id} value={String(form.active)} onChange={(e) => set('active', e.target.value === 'true')}>
                <option value="true">{t.activeOptions.true}</option>
                <option value="false">{t.activeOptions.false}</option>
              </Select>
            )}
          </Field>
        </FieldGroup>

        <FieldGroup title={`${t.groups.dates} · ${t.datesNote}`} className="col-span-2">
          {(['lastLogin', 'createdAt', 'joinedAt', 'updatedAt'] as const).map((k) => (
            <Field key={k} label={t.labels[k]} readOnlyHint={k === 'lastLogin'}>
              {(id) => <TextInput id={id} type="datetime-local" step={1} readOnly={k === 'lastLogin'} value={toInput(form[k])} onChange={(e) => set(k, fromInput(e.target.value))} className="tabular-nums" />}
            </Field>
          ))}
        </FieldGroup>

        <FieldGroup title={t.groups.desc} columns={1} className="col-span-2">
          <Textarea aria-label={t.groups.desc} rows={2} value={form.desc} onChange={(e) => set('desc', e.target.value)} />
        </FieldGroup>
      </div>
    </EditModal>
  )
}
