import { useEffect, useState } from 'react'
import { EditIcon } from '../../components/icons'
import { Alert, Button, Card, EditModal, Field, FieldGroup, TextInput } from '../../components/ui'
import type { Change } from '../../components/ui'
import { formatDateTime } from '../../lib/date'
import { subsidiaryApi } from '../../lib/subsidiaryApi'
import type { Subsidiary, SubsidiaryFields } from '../../lib/subsidiaryApi'
import { MOCK_ACCOUNT } from '../../mocks/auth'
import type { CompanyDetail } from '../../mocks/companyDetail'
import { texts } from '../../texts'
import type { Audit } from '../../lib/apiWrite'

const t = texts.company.subsidiary

const editable: (keyof SubsidiaryFields)[] = ['name', 'corporationName', 'subsidiaryCode', 'ceoName', 'bizRegnum', 'address']
const maxLength: Record<keyof SubsidiaryFields, number> = { name: 100, corporationName: 100, subsidiaryCode: 50, ceoName: 50, bizRegnum: 100, address: 200 }

const showTime = (iso: string | null) => (iso ? formatDateTime(new Date(iso)) : '-')

type State = { schema: string; items: Subsidiary[]; error: boolean }

/** 고객사의 계열사 정보 (조회 · 수정) */
export function SubsidiarySection({ company }: { company: CompanyDetail }) {
  const [state, setState] = useState<State>({ schema: '', items: [], error: false })
  const [editing, setEditing] = useState<Subsidiary | null>(null)
  const [toast, setToast] = useState('')
  const schema = company.schema

  useEffect(() => {
    const controller = new AbortController()
    subsidiaryApi
      .list(schema, controller.signal)
      .then((r) => setState({ schema, items: r.items, error: false }))
      .catch((e: unknown) => {
        if (e instanceof DOMException && e.name === 'AbortError') return
        setState({ schema, items: [], error: true })
      })
    return () => controller.abort()
  }, [schema])

  const loading = state.schema !== schema
  const items = loading ? [] : state.items

  const save = async (next: SubsidiaryFields, applyToUsers: boolean, audit: Audit) => {
    if (!editing) return
    const body: Partial<SubsidiaryFields> & { applyToUsers?: boolean; audit: Audit } = { applyToUsers, audit }
    for (const k of editable) if (next[k].trim() !== editing[k]) body[k] = next[k].trim()
    const res = await subsidiaryApi.update(schema, editing.id, body)
    setState((prev) => ({ ...prev, items: prev.items.map((s) => (s.id === res.item.id ? res.item : s)) }))
    setEditing(null)
    setToast(t.saved(res.item.name, audit.ticket))
  }

  return (
    <section aria-labelledby="company-subsidiary" className="mt-6 flex flex-col gap-1.5">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-3">
        <h2 id="company-subsidiary" className="m-0 text-[13px] font-semibold">
          {t.title}
        </h2>
        {items.length > 0 && <span className="text-xs text-ink-4">{t.total(items.length)}</span>}
      </div>
      {toast && (
        <div role="status" className="rounded-xl border border-success-line bg-success-soft px-3.5 py-2.5 text-[13px] text-success-ink">
          {toast}
        </div>
      )}

      {loading || state.error || items.length === 0 ? (
        <Card className="px-4 py-6">
          <p role={state.error ? 'alert' : 'status'} className="m-0 text-center text-[13px] text-ink-4">
            {loading ? t.loading : state.error ? t.error : t.empty}
          </p>
        </Card>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {items.map((s) => (
            <li key={s.id}>
              <Card className="overflow-hidden">
                <div className="flex items-center justify-between gap-3 border-b border-line-soft px-4 py-2.5">
                  <span className="flex min-w-0 items-baseline gap-2">
                    <span className="truncate text-sm font-semibold">{s.name || '-'}</span>
                    <code className="rounded-md bg-[#ebebf0] px-2 py-0.5 font-mono text-[11.5px] text-ink-3">ID {s.id}</code>
                  </span>
                  <Button size="sm" icon={<EditIcon size={13} />} aria-label={`${s.name} ${t.edit}`} onClick={() => setEditing(s)}>
                    {t.edit}
                  </Button>
                </div>
                <dl className="m-0 grid grid-cols-1 gap-x-14 px-4 sm:grid-cols-2">
                  {(
                    [
                      [t.fields.name, s.name],
                      [t.fields.corporationName, s.corporationName],
                      [t.fields.subsidiaryCode, s.subsidiaryCode],
                      [t.fields.ceoName, s.ceoName],
                      [t.fields.bizRegnum, s.bizRegnum],
                      [t.fields.address, s.address],
                      [t.fields.createdAt, showTime(s.createdAt)],
                      [t.fields.updatedAt, showTime(s.updatedAt)],
                    ] as const
                  ).map(([label, value]) => (
                    <div key={label} className="flex min-h-[40px] items-center justify-between gap-4 border-b border-line-soft">
                      <dt className="shrink-0 text-[13px] font-medium text-ink-2">{label}</dt>
                      <dd className="m-0 break-all text-right text-[13px] font-medium tabular-nums text-ink">{value || '-'}</dd>
                    </div>
                  ))}
                </dl>
              </Card>
            </li>
          ))}
        </ul>
      )}

      {editing && <SubsidiaryEditModal key={editing.id} company={company} subsidiary={editing} onClose={() => setEditing(null)} onSave={save} />}
    </section>
  )
}

