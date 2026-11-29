import type { ReactNode } from 'react'
import { Card } from '../../components/ui'
import { cn } from '../../lib/cn'
import type { CounselAttachmentApi, CounselBasicExtraApi, CounselOpinionApi } from '../../lib/counselApi'
import { formatDateTime } from '../../lib/date'
import { texts } from '../../texts'
import { DocumentSection } from '../contract/DocumentSection'

const t = texts.counsel.extra

const when = (iso: string | null) => (iso ? formatDateTime(new Date(iso)) : '-')
const badge = 'inline-flex rounded-full px-2 py-px text-[11px] font-semibold'
const th = 'whitespace-nowrap border-b border-line-soft bg-[#fafafb] px-3 py-2 text-left text-xs font-medium text-ink-4 first:pl-4 last:pr-4'
const td = 'border-t border-line-soft px-3 py-2.5 align-top first:pl-4 last:pr-4'

const deletedBadge = <span className={cn(badge, 'bg-danger-soft text-danger-ink')}>{t.deleted}</span>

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

/** 문서 탭: 자문 첨부파일 (조회 전용). 계약의 첨부파일 표와 같은 모양 */
export function CounselDocumentsTab({ files }: { files: CounselAttachmentApi[] }) {
  const c = t.attachmentColumns
  return (
    <DocumentSection id="counsel-attachments" title={t.attachments} count={files.length} message={files.length === 0 ? t.noAttachments : null}>
      <Table columns={[c.id, c.file, c.status, c.link, c.created, c.deleted]}>
        {files.map((f) => (
          <tr key={f.id} className={cn(f.deleted && 'opacity-60')}>
            <td className={cn(td, 'tabular-nums')}>{f.id}</td>
            <td className={cn(td, 'min-w-[260px]')}>
              <span className="flex flex-col">
                <span className="break-all">{f.name || '-'}</span>
                <code className="break-all font-mono text-[11px] text-ink-4">{f.path || '-'}</code>
              </span>
            </td>
            <td className={cn(td, 'whitespace-nowrap')}>{f.status || '-'}</td>
            <td className={td}>{f.link || '-'}</td>
            <td className={cn(td, 'whitespace-nowrap tabular-nums')}>
              {when(f.createdAt)}
              <span className="block text-xs text-ink-4">{f.creator || '-'}</span>
            </td>
            <td className={td}>{f.deleted ? deletedBadge : '-'}</td>
          </tr>
        ))}
      </Table>
    </DocumentSection>
  )
}

/** 코멘트 탭 아래: 회람 의견과 외부변호사 의견 (조회 전용) */
export function CounselOpinions({ opinions }: { opinions: CounselOpinionApi }) {
  const c = t.circulationColumns
  const { circulations, externalLawyers } = opinions
  return (
    <>
      <DocumentSection id="counsel-circulations" title={t.circulations} count={circulations.length} message={circulations.length === 0 ? t.noCirculations : null}>
        <Table columns={[c.name, c.status, c.requestComment, c.comment, c.requester, c.dates]}>
          {circulations.map((r) => (
            <tr key={r.id} className={cn((r.deleted || !r.active) && 'opacity-60')}>
              <td className={cn(td, 'whitespace-nowrap')}>{r.name || '-'}</td>
              <td className={cn(td, 'whitespace-nowrap')}>
                {r.status}
                {!r.active && <span className="block text-xs text-ink-4">{t.inactive}</span>}
                {r.deleted && <span className="block">{deletedBadge}</span>}
              </td>
              <td className={cn(td, 'min-w-[180px] whitespace-pre-wrap break-words')}>{r.requestComment || '-'}</td>
              <td className={cn(td, 'min-w-[180px] whitespace-pre-wrap break-words')}>{r.comment || '-'}</td>
              <td className={cn(td, 'whitespace-nowrap')}>{r.requester || '-'}</td>
              <td className={cn(td, 'whitespace-nowrap tabular-nums')}>
                {when(r.createdAt)}
                <span className="block text-xs text-ink-4">{when(r.updatedAt)}</span>
              </td>
            </tr>
          ))}
        </Table>
      </DocumentSection>

      <DocumentSection id="counsel-lawyers" title={t.lawyers} count={externalLawyers.length} message={externalLawyers.length === 0 ? t.noLawyers : null}>
        <Card className="px-5 py-1">
          {externalLawyers.map((l) => (
            <div key={l.id} className={cn('flex flex-col gap-2 border-b border-line-soft py-3.5 text-[13px] last:border-b-0', l.deleted && 'opacity-60')}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{l.name || '-'}</span>
                <span className="text-xs text-ink-4">
                  {t.requestedBy(l.requester || '-')} · {when(l.createdAt)}
                </span>
                {l.deleted && deletedBadge}
              </div>
              <p className="m-0 whitespace-pre-wrap break-words">
                <span className="mr-2 text-xs text-ink-4">{t.requestComment}</span>
                {l.requestComment || '-'}
              </p>
              {l.comments.map((m) => (
                <p key={m.id} className={cn('m-0 whitespace-pre-wrap break-words rounded-lg bg-[#f2f2f5] px-3 py-2', m.deleted && 'opacity-60')}>
                  <span className="mr-2 text-xs font-semibold">{m.author || '-'}</span>
                  {m.comment}
                  <span className="ml-2 text-xs text-ink-4">{when(m.createdAt)}</span>
                </p>
              ))}
            </div>
          ))}
        </Card>
      </DocumentSection>
    </>
  )
}

