import { Check, CheckCheck } from 'lucide-react'

import type { MensagemView } from '../../entities/interface'
import { ChatAnexoList } from '../anexo/chat-anexo-list'
import { ChatMessageBody } from './chat-message-body'
import { ChatMessageOwnFrame } from './chat-message-own-frame'

interface ChatMessageOwnProps {
  message: MensagemView
  onExpand?: () => void
}

export function ChatMessageOwn({ message, onExpand }: ChatMessageOwnProps) {
  return (
    <ChatMessageOwnFrame
      meta={
        <div className="flex shrink-0 items-center gap-0.5">
          <span className="text-xs text-quaternary">{message.time}</span>
          {message.read && (
            <CheckCheck className="h-4 w-4 text-blue-500" aria-label="Lida" />
          )}
          {!message.read && (
            <Check
              className="h-4 w-4 text-fg-quaternary"
              aria-label="Enviada"
            />
          )}
        </div>
      }
    >
      {message.body && (
        <ChatMessageBody texto={message.body} onExpand={onExpand} />
      )}
      {message.anexos.length > 0 && <ChatAnexoList anexos={message.anexos} />}
    </ChatMessageOwnFrame>
  )
}
