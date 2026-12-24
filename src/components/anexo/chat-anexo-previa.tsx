import { FileText, Video } from 'lucide-react'
import type { ReactNode } from 'react'
import { useState } from 'react'

import { ANEXO_TIPO, getAnexoTipo } from '../../entities/tipo-anexo'
import type { AnexoPreview } from '../../hooks/use-chamado-anexos'
import { getMimeExtension } from '../../utils/chat-utils'
import { ChatAnexoQuadro } from './chat-anexo-quadro'

interface ChatAnexoPreviaProps {
  preview: AnexoPreview
  // Sozinha na bolha, como a miniatura da conversa: grande, em 4:3.
  isDestaque?: boolean
  children?: ReactNode
}

// O arquivo ainda no aparelho: no campo, antes de enviar, e na bolha que sobe.
export function ChatAnexoPrevia({
  preview,
  isDestaque = false,
  children,
}: ChatAnexoPreviaProps) {
  // Vídeo sem quadro (ver `isVideoSoComSom`) fica com o ícone de documento.
  const [isSemPrevia, setIsSemPrevia] = useState(false)
  const url = preview.previewUrl
  const isVideo = getAnexoTipo(preview.file.type) === ANEXO_TIPO.VIDEO
  const isVideoVisivel = url !== null && isVideo && !isSemPrevia
  const isImagemVisivel = url !== null && !isVideo

  return (
    <div
      data-destaque={isDestaque}
      className="group relative h-16 w-16 shrink-0 data-[destaque=true]:aspect-[4/3] data-[destaque=true]:h-auto data-[destaque=true]:w-60 data-[destaque=true]:max-w-full data-[destaque=true]:shrink data-[destaque=true]:grow"
    >
      {isImagemVisivel && (
        <img
          src={url}
          alt={preview.file.name}
          className="h-full w-full rounded-md border border-secondary object-cover"
        />
      )}

      {isVideoVisivel && (
        <ChatAnexoQuadro
          url={url}
          onSemImagem={() => setIsSemPrevia(true)}
          className="rounded-md border border-secondary"
        />
      )}

      {/* Selo, e não ▶: a prévia não toca, só mostra que é vídeo. */}
      {isVideoVisivel && (
        <span
          aria-hidden
          className="pointer-events-none absolute bottom-1 left-1 flex items-center justify-center rounded bg-black/60 p-0.5 text-white"
        >
          <Video className="h-3 w-3" />
        </span>
      )}

      {!isImagemVisivel && !isVideoVisivel && (
        <div className="flex h-full w-full flex-col items-center justify-center gap-1 rounded-md border border-secondary bg-secondary">
          <FileText className="h-6 w-6 text-fg-quaternary" />
          <span className="max-w-full truncate px-1 text-[9px] text-quaternary">
            {getMimeExtension(preview.file.type)}
          </span>
        </div>
      )}

      {children}
    </div>
  )
}
