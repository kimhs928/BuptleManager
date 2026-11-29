import type { ReactNode } from 'react'
import { Card } from '../../components/ui'
import { useDocumentFiles } from '../../hooks/useDocumentFiles'
import { cn } from '../../lib/cn'
import type { FileCode } from '../../lib/contractApi'
import { formatDateTime } from '../../lib/date'
import { texts } from '../../texts'
import { DocumentSection } from './DocumentSection'

const t = texts.contract.documents.files

const when = (iso: string | null) => (iso ? formatDateTime(new Date(iso)) : '-')
const coded = (c: FileCode | null) => (c ? c.label : '-')
const badge = 'inline-flex rounded-full px-2 py-px text-[11px] font-semibold'
const th = 'whitespace-nowrap border-b border-line-soft bg-[#fafafb] px-3 py-2 text-left text-xs font-medium text-ink-4 first:pl-4 last:pr-4'
const td = 'border-t border-line-soft px-3 py-2.5 align-top first:pl-4 last:pr-4'

function FileName({ name, path }: { name: string; path: string }) {
  return (
    <span className="flex flex-col">
      <span className={cn('break-all', !name && 'text-ink-5')}>{name || '-'}</span>
      <code className={cn('break-all font-mono text-[11px] text-ink-4', !path && 'text-ink-5')}>{path || '-'}</code>
    </span>
  )
}

function Table({ columns, children }: { columns: string[]; children: ReactNode }) {
  return (
    <Card className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[13px]">
          <thead>
            <tr>
              {columns.map((label) => (
                <th key={label} scope="col" className={th}>
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>{children}</tbody>
        </table>
      </div>
    </Card>
  )
}

/** 계약의 첨부파일과 스캔본 등록 파일 (조회 전용) */
export function DocumentFiles({ schema, contractId }: { schema: string; contractId: string }) {
  const { files, loading, error } = useDocumentFiles(schema, contractId)
  const c = t.columns
  const state = (count: number, empty: string) => (loading ? t.loading : error ? t.error : count === 0 ? empty : null)

  return (
    <>
      <DocumentSection id="contract-attachments" title={t.attachments} count={loading || error ? undefined : files.attachments.length} message={state(files.attachments.length, t.noAttachments)} error={error}>
        <Table columns={[c.id, c.file, c.type, c.showRange, c.sendStatus, c.created, c.deleted]}>
          {files.attachments.map((a) => (
            <tr key={a.id} className={cn(a.deleted && 'opacity-60')}>
              <td className={cn(td, 'tabular-nums')}>{a.id}</td>
              <td className={cn(td, 'min-w-[260px]')}>
                <FileName name={a.name} path={a.path} />
              </td>
              <td className={td}>{coded(a.type)}</td>
              <td className={cn(td, 'whitespace-nowrap')}>{coded(a.showRange)}</td>
              <td className={cn(td, 'whitespace-nowrap')}>{coded(a.sendStatus)}</td>
              <td className={cn(td, 'whitespace-nowrap tabular-nums')}>
                {when(a.createdAt)}
                <span className="block text-xs text-ink-4">{a.creator || '-'}</span>
              </td>
              <td className={cn(td, 'whitespace-nowrap tabular-nums')}>
                {a.deleted ? (
                  <>
                    <span className={cn(badge, 'bg-danger-soft text-danger-ink')}>{t.deletedBadge}</span>
                    <span className="block text-xs text-ink-4">
                      {when(a.deletedAt)} · {a.deleter || '-'}
                    </span>
                  </>
                ) : (
                  '-'
                )}
              </td>
            </tr>
          ))}
        </Table>
      </DocumentSection>

      <DocumentSection id="contract-scans" title={t.scans} count={loading || error ? undefined : files.scans.length} message={state(files.scans.length, t.noScans)} error={error}>
        <Table columns={[c.id, c.file, c.created, c.state]}>
          {files.scans.map((s) => (
            <tr key={s.id} className={cn(s.current && 'bg-primary-soft', s.deleted && 'opacity-60')}>
              <td className={cn(td, 'tabular-nums')}>{s.id}</td>
              <td className={cn(td, 'min-w-[260px]')}>
                <FileName name={s.name} path={s.path} />
              </td>
              <td className={cn(td, 'whitespace-nowrap tabular-nums')}>{when(s.createdAt)}</td>
              <td className={td}>
                {s.current && <span className={cn(badge, 'bg-primary text-white')}>{t.current}</span>}
                {s.deleted && <span className={cn(badge, 'bg-danger-soft text-danger-ink')}>{t.deletedBadge}</span>}
                {!s.current && !s.deleted && <span className="text-xs text-ink-4">{t.previous}</span>}
              </td>
            </tr>
          ))}
        </Table>
      </DocumentSection>
    </>
  )
}
