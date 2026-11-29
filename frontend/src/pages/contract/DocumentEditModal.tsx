import { useState } from 'react'
import { EditModal, Field, FieldGroup, TextInput } from '../../components/ui'
import type { Change } from '../../components/ui'
import type { Audit } from '../../lib/apiWrite'
import type { DocumentVersionApi } from '../../lib/contractApi'
import { formatDateTime } from '../../lib/date'
import { currentCompany } from '../../lib/selectedCompany'
import { texts } from '../../texts'
import { makeAudit } from './audit'

const t = texts.contract.documents.edit
const keys = ['fileName', 'fileObj', 'scanFileName', 'scanFileObj'] as const
type Key = (typeof keys)[number]
export type DocumentChange = Partial<Record<Key, string>>

const when = (iso: string | null) => (iso ? formatDateTime(new Date(iso)) : '-')

type Props = {
  doc: DocumentVersionApi
  onClose: () => void
  onSave: (change: DocumentChange, audit: Audit) => Promise<void>
}

/** 계약 문서의 파일 이름 · 저장 경로 수정. 나머지는 조회만 한다 */
export function DocumentEditModal({ doc, onClose, onSave }: Props) {
  const initial = (): Record<Key, string> => ({ fileName: doc.fileName, fileObj: doc.fileObj, scanFileName: doc.scanFileName, scanFileObj: doc.scanFileObj })
  const [form, setForm] = useState(initial)
  const [ticket, setTicket] = useState('')
  const [reason, setReason] = useState('')
  const [openedAt] = useState(() => formatDateTime())

  const changed = keys.filter((k) => form[k] !== doc[k])
  const changes: Change[] = changed.map((k) => ({ field: t.fields[k], before: doc[k] || '-', after: form[k] || '-', reset: () => setForm((v) => ({ ...v, [k]: doc[k] })) }))
  const coded = (c: DocumentVersionApi['status']) => (c ? `${c.label} (${c.code})` : '-')
  const readOnly: [string, string][] = [
    ['id', String(doc.id)],
    ['status', coded(doc.status)],
    ['review_type', coded(doc.reviewType)],
    ['classification', coded(doc.classification)],
    ['type', coded(doc.type)],
    [t.creator, doc.creator || '-'],
    ['create_time', when(doc.createdAt)],
    ['update_time', when(doc.updatedAt)],
  ]

  return (
    <EditModal
      title={t.title(doc.id)}
      description={t.description}
      saveLabel={t.save}
      changes={changes}
      onResetAll={() => setForm(initial())}
      audit={makeAudit(t.action, openedAt)}
      ticket={ticket}
      onTicketChange={setTicket}
      reason={reason}
      onReasonChange={setReason}
      onClose={onClose}
      onSave={(_at, requester, readonly) =>
        onSave(Object.fromEntries(changed.map((k) => [k, form[k].trim()])) as DocumentChange, { ticket: ticket.trim(), requester, reason: reason.trim(), readonly })
      }
    >
      <FieldGroup title={t.groups.info}>
        {readOnly.map(([label, value]) => (
          <Field key={label} label={label} readOnlyHint>
            {(id) => <TextInput id={id} readOnly value={value} />}
          </Field>
        ))}
      </FieldGroup>
      <FieldGroup title={t.groups.edit}>
        {keys.map((k) => (
          <Field key={k} label={t.fields[k]} hint={k.endsWith('Obj') ? t.pathHint(currentCompany().schema) : undefined} className="col-span-2">
            {(id) => <TextInput id={id} value={form[k]} maxLength={k.endsWith('Obj') ? 500 : 200} onChange={(e) => setForm((v) => ({ ...v, [k]: e.target.value }))} />}
          </Field>
        ))}
      </FieldGroup>
    </EditModal>
  )
}
