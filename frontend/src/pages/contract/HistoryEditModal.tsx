import { useState } from 'react'
import { EditModal, Field, FieldGroup, RichTextEditor, Select, TextInput } from '../../components/ui'
import type { Change } from '../../components/ui'
import { formatDateTime } from '../../lib/date'
import { htmlToPlain } from '../../lib/safeHtml'
import type { HistoryRow } from '../../mocks/contract'
import { texts } from '../../texts'
import { makeAudit } from './audit'
import type { Audit } from '../../lib/apiWrite'
import type { DocumentVersionApi } from '../../lib/contractApi'

const t = texts.contract.historyEdit

type Props = {
  row: HistoryRow
  /** 선택할 수 있는 액션 유저 (계약 참여 유저) */
  users: string[]
  /** 이 계약의 문서. doc_id 를 바꿀 때 파일 이름을 확인한다 */
  docs: DocumentVersionApi[]
  docsLoading: boolean
  onClose: () => void
  onSave: (next: HistoryRow, audit: Audit) => void | Promise<void>
}

/** 히스토리 액션 수정 */
export function HistoryEditModal({ row, users, docs, docsLoading, onClose, onSave }: Props) {
  const [user, setUser] = useState(row.user)
  const [at, setAt] = useState(row.at.replace(' ', 'T'))
  const [deleted, setDeleted] = useState<'Y' | 'N'>(row.deleted ? 'Y' : 'N')
  const [comment, setComment] = useState(row.comment)
  const originalDocId = row.extra.docId ?? ''
  const [docId, setDocId] = useState(originalDocId)
  const docChanged = originalDocId !== '' && docId.trim() !== originalDocId
  const doc = docs.find((d) => String(d.id) === docId.trim())
  const [ticket, setTicket] = useState('')
  const [reason, setReason] = useState('')
  const [openedAt] = useState(() => formatDateTime())

  const f = t.fields
  const changes: Change[] = []
  if (user !== row.user) changes.push({ field: f.user, before: row.user, after: user, reset: () => setUser(row.user) })
  if (at && at.replace('T', ' ') !== row.at) changes.push({ field: f.at, before: row.at, after: at.replace('T', ' '), reset: () => setAt(row.at.replace(' ', 'T')) })
  if ((deleted === 'Y') !== row.deleted) changes.push({ field: f.deleted, before: row.deleted ? 'Y' : 'N', after: deleted, reset: () => setDeleted(row.deleted ? 'Y' : 'N') })
  if (comment !== row.comment) changes.push({ field: f.comment, before: htmlToPlain(row.comment), after: htmlToPlain(comment) || t.emptyComment, reset: () => setComment(row.comment) })

  if (docChanged) changes.push({ field: f.docId, before: originalDocId, after: docId.trim() || '-', reset: () => setDocId(originalDocId) })

  const resetAll = () => {
    setDocId(originalDocId)
    setUser(row.user)
    setAt(row.at.replace(' ', 'T'))
    setDeleted(row.deleted ? 'Y' : 'N')
    setComment(row.comment)
  }

  const userOptions = users.includes(row.user) ? users : [row.user, ...users]

  return (
    <EditModal
      title={t.title}
      description={t.description}
      saveLabel="실행"
      changes={changes}
      onResetAll={resetAll}
      // 바꾸는 doc_id 는 이 계약의 문서로 확인돼야 저장할 수 있다
      canSubmit={at !== '' && (!docChanged || !!doc)}
      audit={makeAudit(t.action, openedAt)}
      ticket={ticket}
      onTicketChange={setTicket}
      reason={reason}
      onReasonChange={setReason}
      onClose={onClose}
      onSave={(_at, requester, readonly) => onSave({ ...row, user, at: at.replace('T', ' '), deleted: deleted === 'Y', comment, extra: docChanged ? { ...row.extra, docId: docId.trim() } : row.extra }, { ticket: ticket.trim(), requester, reason: reason.trim(), readonly })}
    >
      <FieldGroup title={t.groups.info}>
        <Field label={f.type} readOnlyHint>
          {(id) => <TextInput id={id} readOnly value={row.action} />}
        </Field>
        <Field label={f.move} readOnlyHint>
          {(id) => <TextInput id={id} readOnly value={`${row.from} → ${row.to}`} />}
        </Field>
      </FieldGroup>

      <FieldGroup title={t.groups.edit}>
        <Field label={f.user} hint={t.userHint}>
          {(id) => (
            <Select id={id} value={user} onChange={(e) => setUser(e.target.value)}>
              {userOptions.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label={f.at}>{(id) => <TextInput id={id} type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} />}</Field>
        <Field label={f.deleted}>
          {(id) => (
            <Select id={id} value={deleted} onChange={(e) => setDeleted(e.target.value as 'Y' | 'N')}>
              <option value="N">{t.deletedOptions.N}</option>
              <option value="Y">{t.deletedOptions.Y}</option>
            </Select>
          )}
        </Field>
        {originalDocId !== '' && (
          <Field label={f.docId} hint={t.docHint} className="col-span-2">
            {(id) => (
              <span className="flex flex-col gap-1.5">
                <TextInput id={id} inputMode="numeric" value={docId} onChange={(e) => setDocId(e.target.value.replace(/[^0-9]/g, ''))} />
                {docsLoading ? (
                  <span role="status" className="text-xs text-ink-4">{t.docLoading}</span>
                ) : doc ? (
                  <span role="status" className="flex flex-col gap-0.5 rounded-lg bg-[#f2f2f5] px-3 py-2 text-xs">
                    <span className="break-all">
                      <span className="text-ink-4">file_name</span> {doc.fileName || '-'}
                    </span>
                    <span className="break-all">
                      <span className="text-ink-4">scanfile_name</span> {doc.scanFileName || '-'}
                    </span>
                    {doc.deleted && <span className="text-danger-ink">{texts.contract.documents.deleted}</span>}
                  </span>
                ) : (
                  <span role="alert" className="text-xs text-danger-ink">{t.docNotFound}</span>
                )}
              </span>
            )}
          </Field>
        )}
        <Field label={f.comment} className="col-span-2">
          {(id) => <RichTextEditor id={id} value={comment} onChange={setComment} />}
        </Field>
      </FieldGroup>
    </EditModal>
  )
}
