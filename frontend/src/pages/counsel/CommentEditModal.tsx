import { useState } from 'react'
import { EditModal, Field, FieldGroup, Select, Textarea, TextInput } from '../../components/ui'
import type { Change } from '../../components/ui'
import { formatDateTime } from '../../lib/date'
import type { CounselComment } from '../../mocks/counsel'
import type { Audit } from '../../lib/apiWrite'
import { texts } from '../../texts'
import { makeAudit } from '../contract/audit'

const t = texts.counsel.commentEdit

type Props = {
  counselId: string
  comment: CounselComment
  onClose: () => void
  onSave: (next: CounselComment, audit: Audit) => Promise<void>
}

/** 자문 코멘트 수정. 내용과 삭제 유무만 바꿀 수 있다 */
export function CommentEditModal({ counselId, comment, onClose, onSave }: Props) {
  const [deleted, setDeleted] = useState(comment.deleted)
  const [ticket, setTicket] = useState('')
  const [reason, setReason] = useState('')
  const [openedAt] = useState(() => formatDateTime())

  const deletedText = (v: boolean) => t.deletedOptions[String(v) as 'true' | 'false']
  const changes: Change[] = []
  if (deleted !== comment.deleted) changes.push({ field: t.fields.deleted, before: deletedText(comment.deleted), after: deletedText(deleted), reset: () => setDeleted(comment.deleted) })

  const resetAll = () => {
    setDeleted(comment.deleted)
  }

  const save = (_at: string, requester: string, readonly: Record<string, string>) => onSave({ ...comment, deleted }, { ticket: ticket.trim(), requester, reason: reason.trim(), readonly })

  return (
    <EditModal
      title={t.title}
      description={t.description(counselId)}
      saveLabel="실행"
      changes={changes}
      onResetAll={resetAll}
      audit={makeAudit(t.action, openedAt)}
      ticket={ticket}
      onTicketChange={setTicket}
      reason={reason}
      onReasonChange={setReason}
      onClose={onClose}
      onSave={save}
    >
      <FieldGroup title={t.groups.info}>
        <Field label={t.fields.author} readOnlyHint>
          {(id) => <TextInput id={id} readOnly value={comment.author} />}
        </Field>
        <Field label={t.fields.type} readOnlyHint>
          {(id) => <TextInput id={id} readOnly value={comment.type} />}
        </Field>
        <Field label={t.fields.at} readOnlyHint className="col-span-2">
          {(id) => <TextInput id={id} readOnly value={comment.at} />}
        </Field>
      </FieldGroup>

      <FieldGroup title={t.groups.comment} columns={1}>
        <Field label={t.fields.text} readOnlyHint hint={t.textLocked}>
          {(id) => <Textarea id={id} rows={4} readOnly value={comment.text} />}
        </Field>
      </FieldGroup>

      <FieldGroup title={t.groups.deleted}>
        <Field label={t.fields.deleted} required>
          {(id) => (
            <Select id={id} value={String(deleted)} onChange={(e) => setDeleted(e.target.value === 'true')}>
              <option value="false">{t.deletedOptions.false}</option>
              <option value="true">{t.deletedOptions.true}</option>
            </Select>
          )}
        </Field>
        <Field label={`${t.fields.updatedAt} · ${t.autoUpdate}`} readOnlyHint>
          {(id) => <TextInput id={id} readOnly value={comment.updatedAt} />}
        </Field>
      </FieldGroup>
    </EditModal>
  )
}
