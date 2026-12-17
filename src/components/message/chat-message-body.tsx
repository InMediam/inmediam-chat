import { Button } from '@inmediam/ui'
import { useState } from 'react'

import { splitTextoEmSegmentos } from '../../utils/linkify'
import { truncarSegmentos } from '../../utils/truncar-segmentos'

interface ChatMessageBodyProps {
  texto: string
}

export function ChatMessageBody({ texto }: ChatMessageBodyProps) {
  const [isExpanded, setIsExpanded] = useState(false)

  const todosSegmentos = splitTextoEmSegmentos(texto)
  const truncado = truncarSegmentos(todosSegmentos)
  const mostrarLerMais = truncado.foiCortado && !isExpanded
  const segmentos = mostrarLerMais ? truncado.segmentos : todosSegmentos

  return (
    <p className="whitespace-pre-wrap text-base font-normal leading-6 text-primary [overflow-wrap:anywhere]">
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
            onClick={() => setIsExpanded(true)}
            className="-my-1 h-auto px-0 py-1 text-base"
          >
            Ler mais
          </Button>
        </>
      )}
    </p>
  )
}
