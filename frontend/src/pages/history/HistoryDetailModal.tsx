import type { ReactNode } from 'react'
import { ViewModal } from '../../components/ui'
import { cn } from '../../lib/cn'
import { HISTORY_EMPTY } from './historyModel'
import type { HistoryDiffKind, HistoryRecord } from './historyModel'
import { texts } from '../../texts'
import { TypeChip } from './shared'

const t = texts.history.detail

const kindTone: Record<HistoryDiffKind, string> = {
  변경: 'border border-divider bg-[#f2f2f5] text-ink-2',
  추가: 'border border-success-line bg-success-soft text-success-ink',
  삭제: 'border border-danger-line bg-danger-soft text-danger-ink',
}

function Info({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-0.5', wide && 'col-span-2')}>
      <dt className="text-[11px] text-ink-4">{label}</dt>
      <dd className="m-0 break-words text-[13px] font-medium">{children}</dd>
    </div>
  )
}

/** 값이 없으면 "없음"으로 흐리게 보여 준다 */
function Value({ value }: { value: string }) {
  return value === HISTORY_EMPTY ? <span className="text-ink-5">{t.empty}</span> : <>{value}</>
}

type Props = {
  record: HistoryRecord
  onClose: () => void
}

/** 처리 내역 상세 (항목별 원래 데이터 · 수정한 데이터 · 전체 비교 · Zendesk 채팅 내역) */
export function HistoryDetailModal({ record, onClose }: Props) {
  const count = (kind: HistoryDiffKind) => record.diffs.filter((d) => d.kind === kind).length
  const changedLabels = new Set(record.diffs.map((d) => d.label))

  return (
    <ViewModal
      wide
      title={t.title}
      description={`${record.func} · ${record.type} · ${record.ticket || '-'}`}
      onClose={onClose}
    >
      <section aria-label={t.infoTitle} className="flex shrink-0 flex-col gap-2">
        <h3 className="m-0 text-xs font-semibold text-ink-3">{t.infoTitle}</h3>
        <dl className="m-0 grid grid-cols-2 gap-x-6 gap-y-3 rounded-xl border border-line bg-surface px-4 py-3.5 sm:grid-cols-3">
          <Info label={t.fields.ticket}>
            <span className="font-mono text-[12.5px]">{record.ticket}</span>
          </Info>
          <Info label={t.fields.at}>
            <span className="tabular-nums">{record.at}</span>
          </Info>
          <Info label={t.fields.user}>{record.user}</Info>
          <Info label={t.fields.customer}>{record.customerName}</Info>
          <Info label={t.fields.func}>{record.func}</Info>
          <Info label={t.fields.type}>
            <TypeChip type={record.type} />
          </Info>
          <Info label={t.fields.target} wide>
            {record.target}
          </Info>
          <Info label={t.fields.reason} wide>
            {record.reason}
          </Info>
        </dl>
      </section>

      <section aria-label={t.diffTitle(record.diffs.length)} className="shrink-0 overflow-hidden rounded-xl border border-line bg-surface">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b border-line-soft px-3.5 py-2.5">
          <h3 className="m-0 text-xs font-semibold">{t.diffTitle(record.diffs.length)}</h3>
          <span className="flex flex-wrap items-center gap-1.5 text-[11px] text-ink-3">
            {(['변경', '추가', '삭제'] as const).map((k) => (
              <span key={k} className={cn('inline-flex items-center gap-1 rounded-full px-2 py-px font-semibold', kindTone[k], count(k) === 0 && 'opacity-40')}>
                {t.kinds[k]} {count(k)}
              </span>
            ))}
          </span>
        </div>
        <div className="grid grid-cols-[170px_minmax(0,1fr)_minmax(0,1fr)_56px] gap-x-3 border-b border-line-soft bg-[#fafafb] px-3.5 py-[7px] text-[11px] font-medium text-ink-4">
          <span>{t.diffColumns.label}</span>
          <span>{t.diffColumns.before}</span>
          <span>{t.diffColumns.after}</span>
          <span>{t.diffColumns.kind}</span>
        </div>
        <ul className="m-0 list-none p-0">
          {record.diffs.map((d, i) => (
            <li key={d.label} className={cn('grid grid-cols-[170px_minmax(0,1fr)_minmax(0,1fr)_56px] items-start gap-x-3 px-3.5 py-2.5 text-[12.5px] leading-[1.5]', i > 0 && 'border-t border-line-soft')}>
              <span className="break-words font-medium text-ink-2">{d.label}</span>
              <span className={cn('break-words rounded-md px-2 py-1', d.before === HISTORY_EMPTY ? 'bg-[#f2f2f5]' : 'bg-danger-soft text-danger-ink')}>
                <Value value={d.before} />
              </span>
              <span className={cn('break-words rounded-md px-2 py-1 font-medium', d.after === HISTORY_EMPTY ? 'bg-[#f2f2f5] font-normal' : 'bg-success-soft text-success-ink')}>
                <Value value={d.after} />
              </span>
              <span className={cn('inline-flex h-5 items-center justify-center rounded-full px-1.5 text-[10.5px] font-semibold', kindTone[d.kind])}>{t.kinds[d.kind]}</span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-label={t.compareTitle} className="flex shrink-0 flex-col gap-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="m-0 text-xs font-semibold text-ink-3">{t.compareTitle}</h3>
          <span className="text-[11px] text-ink-4">{t.compareHint}</span>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {(['before', 'after'] as const).map((side) => (
            <div key={side} className="overflow-hidden rounded-xl border border-line bg-surface">
              <div className={cn('border-b border-line-soft px-3.5 py-2 text-xs font-semibold', side === 'before' ? 'bg-danger-soft text-danger-ink' : 'bg-success-soft text-success-ink')}>
                {side === 'before' ? t.compareBefore : t.compareAfter}
              </div>
              <dl className="m-0 flex flex-col">
                {record.keep.map((f) => (
                  <div key={f.label} className="grid grid-cols-[130px_minmax(0,1fr)] gap-x-3 border-t border-line-soft px-3.5 py-2 text-[12.5px] first:border-t-0">
                    <dt className="text-ink-4">{f.label}</dt>
                    <dd className="m-0 break-words text-ink-2">{f.value}</dd>
                  </div>
                ))}
                {record.diffs.map((d) => {
                  const value = side === 'before' ? d.before : d.after
                  return (
                    <div
                      key={d.label}
                      className={cn(
                        'grid grid-cols-[130px_minmax(0,1fr)] gap-x-3 border-t border-line-soft px-3.5 py-2 text-[12.5px] first:border-t-0',
                        side === 'before' ? 'bg-danger-soft/50' : 'bg-success-soft/50',
                      )}
                    >
                      <dt className="font-medium text-ink-2">{d.label}</dt>
                      <dd className={cn('m-0 break-words font-medium', side === 'before' ? 'text-danger-ink' : 'text-success-ink')}>
                        <Value value={value} />
                      </dd>
                    </div>
                  )
                })}
              </dl>
            </div>
          ))}
        </div>
        <span className="sr-only">{[...changedLabels].join(', ')}</span>
      </section>

      <section aria-label={t.chatTitle} className="mt-4 flex shrink-0 flex-col gap-2 border-t border-line-soft pt-6">
        <h3 className="m-0 text-xs font-semibold text-ink-3">{t.chatTitle}</h3>
        <p className="m-0 rounded-xl border border-line bg-surface px-4 py-3.5 text-[13px] text-ink-4">
          {record.zendeskId ? `${t.zendesk.id} ${record.zendeskId} · ` : ''}
          {t.chatNotConnected}
        </p>
      </section>
    </ViewModal>
  )
}
