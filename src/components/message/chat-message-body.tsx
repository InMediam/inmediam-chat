import { splitTextoEmSegmentos } from '../../utils/linkify'

interface ChatMessageBodyProps {
  texto: string
}

export function ChatMessageBody({ texto }: ChatMessageBodyProps) {
  return (
    <p className="whitespace-pre-wrap text-base font-normal leading-6 text-primary [overflow-wrap:anywhere]">
      {splitTextoEmSegmentos(texto).map((segmento, index) =>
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
    </p>
  )
}
