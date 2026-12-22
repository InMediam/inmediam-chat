import { Button } from '@inmediam/ui'
import { useRef, useState } from 'react'

import { splitTextoEmSegmentos } from '../../utils/linkify'
import { truncarSegmentos } from '../../utils/truncar-segmentos'

interface ChatMessageBodyProps {
  texto: string
}

export function ChatMessageBody({ texto }: ChatMessageBodyProps) {
  const [isExpanded, setIsExpanded] = useState(false)
  const paragrafoRef = useRef<HTMLParagraphElement>(null)

  const todosSegmentos = splitTextoEmSegmentos(texto)
  const truncado = truncarSegmentos(todosSegmentos)
  const mostrarLerMais = truncado.foiCortado && !isExpanded
  const segmentos = mostrarLerMais ? truncado.segmentos : todosSegmentos

  // O botão some ao expandir: sem levar o foco para o texto, quem usa teclado
  // ou leitor de tela voltaria para o começo da página.
  function expandir() {
    setIsExpanded(true)
    paragrafoRef.current?.focus()
  }

  return (
    <p
      ref={paragrafoRef}
      tabIndex={truncado.foiCortado ? -1 : undefined}
      className="whitespace-pre-wrap text-base font-normal leading-6 text-primary outline-none [overflow-wrap:anywhere]"
    >
      {segmentos.map((segmento, index) =>
        segmento.tipo === 'link' ? (
          <a
            key={index}
            href={segmento.href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-brand-tertiary underline underline-offset-4"
          >
            {segmento.valor}
          </a>
        ) : (
          segmento.valor
        ),
      )}
      {mostrarLerMais && (
        <>
          {'… '}
          <Button
            type="button"
            variant="link"
            onClick={expandir}
            className="-my-1 h-auto px-0 py-1 text-base"
          >
            Ler mais
          </Button>
        </>
      )}
    </p>
  )
}
