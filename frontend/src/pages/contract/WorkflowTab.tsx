import { useState } from 'react'
import { CheckIcon, ChevronRightIcon, CopyIcon, EditIcon } from '../../components/icons'
import { Button, RichText } from '../../components/ui'
import { cn } from '../../lib/cn'
import { looksLikeHtml } from '../../lib/safeHtml'
import type { GuideStage, HistoryRow, Workflow, WorkflowUser } from '../../mocks/contract'
import { texts } from '../../texts'
import { orderedAttrs } from './contractAdapter'
import { WorkflowEditModal } from './WorkflowEditModal'
import type { Audit } from '../../lib/apiWrite'

const t = texts.contract.workflow

type Props = {
  workflow: Workflow
  guide: GuideStage[]
  users: WorkflowUser[]
  history: HistoryRow[]
  onSave: (next: Workflow, changeCount: number, audit: Audit) => void | Promise<void>
}

/** '있음'을 뜻하는 설정 값. 회색 대신 붉은색으로 눈에 띄게 보여 준다 */
const PRESENT_VALUES = new Set(['필요', 'on', '첨부 파일 있음', '허용'])

type StageState = 'done' | 'current' | 'pending'

const stageTone: Record<StageState, { card: string; no: string; badge: string }> = {
  done: { card: 'border border-line-strong bg-bg text-ink shadow-card', no: 'bg-line text-ink-2', badge: 'border border-line bg-[#f2f2f5] text-ink-2' },
  current: { card: 'border-2 border-[#e5a800] bg-[#fff8db] text-ink shadow-[0_0_0_4px_rgba(254,198,1,0.18)]', no: 'bg-[#fec601] text-[#3a2e00]', badge: 'bg-[#fec601] text-[#3a2e00]' },
  pending: { card: 'border border-dashed border-line-strong bg-surface text-ink-3 shadow-card', no: 'bg-[#f2f2f5] text-ink-4', badge: 'bg-[#f2f2f5] text-ink-4' },
}

/** rev_num 값과 복사 버튼 */
function RevValue({ rev }: { rev: string }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(rev)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      // 클립보드 권한이 없으면 복사하지 못한다
    }
  }
  return (
    <>
      <code className="min-w-0 break-all rounded-[5px] bg-[#ebebf0] px-1.5 py-px font-mono text-[11.5px] text-ink-2">{rev}</code>
      <button
        type="button"
        onClick={() => void copy()}
        aria-label={t.copy}
        title={t.copy}
        className="ml-2 inline-flex h-6 shrink-0 items-center gap-1 rounded-md border border-line-strong bg-surface px-2 text-xs font-medium text-ink-2 hover:bg-hover"
      >
        {copied ? <CheckIcon size={12} /> : <CopyIcon size={12} />}
        <span aria-live="polite">{copied ? t.copied : t.copy}</span>
      </button>
    </>
  )
}

