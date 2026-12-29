import { cn } from '@inmediam/ui'
import { ArrowUp, Mic, Paperclip } from 'lucide-react'
import type { ReactNode, Ref } from 'react'

import { useTamanhoDoBotaoDoCampo } from '../../hooks/use-tamanho-do-botao-do-campo'

interface ChatMessageActionsProps {
  canAttach: boolean
  isSending: boolean
  disabled: boolean
  onAttach: () => void
  onSend: () => void
  // Com ele, o microfone ocupa o lugar do enviar.
  onGravarAudio?: () => void
  // O botão de enviar ou gravar, para o campo devolver o foco a ele.
  botaoPrincipalRef?: Ref<HTMLButtonElement>
  emojiPicker: ReactNode
}

export function ChatMessageActions({
  canAttach,
  isSending,
  disabled,
  onAttach,
  onSend,
  onGravarAudio,
  botaoPrincipalRef,
  emojiPicker,
}: ChatMessageActionsProps) {
  const tamanhoDoBotaoPrincipal = useTamanhoDoBotaoDoCampo()

  function handleAttachMouseDown(event: React.MouseEvent) {
    event.preventDefault()
    onAttach()
  }

  return (
    <div className="flex items-center gap-1">
      {canAttach && !isSending && (
        <button
          type="button"
          disabled={disabled}
          className="rounded-md p-1.5 text-fg-quaternary hover:text-fg-tertiary disabled:pointer-events-none disabled:opacity-50"
          aria-label="Adicionar anexo"
          onMouseDown={handleAttachMouseDown}
        >
          <Paperclip className="h-4 w-4" />
        </button>
      )}
      {emojiPicker}
      <button
        type="button"
        disabled={isSending || disabled}
        className={cn(
          tamanhoDoBotaoPrincipal,
          'flex items-center justify-center rounded-full bg-brand-tertiary shadow-sm hover:bg-brand-quaterary disabled:pointer-events-none disabled:opacity-50',
        )}
        ref={botaoPrincipalRef}
        aria-label={onGravarAudio ? 'Gravar áudio' : 'Enviar mensagem'}
        onClick={onGravarAudio ?? onSend}
      >
        {onGravarAudio ? (
          <Mic className="h-4 w-4 text-fg-primary-solid" />
        ) : (
          <ArrowUp className="h-4 w-4 text-fg-primary-solid" />
        )}
      </button>
    </div>
  )
}