type ModalProps = {
  company: CompanyDetail
  subsidiary: Subsidiary
  onClose: () => void
  onSave: (next: SubsidiaryFields, applyToUsers: boolean, audit: Audit) => void | Promise<void>
}

function SubsidiaryEditModal({ company, subsidiary, onClose, onSave }: ModalProps) {
  const [form, setForm] = useState<SubsidiaryFields>(subsidiary)
  const [ticket, setTicket] = useState('')
  const [applyToUsers, setApplyToUsers] = useState(false)
  const [reason, setReason] = useState('')
  const [openedAt] = useState(() => formatDateTime())

  const set = (key: keyof SubsidiaryFields, value: string) => setForm((f) => ({ ...f, [key]: value }))
  const changes: Change[] = editable
    .filter((k) => form[k].trim() !== subsidiary[k])
    .map((k) => ({ field: t.fields[k], before: subsidiary[k] || '-', after: form[k].trim() || '-', reset: () => set(k, subsidiary[k]) }))
  // 값을 바꾸지 않고 일괄 적용만 해도 저장할 수 있다
  if (applyToUsers) changes.push({ field: t.applyToUsers, before: '-', after: t.applyOn, reset: () => setApplyToUsers(false) })

  return (
    <EditModal
      title={t.editTitle(subsidiary.name)}
      saveLabel="실행"
      changes={changes}
      onResetAll={() => {
        setForm(subsidiary)
        setApplyToUsers(false)
      }}
      canSubmit={form.name.trim() !== ''}
      audit={{ actor: `${MOCK_ACCOUNT.name} (${MOCK_ACCOUNT.role})`, at: openedAt, company: `${company.name} · ${company.schema}`, action: t.action }}
      ticket={ticket}
      onTicketChange={setTicket}
      reason={reason}
      onReasonChange={setReason}
      onClose={onClose}
      onSave={(_at, requester, readonly) => onSave(form, applyToUsers, { ticket: ticket.trim(), requester, reason: reason.trim(), readonly })}
    >
      <FieldGroup title={t.title}>
        <Alert tone="warn" className="col-span-2">
          {t.codeWarning}
        </Alert>
        <Field label="ID" readOnlyHint>
          {(id) => <TextInput id={id} readOnly value={subsidiary.id} />}
        </Field>
        {editable.map((k) => (
          <Field key={k} label={t.fields[k]} required={k === 'name'} className={k === 'address' ? 'col-span-2' : undefined}>
            {(id) => <TextInput id={id} maxLength={maxLength[k]} value={form[k]} onChange={(e) => set(k, e.target.value)} />}
          </Field>
        ))}
        <label className="col-span-2 flex cursor-pointer select-none items-start gap-2 rounded-ctl border border-line-strong px-3 py-2.5">
          <input type="checkbox" checked={applyToUsers} onChange={(e) => setApplyToUsers(e.target.checked)} className="m-0 mt-0.5 size-[15px] shrink-0 accent-primary" />
          <span className="flex flex-col gap-0.5">
            <span className="text-[13px] font-medium">{t.applyToUsers}</span>
            <span className="text-xs text-ink-4">{t.applyHint}</span>
          </span>
        </label>
        <Field label={t.fields.createdAt} readOnlyHint>
          {(id) => <TextInput id={id} readOnly value={showTime(subsidiary.createdAt)} />}
        </Field>
        <Field label={t.fields.updatedAt} readOnlyHint>
          {(id) => <TextInput id={id} readOnly value={showTime(subsidiary.updatedAt)} />}
        </Field>
      </FieldGroup>
    </EditModal>
  )
}
