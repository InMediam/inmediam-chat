import { Avatar, AvatarFallback, AvatarImage } from '@inmediam/ui'
import { motion, useReducedMotion } from 'framer-motion'
import { Mic } from 'lucide-react'

import type { Participante } from '../../entities/interface'
import type { AtividadeDoOutroLado } from '../../hooks/use-digitando'
import { getInitialsName } from '../../utils/get-initials-name'

const ATRASO_DOS_PONTOS = [
  '[animation-delay:-0.3s]',
  '[animation-delay:-0.15s]',
  '',
]

interface ChatDigitandoProps {
  participante: Participante
  atividade: AtividadeDoOutroLado
}

// Escondido do leitor de tela: quem anuncia o "digitando" e o "gravando" é o
// cabeçalho. O microfone tem a altura dos pontinhos: trocar um pelo outro não
// mexe na conversa.
export function ChatDigitando({ participante, atividade }: ChatDigitandoProps) {
  const isMovimentoReduzido = useReducedMotion()

  return (
    <motion.div
      aria-hidden
      data-testid="chat-digitando"
      className="relative shrink-0 overflow-hidden"
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: 'auto', opacity: 1 }}
      exit={{ height: 0, opacity: 0 }}
      transition={{
        duration: isMovimentoReduzido ? 0 : 0.25,
        ease: [0.25, 0.1, 0.25, 1],
      }}
    >
      <div className="flex items-end gap-3 px-6 pt-2">
        <Avatar className="h-8 w-8 border border-[hsl(var(--border-primary)/0.08)]">
          <AvatarImage src={participante?.foto ?? undefined} />
          <AvatarFallback className="bg-quaternary text-xs font-semibold text-secondary">
            {getInitialsName({ name: participante?.nome ?? '' })}
          </AvatarFallback>
        </Avatar>
        <div className="flex items-center gap-1 rounded-bl-lg rounded-br-lg rounded-tr-lg border border-secondary bg-primary px-3 py-2 text-fg-quaternary dark:bg-tertiary">
          {atividade === 'gravando' ? (
            <Mic
              data-testid="chat-gravando"
              className="h-4 w-4 animate-pulse motion-reduce:animate-none"
            />
          ) : (
            <span
              data-testid="chat-digitando-pontos"
              className="flex items-center gap-1"
            >
              {ATRASO_DOS_PONTOS.map((atraso, index) => (
                <span
                  key={index}
                  className={`flex h-4 animate-bounce items-center motion-reduce:animate-none ${atraso}`}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-current" />
                </span>
              ))}
            </span>
          )}
        </div>
      </div>
    </motion.div>
  )
}