/** 기본 정보 탭 아래: 계열사 · 일자, 연관 사건, 태그, 비용 (조회 전용) */
export function CounselExtraInfo({ extra }: { extra: CounselBasicExtraApi }) {
  const f = t.fields
  const rows: [string, string][] = [
    [f.subsidiary, extra.subsidiaryName || '-'],
    [f.language, extra.language || '-'],
    [f.detailType, extra.detailType || '-'],
    [f.dueAt, when(extra.dueAt)],
    [f.closedAt, when(extra.closedAt)],
    [f.tags, extra.tags.join(', ') || '-'],
  ]
  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="counsel-extra" className="flex flex-col gap-2">
        <h2 id="counsel-extra" className="m-0 px-3 text-[13px] font-semibold">
          {t.title}
        </h2>
        <Card className="px-5 py-1">
          <dl className="m-0 grid grid-cols-1 gap-x-8 sm:grid-cols-2">
            {rows.map(([label, value]) => (
              <div key={label} className="flex items-center justify-between gap-4 border-b border-line-soft py-2.5 text-[13px]">
                <dt className="shrink-0 text-ink-3">{label}</dt>
                <dd className="m-0 text-right font-medium tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </section>

      <DocumentSection id="counsel-related" title={t.related} count={extra.relatedCases.length} message={extra.relatedCases.length === 0 ? t.noRelated : null}>
        <Table columns={[t.relatedColumns.type, t.relatedColumns.id, t.relatedColumns.name]}>
          {extra.relatedCases.map((r) => (
            <tr key={`${r.type}-${r.caseId}`}>
              <td className={td}>{r.type}</td>
              <td className={cn(td, 'font-mono text-xs')}>{r.caseId}</td>
              <td className={td}>{r.name || '-'}</td>
            </tr>
          ))}
        </Table>
      </DocumentSection>

      <DocumentSection id="counsel-costs" title={t.costs} count={extra.costs.length} message={extra.costs.length === 0 ? t.noCosts : null}>
        <Table columns={[t.costColumns.item, t.costColumns.amount, t.costColumns.paidAt, t.costColumns.creator, t.costColumns.deleted]}>
          {extra.costs.map((c) => (
            <tr key={c.id} className={cn(c.deleted && 'opacity-60')}>
              <td className={td}>{c.item || '-'}</td>
              <td className={cn(td, 'tabular-nums')}>{c.amount.toLocaleString('ko-KR')}</td>
              <td className={cn(td, 'whitespace-nowrap tabular-nums')}>{when(c.paymentDate)}</td>
              <td className={td}>{c.creator || '-'}</td>
              <td className={td}>{c.deleted ? deletedBadge : '-'}</td>
            </tr>
          ))}
        </Table>
      </DocumentSection>
    </div>
  )
}
