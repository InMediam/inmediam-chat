import { FileText } from 'lucide-react'
import { useRef, useState } from 'react'

import type { MensagemView } from '../../entities/interface'
import type { AnexoTipo } from '../../entities/tipo-anexo'
import { ANEXO_TIPO, getAnexoTipo } from '../../entities/tipo-anexo'
import { useAnexoUrl } from '../../hooks/use-anexo-url'
import { useEntrouNaTela } from '../../hooks/use-entrou-na-tela'
import { getMimeExtension } from '../../utils/chat-utils'
import { ChatAnexoPlay } from './chat-anexo-play'
import { ChatAnexoQuadro } from './chat-anexo-quadro'

interface ChatAnexoThumbProps {
  anexo: MensagemView['anexos'][number]
  // Quantos anexos ficam fora da linha: aparecem como "+N" por cima.
  ocultos?: number
  // A foto ou o vídeo sozinho na mensagem aparece grande.
  isDestaque?: boolean
  onClick: () => void
}

function getAriaLabel(tipo: AnexoTipo, mime: string) {
  if (tipo === ANEXO_TIPO.IMAGEM) return 'Visualizar imagem'
  if (tipo === ANEXO_TIPO.VIDEO) return 'Assistir vídeo'
  return `Visualizar arquivo ${getMimeExtension(mime)}`
}

export function ChatAnexoThumb({
  anexo,
  ocultos = 0,
  isDestaque = false,
  onClick,
}: ChatAnexoThumbProps) {
  const buttonRef = useRef<HTMLButtonElement>(null)

  // Só resolve a URL assinada quando a miniatura entra em viewport: um chamado
  // longo tem dezenas de anexos e cada um custa uma requisição.
  const isVisible = useEntrouNaTela(buttonRef)

  const tipo = getAnexoTipo(anexo.mime)
  const isImage = tipo === ANEXO_TIPO.IMAGEM
  const isVideo = tipo === ANEXO_TIPO.VIDEO
  const { data: resolvedUrl, isError } = useAnexoUrl(anexo.url, {
    enabled: isVisible,
  })

  // A URL, e não um sim ou não: uma URL renovada tenta o quadro de novo.
  const [urlSemImagem, setUrlSemImagem] = useState<string | null>(null)
  // Uma busca em segundo plano que falha mantém a URL que já funcionava.
  const isSemUrl = isError && !resolvedUrl
  const isQuadroVisivel = isVideo && !isSemUrl && resolvedUrl !== urlSemImagem
  const isQuadroPronto = isQuadroVisivel && !!resolvedUrl
  const hasOcultos = ocultos > 0
  const rotulo = getAriaLabel(tipo, anexo.mime)

  return (
    <button
      ref={buttonRef}
      type="button"
      aria-label={
        hasOcultos
          ? `${rotulo} e mais ${ocultos} ${ocultos === 1 ? 'anexo' : 'anexos'}`
          : rotulo
      }
      onClick={onClick}
      data-destaque={isDestaque}
      className="group relative h-16 w-16 overflow-hidden rounded-md border border-secondary data-[destaque=true]:aspect-[4/3] data-[destaque=true]:h-auto data-[destaque=true]:w-60 data-[destaque=true]:max-w-full data-[destaque=true]:grow"
    >
      {isImage && resolvedUrl && (
        <img
          src={resolvedUrl}
          alt=""
          className="h-full w-full object-cover transition-transform group-hover:scale-105"
        />
      )}

      {isQuadroPronto && (
        <ChatAnexoQuadro
          url={resolvedUrl}
          onSemImagem={() => setUrlSemImagem(resolvedUrl)}
        />
      )}

      {(isImage || isQuadroVisivel) && !resolvedUrl && (
        <div className="flex h-full w-full items-center justify-center bg-secondary">
          <div className="border-t-fg-quaternary h-4 w-4 animate-spin rounded-full border-2 border-secondary" />
        </div>
      )}

      {!isImage && !isQuadroVisivel && (
        <div className="flex h-full w-full flex-col items-center justify-center gap-1 bg-primary group-hover:bg-secondary">
          <FileText className="h-6 w-6 text-fg-quaternary" />
          <span className="max-w-full truncate px-1 text-[9px] text-quaternary">
            {getMimeExtension(anexo.mime)}
          </span>
        </div>
      )}

      {isQuadroPronto && !hasOcultos && <ChatAnexoPlay />}

      {hasOcultos && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/60 text-sm font-semibold text-white"
        >
          +{ocultos}
        </div>
      )}

      <div className="absolute inset-0 bg-black/0 transition-colors group-hover:bg-black/10" />
    </button>
  )
}
