import { useState } from 'react'

import type { MensagemView } from '../../entities/interface'
import { ANEXO_TIPO, getAnexoTipo } from '../../entities/tipo-anexo'
import { ChatAnexoAudio } from './chat-anexo-audio'
import { ChatAnexoGallery } from './chat-anexo-gallery'
import { ChatAnexoThumb } from './chat-anexo-thumb'

interface ChatAnexoListProps {
  anexos: MensagemView['anexos']
}

function isAudio(anexo: MensagemView['anexos'][number]) {
  return getAnexoTipo(anexo.mime) === ANEXO_TIPO.AUDIO
}

export function ChatAnexoList({ anexos }: ChatAnexoListProps) {
  const audios = anexos.filter(isAudio)
  const outros = anexos.filter((anexo) => !isAudio(anexo))

  // Sem texto acima, o primeiro anexo encosta no topo da bolha, como no fim.
  return (
    <>
      {audios.map((anexo, index) => (
        <div key={anexo.url + index} className="mt-2 first:mt-0">
          <ChatAnexoAudio anexo={anexo} />
        </div>
      ))}
      {outros.length > 0 && <ChatAnexoMiniaturas anexos={outros} />}
    </>
  )
}

// Imagens, vídeos e documentos: a primeira miniatura, o "+N" e a galeria.
// O áudio fica fora porque toca na própria bolha.
function ChatAnexoMiniaturas({ anexos }: ChatAnexoListProps) {
  const [isExpanded, setIsExpanded] = useState(false)
  const [galleryIndex, setGalleryIndex] = useState<number | null>(null)

  const visibleAnexos = isExpanded ? anexos : anexos.slice(0, 1)
  const hiddenCount = anexos.length - 1

  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 first:mt-0">
      {visibleAnexos.map((anexo, index) => (
        <ChatAnexoThumb
          key={anexo.url + index}
          anexo={anexo}
          onClick={() => setGalleryIndex(isExpanded ? index : 0)}
        />
      ))}

      {anexos.length > 1 && !isExpanded && (
        <button
          type="button"
          aria-label={`Ver mais ${hiddenCount} anexo(s)`}
          onClick={() => setIsExpanded(true)}
          className="flex h-16 w-16 flex-col items-center justify-center rounded-md border border-secondary bg-secondary text-sm font-semibold text-tertiary hover:bg-secondary-hover"
        >
          +{hiddenCount}
        </button>
      )}

      {galleryIndex !== null && (
        <ChatAnexoGallery
          anexos={anexos}
          startIndex={galleryIndex}
          onClose={() => setGalleryIndex(null)}
        />
      )}
    </div>
  )
}
