import { Avatar, AvatarFallback, AvatarImage } from '@inmediam/ui'

import type { Participante } from '../../entities/interface'
import { getInitialsName } from '../../utils/get-initials-name'

const ATRASO_DOS_PONTOS = [
  '[animation-delay:-0.3s]',
  '[animation-delay:-0.15s]',
  '',
]

interface ChatDigitandoProps {
  participante: Participante
}

// Escondido do leitor de tela: quem anuncia o "digitando" é o cabeçalho.
export function ChatDigitando({ participante }: ChatDigitandoProps) {
  return (
    <div
      aria-hidden
      data-testid="chat-digitando"
      className="relative flex shrink-0 items-end gap-3 px-6 pt-2 duration-200 animate-in fade-in slide-in-from-bottom-2"
    >
      <Avatar className="h-8 w-8 border border-[hsl(var(--border-primary)/0.08)]">
        <AvatarImage src={participante?.foto ?? undefined} />
        <AvatarFallback className="bg-quaternary text-xs font-semibold text-secondary">
          {getInitialsName({ name: participante?.nome ?? '' })}
        </AvatarFallback>
      </Avatar>
      <div className="flex items-center gap-1 rounded-bl-lg rounded-br-lg rounded-tr-lg border border-secondary bg-primary px-3 py-2 text-fg-quaternary dark:bg-tertiary">
        {ATRASO_DOS_PONTOS.map((atraso, index) => (
          <span
            key={index}
            className={`flex h-4 animate-bounce items-center motion-reduce:animate-none ${atraso}`}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-current" />
          </span>
        ))}
      </div>
    </div>
  )
}
