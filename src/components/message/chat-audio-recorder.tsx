import { cn, useIsMobile } from '@inmediam/ui'
import { ArrowUp, RotateCw, Trash2, X } from 'lucide-react'
import { type KeyboardEvent, type MouseEvent, useEffect, useRef } from 'react'

import type { SituacaoDoAudio } from '../../hooks/use-audio-do-campo'

interface ChatAudioRecorderProps {
  situacao: SituacaoDoAudio
  segundos: number
  // Outra mensagem subindo: o áudio espera para não disputar o envio.
  enviando: boolean
  onDescartar: () => void
  onEnviar: () => void
}

const TEXTO_DA_SITUACAO: Partial<Record<SituacaoDoAudio, string>> = {
  'pedindo-permissao': 'Aguardando o microfone...',
  interrompida: 'Gravação interrompida',
  falhou: 'Não foi possível enviar o áudio.',
}

function isGravacaoEmAndamento(situacao: SituacaoDoAudio) {
  return situacao === 'pedindo-permissao' || situacao === 'gravando'
}

function formatarTempo(segundos: number) {
  const minutos = Math.floor(segundos / 60)
  const resto = String(segundos % 60).padStart(2, '0')
  return `${minutos}:${resto}`
}

/**
 * Barra que ocupa o lugar do campo enquanto há um áudio em jogo: gravando, à
 * espera da permissão, interrompido pelo sistema ou com o envio que falhou.
 * Só desenha; quem decide o que cada botão faz é o campo de mensagem.
 */
export function ChatAudioRecorder({
  situacao,
  segundos,
  enviando,
  onDescartar,
  onEnviar,
}: ChatAudioRecorderProps) {
  const isMobile = useIsMobile()
  const descartarRef = useRef<HTMLButtonElement>(null)
  const isEmAndamento = isGravacaoEmAndamento(situacao)

  // Ao começar a gravar, o foco sai do campo de texto, o que fecha o teclado do
  // celular, e fica num botão da barra, para quem usa teclado seguir dali. Na
  // barra que já aparece com um áudio guardado (envio que falhou, gravação que
  // ficou para trás), o foco fica onde a pessoa está: ela pode estar
  // digitando, e o próximo Enter descartaria o áudio.
  const situacaoAoAparecerRef = useRef(situacao)
  useEffect(() => {
    if (isGravacaoEmAndamento(situacaoAoAparecerRef.current)) {
      descartarRef.current?.focus()
    }
  }, [])

  // Só dentro da barra: com o foco num menu ou modal, o Escape é deles.
  function handleKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape' && isEmAndamento) onDescartar()
  }

  // Fora dos botões, o clique não tira o foco da barra: o Escape continua
  // cancelando.
  function handleMouseDown(event: MouseEvent<HTMLDivElement>) {
    if (!(event.target as Element).closest('button')) event.preventDefault()
  }

  // No celular, 44 px: o mínimo recomendado para toque.
  const tamanho = isMobile ? 'h-11 w-11' : 'h-8 w-8'
  const texto = TEXTO_DA_SITUACAO[situacao]

  return (
    <div
      className="flex cursor-default items-center gap-3"
      onKeyDown={handleKeyDown}
      onMouseDown={handleMouseDown}
    >
      <button
        ref={descartarRef}
        type="button"
        className={cn(
          tamanho,
          'flex shrink-0 items-center justify-center rounded-full text-fg-quaternary hover:text-fg-tertiary',
        )}
        aria-label={isEmAndamento ? 'Cancelar gravação' : 'Descartar áudio'}
        onClick={onDescartar}
      >
        {isEmAndamento ? (
          <X className="h-4 w-4" />
        ) : (
          <Trash2 className="h-4 w-4" />
        )}
      </button>

      <div className="flex min-w-0 flex-1 items-center gap-2 text-sm text-tertiary">
        {situacao === 'gravando' && (
          <>
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-error motion-reduce:animate-none"
            />
            <span className="tabular-nums">{formatarTempo(segundos)}</span>
          </>
        )}
        {/* Sempre na tela, para o leitor de tela anunciar quando o texto muda. */}
        <span role="status" className="truncate">
          {texto}
        </span>
      </div>

      <button
        type="button"
        disabled={situacao === 'pedindo-permissao' || enviando}
        className={cn(
          tamanho,
          'flex shrink-0 items-center justify-center rounded-full bg-brand-tertiary shadow-sm hover:bg-brand-primary disabled:pointer-events-none disabled:opacity-50',
        )}
        aria-label={situacao === 'falhou' ? 'Tentar de novo' : 'Enviar áudio'}
        onClick={onEnviar}
      >
        {situacao === 'falhou' ? (
          <RotateCw className="h-4 w-4 text-fg-primary-solid" />
        ) : (
          <ArrowUp className="h-4 w-4 text-fg-primary-solid" />
        )}
      </button>
    </div>
  )
}
