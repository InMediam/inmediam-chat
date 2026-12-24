import { useCallback, useRef, useState } from 'react'

import type { MensagemView } from '../../entities/interface'
import { useAnexoUrl } from '../../hooks/use-anexo-url'
import { useEntrouNaTela } from '../../hooks/use-entrou-na-tela'
import { useMidiaDoAnexo } from '../../hooks/use-midia-do-anexo'

interface ChatAnexoAudioProps {
  anexo: MensagemView['anexos'][number]
}

export function ChatAnexoAudio({ anexo }: ChatAnexoAudioProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [audio, setAudio] = useState<HTMLAudioElement | null>(null)

  // Como a miniatura, só pede a URL assinada quando o áudio chega perto da
  // tela.
  const isVisible = useEntrouNaTela(containerRef)
  const {
    data: url,
    isError,
    refetch,
  } = useAnexoUrl(anexo.url, { enabled: isVisible })

  const renovarUrl = useCallback(async () => (await refetch()).data, [refetch])
  const { src, falhou, urlParaBaixar } = useMidiaDoAnexo({
    midia: audio,
    url,
    renovarUrl,
  })

  // Uma busca que falha em segundo plano não derruba o player que já tem URL:
  // a falha do próprio áudio chega pelo `falhou`.
  const isReproducaoIndisponivel = falhou || (isError && !src)

  return (
    <div ref={containerRef} className="w-64 max-w-full">
      {isReproducaoIndisponivel ? (
        <p className="text-sm text-tertiary">
          Não foi possível tocar este áudio.
          {urlParaBaixar && (
            <>
              {' '}
              <a
                href={urlParaBaixar}
                target="_blank"
                rel="noopener noreferrer"
                className="underline"
              >
                Baixar áudio
              </a>
            </>
          )}
        </p>
      ) : (
        <audio
          ref={setAudio}
          controls
          preload="metadata"
          src={src}
          aria-label="Mensagem de áudio"
          className="h-10 w-full"
        />
      )}
    </div>
  )
}
