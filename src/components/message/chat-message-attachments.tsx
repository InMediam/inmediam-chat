import { FileText, Video, X } from 'lucide-react'
import { useState } from 'react'

import { ANEXO_TIPO, getAnexoTipo } from '../../entities/tipo-anexo'
import type { AnexoPreview } from '../../hooks/use-chamado-anexos'
import { MAX_ANEXOS } from '../../hooks/use-chamado-anexos'
import { getMimeExtension } from '../../utils/chat-utils'

function isVideo(preview: AnexoPreview) {
  return getAnexoTipo(preview.file.type) === ANEXO_TIPO.VIDEO
}

interface ChatMessageAttachmentsProps {
  previews: AnexoPreview[]
  progress: number | null
  phaseLabel: string
  onRemove: (index: number) => void
  onCancelar?: () => void
}

export function ChatMessageAttachments({
  previews,
  progress,
  phaseLabel,
  onRemove,
  onCancelar,
}: ChatMessageAttachmentsProps) {
  const isSending = progress !== null
  // O vídeo que o navegador não abre, ou abre só com o som (por exemplo, `.mov`
  // em HEVC no Chrome), fica com o ícone, como um documento.
  const [videosSemPrevia, setVideosSemPrevia] = useState<string[]>([])
  const marcarSemPrevia = (url: string) =>
    setVideosSemPrevia((atuais) => [...atuais, url])

  return (
    <>
      {previews.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-2">
          {previews.map((preview, index) => {
            const url = preview.previewUrl
            const isVideoVisivel =
              url !== null && isVideo(preview) && !videosSemPrevia.includes(url)
            const isImagemVisivel = url !== null && !isVideo(preview)

            return (
              <div
                key={preview.file.name + index}
                className="group relative h-16 w-16 shrink-0"
              >
                {isImagemVisivel && (
                  <img
                    src={url}
                    alt={preview.file.name}
                    className="h-full w-full rounded-md border border-secondary object-cover"
                  />
                )}

                {/* Sem controles: na prévia, o vídeo só mostra o primeiro quadro. */}
                {isVideoVisivel && (
                  <video
                    src={url}
                    aria-label={preview.file.name}
                    onError={() => marcarSemPrevia(url)}
                    onLoadedMetadata={(event) => {
                      if (event.currentTarget.videoWidth === 0)
                        marcarSemPrevia(url)
                    }}
                    muted
                    playsInline
                    preload="metadata"
                    className="h-full w-full rounded-md border border-secondary object-cover"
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

                <button
                  type="button"
                  aria-label={`Remover anexo ${preview.file.name}`}
                  onClick={() => onRemove(index)}
                  className="absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-primary-solid text-white opacity-0 transition-opacity group-hover:opacity-100"
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              </div>
            )
          })}
        </div>
      )}

      {previews.length > 0 && (
        <p className="px-1 text-[10px] text-quaternary">
          {previews.length}/{MAX_ANEXOS} anexos
        </p>
      )}

      {isSending && (
        <div className="mb-1 flex items-center gap-2 px-1">
          <div className="h-1 flex-1 overflow-hidden rounded-full bg-quaternary">
            <div
              className="h-full rounded-full bg-brand-tertiary transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
          <span className="shrink-0 text-[10px] text-quaternary">
            {phaseLabel}
          </span>
          {onCancelar && (
            <button
              type="button"
              aria-label="Cancelar envio"
              onClick={onCancelar}
              className="min-h-11 shrink-0 px-2 text-[10px] font-semibold text-tertiary hover:text-secondary md:min-h-0 md:px-0"
            >
              Cancelar
            </button>
          )}
        </div>
      )}
    </>
  )
}
