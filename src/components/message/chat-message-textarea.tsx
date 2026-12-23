import { Textarea } from '@inmediam/ui'
import type { KeyboardEvent, RefObject } from 'react'
import { useLayoutEffect } from 'react'

interface ChatMessageTextareaProps {
  ref: RefObject<HTMLTextAreaElement | null>
  value: string
  onChange: (value: string) => void
  onKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>) => void
  onFocus: () => void
  placeholder: string
  disabled: boolean
}

export function ChatMessageTextarea({
  ref,
  value,
  onChange,
  onKeyDown,
  onFocus,
  placeholder,
  disabled,
}: ChatMessageTextareaProps) {
  useLayoutEffect(
    function growWithContent() {
      const textarea = ref.current
      if (!textarea) return

      textarea.style.height = 'auto'
      textarea.style.height = `${textarea.scrollHeight}px`
    },
    [ref, value],
  )

  return (
    <Textarea
      ref={ref}
      rows={1}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={onKeyDown}
      onFocus={onFocus}
      placeholder={placeholder}
      disabled={disabled}
      className="max-h-40 min-h-0 resize-none overflow-y-auto border-0 bg-transparent p-0.5 text-sm leading-5 text-primary shadow-none transition-[height] duration-150 focus-visible:ring-0 disabled:pointer-events-none"
    />
  )
}
