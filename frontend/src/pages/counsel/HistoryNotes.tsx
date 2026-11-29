import { useState } from 'react'
import type { ReactNode } from 'react'
import { ChevronDownIcon, ChevronRightIcon, EditIcon } from '../../components/icons'
import { RichText } from '../../components/ui'
import { cn } from '../../lib/cn'
import type { CounselComment, CounselHistoryRow } from '../../mocks/counsel'
import { texts } from '../../texts'
import { Line } from '../contract/HistoryTimeline'
import { DeletedBadge } from '../contract/shared'
import { CommentDetailModal, ReplyList, TypeChip } from './CommentParts'
import { isLong } from './commentText'

const t = texts.counsel.historyNotes

/** 항목 이름(댓글 · 코멘트)을 단 한 줄 */
function Titled({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Line label={title}>
      <span className="min-w-0">{children}</span>
    </Line>
  )
}

/** 질문 · 답변 본문 상자. 그 아래에 달린 댓글은 접어 둔다 */
function ContentBlock({ comment, counselId }: { comment: CounselComment; counselId: string }) {
  const [repliesOpen, setRepliesOpen] = useState(false)
  const [detail, setDetail] = useState(false)
  const n = comment.replies.length

  return (
    <div className={cn('flex flex-col gap-1.5 rounded-lg border px-3 py-2.5', comment.deleted ? 'border-danger-line bg-[#fafafb]' : 'border-line-soft bg-[#f6f6f8]')}>
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
        <TypeChip type={comment.type} code={comment.typeCode} />
        <span className={cn('text-[13px] font-semibold', comment.deleted ? 'text-ink-4' : 'text-ink')}>{comment.author}</span>
        <span className="tabular-nums text-ink-4">{t.written(comment.at)}</span>
        {comment.deleted && <DeletedBadge label={t.deleted} />}
        {comment.struck && <span className="rounded-full bg-[#ebebf0] px-[7px] py-px text-[10.5px] font-semibold text-ink-3">{texts.counsel.extra.struck}</span>}
        {/* 수정은 질문 · 답변 탭에서 한다. 해당 항목으로 바로 이동한다 */}
        <a href={`/counsel/${encodeURIComponent(counselId)}?tab=comments&comment=${comment.id}`} className="ml-auto inline-flex items-center gap-1 font-medium text-link hover:underline">
          <EditIcon size={11} />
          {t.editInTab}
        </a>
      </span>
      <span className={cn('line-clamp-3 whitespace-pre-wrap text-[13px] leading-[1.5]', (comment.deleted || comment.struck) && 'text-ink-4', comment.struck && 'line-through')}>{comment.text}</span>
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {isLong(comment.text) && (
          <button type="button" onClick={() => setDetail(true)} className="inline-flex items-center gap-0.5 border-0 bg-transparent p-0 text-xs font-medium text-link hover:underline">
            {t.more}
            <ChevronRightIcon size={10} />
          </button>
        )}
        {n > 0 && (
          <button type="button" aria-expanded={repliesOpen} onClick={() => setRepliesOpen((v) => !v)} className="inline-flex items-center gap-0.5 border-0 bg-transparent p-0 text-xs font-medium text-ink-2 hover:underline">
            <ChevronDownIcon size={11} strokeWidth={2.4} className={cn('transition-transform', !repliesOpen && '-rotate-90')} />
            {repliesOpen ? t.hideReplies : t.replies(n)}
          </button>
        )}
      </span>
      {repliesOpen && <ReplyList replies={comment.replies} className="ml-3 border-l-2 border-line-strong pl-3" />}
      {detail && <CommentDetailModal comment={comment} onClose={() => setDetail(false)} />}
    </div>
  )
}

type Props = {
  row: CounselHistoryRow
  counselId: string
  /** 이 자문의 모든 질문 · 답변(댓글 포함) */
  comments: CounselComment[]
}

/**
 * 히스토리 한 줄의 글을 종류별로 보여 준다.
 * - 질문 · 답변: 그 이력에서 쓴 본문과 거기 달린 댓글
 * - 댓글: "코멘트 추가" 이력은 질문 · 답변에 단 댓글의 복사본이다. 대상을 함께 보여 준다
 * - 코멘트: 그 밖의 이력에 남긴 의견 (승인 · 반려 의견 등)
 */
export function HistoryNotes({ row, counselId, comments }: Props) {
  const contents = comments.filter((c) => c.historyId === row.id)
  const target = row.replyId ? comments.find((c) => c.replies.some((r) => r.id === row.replyId)) : undefined

  return (
    <div className="flex flex-col gap-2">
      {row.comment &&
        (row.replyId ? (
          <Titled title={t.reply}>
            <RichText text={row.comment} />
            {target && <span className="block text-xs text-ink-4">{t.replyTarget(target.type, target.author)}</span>}
          </Titled>
        ) : (
          <Titled title={t.comment}>
            <RichText text={row.comment} />
          </Titled>
        ))}
      {contents.map((c) => (
        <ContentBlock key={c.id} comment={c} counselId={counselId} />
      ))}
    </div>
  )
}
