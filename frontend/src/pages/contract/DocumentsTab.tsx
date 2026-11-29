import { Fragment } from 'react'
import { Card } from '../../components/ui'
import { useDocumentVersions } from '../../hooks/useDocumentVersions'
import { cn } from '../../lib/cn'
import type { DocumentCode, DocumentVersionApi } from '../../lib/contractApi'
import { formatDateTime } from '../../lib/date'
import { currentCompany } from '../../lib/selectedCompany'
import type { HistoryRow } from '../../mocks/contract'
import { texts } from '../../texts'
import { toVersionGroups } from './documentVersions'
import type { VersionRow } from './documentVersions'

const t = texts.contract.documents

const when = (iso: string | null) => (iso ? formatDateTime(new Date(iso)) : '-')
const coded = (c: DocumentCode | null) => (c ? `${c.label} (${c.code})` : '-')
const badge = 'inline-flex rounded-full px-2 py-px text-[11px] font-semibold'

const th = 'whitespace-nowrap border-b border-line-soft bg-[#fafafb] px-3 py-2 text-left text-xs font-medium text-ink-4'
const td = 'border-t border-line-soft px-3 py-2.5 align-top'

/** 한 칸에 '이름 값' 줄을 쌓는다 */
function Lines({ rows }: { rows: [string, string][] }) {
  return (
    <span className="flex flex-col gap-0.5">
      {rows.map(([k, v]) => (
        <span key={k} className="flex gap-2 whitespace-nowrap">
          <span className="w-[76px] shrink-0 text-[11px] leading-5 text-ink-4">{k}</span>
          <span className="tabular-nums">{v}</span>
        </span>
      ))}
    </span>
  )
}

/** 문서 한 행. 화면에 필요한 값과 원본 컬럼 값을 한 줄에 모두 보여 준다 */
function Row({ doc, label, actions, marks, child }: { doc: DocumentVersionApi; label: string; actions: HistoryRow[]; marks?: { changed: boolean; current: boolean }; child?: boolean }) {
  return (
    <tr className={cn(child && 'bg-[#fafafb]', marks?.current && 'bg-primary-soft', doc.deleted && 'opacity-60')}>
      <td className={cn(td, 'pl-4')}>
        <span className="flex flex-col items-start gap-1">
          <span className={cn('whitespace-nowrap font-bold tabular-nums', marks?.current && 'text-primary', child && 'text-xs font-medium text-ink-4')}>{label}</span>
          {marks?.current && <span className={cn(badge, 'bg-primary text-white')}>{t.current}</span>}
          {marks?.changed && <span className={cn(badge, 'whitespace-nowrap bg-warn-soft text-[#7a5800]')}>{t.changed}</span>}
          {doc.deleted && <span className={cn(badge, 'bg-danger-soft text-danger-ink')}>{t.deleted}</span>}
          {doc.hidden && <span className={cn(badge, 'bg-danger-soft text-danger-ink')}>{t.hidden}</span>}
        </span>
      </td>
      <td className={cn(td, 'min-w-[200px]')}>
        <span className="flex flex-col gap-0.5">
          {[
            [t.original, doc.fileName],
            [t.scan, doc.scanFileName],
          ].map(([k, v]) => (
            <span key={k} className="flex gap-2">
              <span className="w-8 shrink-0 text-[11px] leading-5 text-ink-4">{k}</span>
              <span className={cn('break-all', !v && 'text-ink-5')}>{v || '-'}</span>
            </span>
          ))}
          {doc.reviewTitle && <span className="break-words text-xs text-ink-3">{doc.reviewTitle}</span>}
        </span>
      </td>
      <td className={td}>
        <span className="flex flex-col gap-0.5">
          {actions.length === 0 && <span className="text-ink-5">-</span>}
          {actions.map((a) => (
            <span key={a.id} className="whitespace-nowrap">
              {a.action} <span className="text-xs text-ink-4">· {a.user}</span>
            </span>
          ))}
        </span>
      </td>
      <td className={td}>
        <Lines
          rows={[
            [t.columns.creator, doc.creator || '-'],
            ['create_time', when(doc.createdAt)],
            ['update_time', when(doc.updatedAt)],
            ['delete_time', when(doc.deletedAt)],
          ]}
        />
      </td>
      <td className={td}>
        <Lines
          rows={[
            ['status', coded(doc.status)],
            ['review_type', coded(doc.reviewType)],
            ['class', coded(doc.classification)],
            ['type', coded(doc.type)],
          ]}
        />
      </td>
      <td className={cn(td, 'pr-4')}>
        <Lines
          rows={[
            ['id', String(doc.id)],
            ['parent_id', doc.parentId === null ? '-' : String(doc.parentId)],
            ['group', doc.group === null ? '-' : String(doc.group)],
            ['isdeleted', String(doc.deleted)],
            ['ishide', String(doc.hidden)],
          ]}
        />
      </td>
    </tr>
  )
}

/** 계약 문서가 어떻게 바뀌어 왔는지 버전 순으로 보여 준다 (조회 전용) */
export function DocumentsTab({ contractId, history }: { contractId: string; history: HistoryRow[] }) {
  const schema = currentCompany().schema
  const { docs, loading, error } = useDocumentVersions(schema, contractId)
  const groups = loading ? [] : toVersionGroups(docs)
  // 히스토리의 doc_id 로 문서를 만든 · 바꾼 액션을 붙인다
  const actionsOf = (id: number) => history.filter((h) => h.extra.docId === String(id))

  if (loading || error || docs.length === 0) {
    return (
      <Card className="px-4 py-8">
        <p role={error ? 'alert' : 'status'} className="m-0 text-center text-[13px] text-ink-4">
          {loading ? t.loading : error ? t.error : t.empty}
        </p>
      </Card>
    )
  }

  const renderRows = (rows: VersionRow[]) =>
    rows.map((r) => (
      <Fragment key={r.doc.id}>
        <Row doc={r.doc} label={`v${r.no}`} actions={actionsOf(r.doc.id)} marks={{ changed: r.changed, current: r.current }} />
        {r.children.map((child) => (
          <Row key={child.id} doc={child} label={t.child} actions={actionsOf(child.id)} child />
        ))}
      </Fragment>
    ))

  return (
    <section aria-labelledby="contract-documents" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3 px-3">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 id="contract-documents" className="m-0 text-[13px] font-semibold">
            {t.title}
          </h2>
          <span className="text-xs text-ink-4">{t.total(docs.length)}</span>
        </div>
      </div>
      {groups.map((g) => (
        <Card key={String(g.group)} className="overflow-hidden">
          {groups.length > 1 && <div className="border-b border-line-soft bg-[#fafafb] px-4 py-2 text-xs font-semibold">{t.group(g.group)}</div>}
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[13px]">
              <thead>
                <tr>
                  {[t.columns.version, t.columns.file, t.columns.action, t.columns.time, t.columns.state, t.columns.ids].map((label) => (
                    <th key={label} scope="col" className={cn(th, 'first:pl-4 last:pr-4')}>
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>{renderRows(g.rows)}</tbody>
            </table>
          </div>
        </Card>
      ))}
    </section>
  )
}
