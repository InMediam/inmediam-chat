import { useReducedMotion } from 'framer-motion'
import { useCallback, useLayoutEffect, useRef, useState } from 'react'

import type { MensagemView } from '../../entities/interface'
import { useAnexoUrl } from '../../hooks/use-anexo-url'
import { useDevolverFoco } from '../../hooks/use-devolver-foco'
import { useMidiaDoAnexo } from '../../hooks/use-midia-do-anexo'
import { isVideoSoComSom } from '../../utils/chat-utils'
import { ChatAnexoCarregando } from './chat-anexo-carregando'

interface ChatAnexoVideoProps {
  anexo: MensagemView['anexos'][number]
  // A galeria esconde o próprio Download: o "Baixar vídeo" já está na tela.
  onIndisponivel: () => void
}

// O player da galeria. Ela o recria a cada anexo, e isso já para o vídeo ao
// trocar de anexo ou fechar.
export function ChatAnexoVideo({ anexo, onIndisponivel }: ChatAnexoVideoProps) {
  const [video, setVideo] = useState<HTMLVideoElement | null>(null)
  const [isJaTocou, setIsJaTocou] = useState(false)
  // Só o som numa caixa preta (ver `isVideoSoComSom`): melhor oferecer baixar.
  const [isSoSom, setIsSoSom] = useState(false)
  const isMovimentoReduzido = useReducedMotion()
  const { data: url, isError, refetch } = useAnexoUrl(anexo.url)

  const renovarUrl = useCallback(async () => (await refetch()).data, [refetch])
  const { src, falhou, urlParaBaixar } = useMidiaDoAnexo({
    midia: video,
    url,
    renovarUrl,
  })

  const urlDaFalha = isSoSom ? src : urlParaBaixar
  // Uma busca que falha em segundo plano não derruba o player que já tem URL:
  // a falha do próprio vídeo chega pelo `falhou`.
  const isReproducaoIndisponivel = isSoSom || falhou || (isError && !src)

  // De layout: o Download do cabeçalho sai antes da pintura, sem aparecer junto
  // com o "Baixar vídeo" nem por um quadro.
  useLayoutEffect(
    function avisarQueNaoToca() {
      if (isReproducaoIndisponivel) onIndisponivel()
    },
    [isReproducaoIndisponivel, onIndisponivel],
  )

  // O player com o foco some na falha: o foco vai para o aviso, e não para trás
  // da galeria.
  const avisoRef = useRef<HTMLDivElement>(null)
  useDevolverFoco({
    aberto: !isReproducaoIndisponivel,
    alvoRef: avisoRef,
    alvoHabilitado: true,
  })

  if (isReproducaoIndisponivel) {
    return (
      <div
        ref={avisoRef}
        tabIndex={-1}
        className="flex flex-col items-center gap-3 rounded-xl bg-white/10 px-12 py-10 text-center text-white outline-none"
      >
        <p>Não foi possível tocar este vídeo.</p>
        {urlDaFalha && (
          <a
            href={urlDaFalha}
            target="_blank"
            rel="noopener noreferrer"
            className="underline"
          >
            Baixar vídeo
          </a>
        )}
      </div>
    )
  }

  // Abrir a galeria é o gesto que deixa tocar com som. Depois do primeiro play,
  // quem decide se volta a tocar com a URL renovada é o `useMidiaDoAnexo`.
  return (
    <div className="relative">
      {!src && <ChatAnexoCarregando rotulo="Carregando vídeo" />}
      <video
        ref={setVideo}
        controls
        autoPlay={!isJaTocou && !isMovimentoReduzido}
        onPlay={() => setIsJaTocou(true)}
        onLoadedMetadata={(event) => {
          if (isVideoSoComSom(event.currentTarget)) setIsSoSom(true)
        }}
        playsInline
        preload="metadata"
        src={src}
        aria-label="Vídeo do anexo"
        className="max-h-[80vh] min-h-64 min-w-[min(16rem,calc(100vw_-_8rem))] max-w-full rounded-lg bg-black"
      />
    </div>
  )
}
