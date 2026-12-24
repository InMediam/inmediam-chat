import { cn } from '@inmediam/ui'

import { isVideoSoComSom } from '../../utils/chat-utils'

interface ChatAnexoQuadroProps {
  url: string
  // O vídeo que dá erro ou abre só com o som: quem usa mostra um ícone.
  onSemImagem: () => void
  className?: string
}

// O primeiro quadro de um vídeo, sem controles.
export function ChatAnexoQuadro({
  url,
  onSemImagem,
  className,
}: ChatAnexoQuadroProps) {
  return (
    <video
      // O `#t=0.1` faz o Safari desenhar o quadro, que com `preload` só de
      // metadados ele deixa em branco. O fragmento não vai para o servidor.
      src={`${url}#t=0.1`}
      aria-hidden
      data-testid="chat-anexo-quadro"
      muted
      playsInline
      preload="metadata"
      onError={onSemImagem}
      onLoadedMetadata={(event) => {
        if (isVideoSoComSom(event.currentTarget)) onSemImagem()
      }}
      className={cn(
        'pointer-events-none h-full w-full object-cover',
        className,
      )}
    />
  )
}
