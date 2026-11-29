import type { ReactNode } from 'react'
import { Card } from '../../components/ui'
import { texts } from '../../texts'

type Props = {
  id: string
  title: string
  count?: number
  /** 목록 대신 보여 줄 안내 (불러오는 중 · 오류 · 없음) */
  message: string | null
  error?: boolean
  children: ReactNode
}

/** 문서 탭의 한 영역 (계약 문서 · 첨부파일 · 스캔본 등록) */
export function DocumentSection({ id, title, count, message, error, children }: Props) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-3">
        <h2 id={id} className="m-0 text-[13px] font-semibold">
          {title}
        </h2>
        {count !== undefined && <span className="text-xs text-ink-4">{texts.contract.documents.total(count)}</span>}
      </div>
      {message ? (
        <Card className="px-4 py-6">
          <p role={error ? 'alert' : 'status'} className="m-0 text-center text-[13px] text-ink-4">
            {message}
          </p>
        </Card>
      ) : (
        children
      )}
    </section>
  )
}
