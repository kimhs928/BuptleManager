import { useId } from 'react'
import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react'
import { cn } from '../../lib/cn'
import { texts } from '../../texts'
import { LockIcon } from '../icons'

const control =
  'w-full rounded-ctl border border-line-strong bg-surface px-3 text-[13px] text-ink placeholder:text-ink-5 focus:border-primary focus:outline-none focus:shadow-[0_0_0_3px_rgb(35_100_170/0.22)]'

type FieldProps = {
  label: string
  required?: boolean
  readOnlyHint?: boolean
  hint?: string
  className?: string
  children: (id: string) => ReactNode
}

/** label + control 묶음 */
export function Field({ label, required, readOnlyHint, hint, className, children }: FieldProps) {
  const id = useId()
  return (
    // data-readonly-label: 수정 팝업이 저장할 때 '수정불가' 값을 모아 가는 표시
    <div data-readonly-label={readOnlyHint ? label : undefined} className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className={cn('inline-flex items-center gap-2 text-xs font-medium', readOnlyHint ? 'text-ink-4' : 'text-ink-2')}>
        {label}
        {required && <span className="text-danger-ink">*</span>}
        {readOnlyHint && (
          <span className="inline-flex items-center gap-[3px] text-[10px] font-normal text-ink-5">
            <LockIcon size={9} />
            {texts.common.field.readOnly}
          </span>
        )}
      </label>
      {children(id)}
      {hint && <span className="text-[11px] text-ink-4">{hint}</span>}
    </div>
  )
}

export function TextInput({ className, readOnly, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      readOnly={readOnly}
      className={cn(control, 'h-[38px]', readOnly && 'cursor-not-allowed select-none border-line-strong/40 bg-[#ececf0] text-ink-4 focus:border-line-strong/40 focus:shadow-none', className)}
      {...rest}
    />
  )
}

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn(control, 'h-[38px] disabled:cursor-not-allowed disabled:bg-fill disabled:text-ink-4', className)} {...rest}>
      {children}
    </select>
  )
}

export function Textarea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(control, 'py-2.5 leading-normal', className)} {...rest} />
}