/** 계약 워크플로우 (계약 형태 · 프로세스 가이드) */
export function WorkflowTab({ workflow, guide, users, history, onSave }: Props) {
  const [editing, setEditing] = useState(false)

  // 현재 단계 = 가장 최근 액션이 도착한 단계
  const latest = [...history].sort((a, b) => (a.at < b.at ? -1 : 1)).at(-1)
  const currentIndex = guide.findIndex((g) => g.name === latest?.to || g.substages?.includes(latest?.to ?? ''))

  return (
    <section aria-labelledby="workflow-title" className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-3 px-3">
        <h2 id="workflow-title" className="m-0 text-[13px] font-semibold">
          {t.title}
        </h2>
        <Button icon={<EditIcon size={14} />} onClick={() => setEditing(true)} className="h-9 rounded-ctl px-[18px] font-semibold">
          {t.edit}
        </Button>
      </div>

      <div className="flex flex-col gap-[22px] rounded-card border border-line bg-surface px-[22px] py-5 shadow-card">
        <div className="flex flex-col gap-2.5">
          <h3 className="m-0 text-[13px] font-semibold">{t.shapeTitle}</h3>
          <dl className="m-0 grid grid-cols-[repeat(auto-fill,minmax(min(100%,340px),1fr))] gap-px overflow-hidden rounded-xl border border-line-soft bg-line-soft shadow-card">
            {[
              { label: texts.contract.workflowEdit.fields.name, value: <span className="text-[13px] font-medium">{workflow.name}</span>, wide: false },
              { label: texts.contract.workflowEdit.fields.rev, value: <RevValue rev={workflow.rev} />, wide: true },
            ].map((r) => (
              <div key={r.label} className={cn('grid grid-cols-[148px_minmax(0,1fr)] bg-surface', r.wide && 'min-[760px]:col-span-2')}>
                <dt className="flex items-center bg-[#fafafb] px-3.5 py-2.5 text-[12.5px] font-medium text-ink-3">{r.label}</dt>
                <dd className="m-0 flex flex-wrap items-center gap-1 px-3 py-2">{r.value}</dd>
              </div>
            ))}
            {orderedAttrs(workflow.attrs).map((a) => (
              <div key={a.key} className={cn('grid grid-cols-[148px_minmax(0,1fr)] bg-surface', a.value.some(looksLikeHtml) && 'col-span-full')}>
                <dt className="flex items-center bg-[#fafafb] px-3.5 py-2.5 text-[12.5px] font-medium text-ink-3">{a.label}</dt>
                <dd className="m-0 flex flex-wrap items-center gap-1 px-3 py-2">
                  {a.value.some(looksLikeHtml) ? (
                    // 공지사항처럼 서식이 들어 있는 값은 서식 그대로 보여 준다
                    <RichText text={a.value.join(' ')} className="w-full text-[13px] leading-relaxed" />
                  ) : (
                    a.value.filter((v) => v !== '').map((v) => (
                      <span key={v} className={cn('inline-flex h-6 items-center rounded-md px-[9px] text-xs font-medium', PRESENT_VALUES.has(v) ? 'border border-danger-line bg-danger-soft text-danger-ink' : 'bg-[#f2f2f5] text-ink')}>
                        {v}
                      </span>
                    ))
                  )}
                  {a.value.length === 0 && <span className="text-xs text-ink-5">{texts.contract.empty}</span>}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="flex flex-col gap-2.5">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h3 className="m-0 text-[13px] font-semibold">{t.usersTitle}</h3>
            <span className="text-xs text-ink-4">{t.usersHint}</span>
          </div>
          {users.length === 0 && <p className="m-0 rounded-xl border border-dashed border-line-strong bg-[#fafafb] px-3.5 py-4 text-center text-[13px] text-ink-4">{t.usersEmpty}</p>}
          <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(min(100%,250px),1fr))] gap-2.5 p-0">
            {users.map((u, ui) => {
              // 워크플로우 항목이 '불필요'면 해당 역할은 쓰이지 않는다
              const unused = !!u.opt && workflow.attrs.find((a) => a.key === u.opt)?.value.includes('불필요')
              return (
                <li key={`${u.role}-${ui}`} className={cn('flex min-w-0 flex-col gap-1.5 rounded-xl border px-3.5 py-3', unused ? 'border-dashed border-line-strong bg-[#fafafb] text-ink-4' : 'border-line-strong bg-surface shadow-card')}>
                  <span className="flex items-center justify-between gap-2">
                    <span className={cn('inline-flex h-5 items-center rounded-md px-2 text-[10.5px] font-semibold leading-none', unused ? 'bg-[#f2f2f5] text-ink-4' : 'bg-[#d6336c] text-white')}>{u.role}</span>
                    {unused && <span className="rounded-full bg-[#f2f2f5] px-[7px] py-px text-[10.5px] font-semibold text-ink-4">{t.usersUnused}</span>}
                  </span>
                  <span className="flex flex-wrap items-baseline gap-x-2">
                    <span className={cn('text-[15px] font-bold', unused && 'font-semibold')}>{u.name}</span>
                    <span className="text-xs text-ink-4">{u.dept}</span>
                  </span>
                  <span className="truncate text-xs text-ink-3">{u.email}</span>
                </li>
              )
            })}
          </ul>
        </div>

        <div className="flex flex-col gap-2.5">
          <h3 className="m-0 text-[13px] font-semibold">{t.processTitle}</h3>
          <ol className="m-0 flex list-none flex-wrap items-stretch gap-x-1.5 gap-y-3 p-0">
            {guide.map((g, i) => {
              const state: StageState = currentIndex < 0 || i > currentIndex ? 'pending' : i === currentIndex ? 'current' : 'done'
              const tone = stageTone[state]
              return (
                <li key={g.name} className="flex min-w-[150px] flex-1 items-center gap-1.5" aria-current={state === 'current' ? 'step' : undefined}>
                  <div className={cn('flex flex-1 flex-col gap-2 self-stretch rounded-xl p-3', tone.card)}>
                    <span className="flex items-center justify-between gap-1.5">
                      <span className={cn('inline-flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold', tone.no)}>{i + 1}</span>
                      <span className={cn('whitespace-nowrap rounded-full px-[7px] py-px text-[10.5px] font-semibold', tone.badge)}>{t.stateLabel[state]}</span>
                    </span>
                    <span className="text-[13px] font-semibold leading-snug">{g.name}</span>
                    <span className="flex flex-col gap-1 border-t border-line-soft pt-2">
                      {g.people.map((p) => (
                        <span key={p.name} className="flex min-w-0 flex-col gap-px leading-tight">
                          <span className="text-xs font-medium text-ink">{p.name}</span>
                          <span className="text-[11px] text-ink-4">{p.dept}</span>
                        </span>
                      ))}
                    </span>
                  </div>
                  {i < guide.length - 1 && <ChevronRightIcon size={14} aria-hidden="true" className="shrink-0 text-ink-5" />}
                </li>
              )
            })}
          </ol>
        </div>
      </div>

      {editing && (
        <WorkflowEditModal
          workflow={workflow}
          onClose={() => setEditing(false)}
          onSave={async (next, count, audit) => {
            await onSave(next, count, audit)
            setEditing(false)
          }}
        />
      )}
    </section>
  )
}
