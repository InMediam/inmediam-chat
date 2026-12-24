import { X } from 'lucide-react'

import type { AnexoPreview } from '../../hooks/use-chamado-anexos'
import { MAX_ANEXOS } from '../../hooks/use-chamado-anexos'
import { ChatAnexoPrevia } from '../anexo/chat-anexo-previa'

interface ChatMessageAttachmentsProps {
  previews: AnexoPreview[]
  progress: number | null
  phaseLabel: string
  onRemove: (index: number) => void
}

export function ChatMessageAttachments({
  previews,
  progress,
  phaseLabel,
  onRemove,
}: ChatMessageAttachmentsProps) {
  return (
    <>
      {previews.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-2">
          {previews.map((preview, index) => (
            <ChatAnexoPrevia key={preview.file.name + index} preview={preview}>
              <button
                type="button"
                aria-label={`Remover anexo ${preview.file.name}`}
                onClick={() => onRemove(index)}
                // Sem hover no toque: no celular o × fica sempre à vista.
                className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-primary-solid text-white transition-opacity md:-right-1.5 md:-top-1.5 md:h-4 md:w-4 md:opacity-0 md:focus-visible:opacity-100 md:group-hover:opacity-100"
              >
                <X className="h-3 w-3 md:h-2.5 md:w-2.5" />
              </button>
            </ChatAnexoPrevia>
          ))}
        </div>
      )}

      {previews.length > 0 && (
        <p className="px-1 text-[10px] text-quaternary">
          {previews.length}/{MAX_ANEXOS} anexos
        </p>
      )}

      {progress !== null && (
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
        </div>
      )}
    </>
  )
}
