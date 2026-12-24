import { useState } from 'react'

import type { MensagemView } from '../../entities/interface'
import { ANEXO_TIPO, getAnexoTipo } from '../../entities/tipo-anexo'
import { MAX_ANEXOS } from '../../hooks/use-chamado-anexos'
import { ChatAnexoAudio } from './chat-anexo-audio'
import { ChatAnexoGallery } from './chat-anexo-gallery'
import { ChatAnexoThumb } from './chat-anexo-thumb'

interface ChatAnexoListProps {
  anexos: MensagemView['anexos']
}

function isAudio(anexo: MensagemView['anexos'][number]) {
  return getAnexoTipo(anexo.mime) === ANEXO_TIPO.AUDIO
}

function isImagemOuVideo(anexo: MensagemView['anexos'][number]) {
  const tipo = getAnexoTipo(anexo.mime)
  return tipo === ANEXO_TIPO.IMAGEM || tipo === ANEXO_TIPO.VIDEO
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

// Imagens, vídeos e documentos lado a lado, e a galeria. Cada mensagem tem
// até 4; a antiga com mais mostra o "+N" na quarta miniatura.
function ChatAnexoMiniaturas({ anexos }: ChatAnexoListProps) {
  const [galleryIndex, setGalleryIndex] = useState<number | null>(null)

  const visiveis = anexos.slice(0, MAX_ANEXOS)
  const ocultos = anexos.length - visiveis.length
  // Sozinha, a miniatura de 64 px some na bolha; o documento não tem o que
  // mostrar maior.
  const isDestaque = anexos.length === 1 && isImagemOuVideo(anexos[0])

  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 first:mt-0">
      {visiveis.map((anexo, index) => (
        <ChatAnexoThumb
          key={anexo.url + index}
          anexo={anexo}
          ocultos={index === visiveis.length - 1 ? ocultos : 0}
          isDestaque={isDestaque}
          onClick={() => setGalleryIndex(index)}
        />
      ))}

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
