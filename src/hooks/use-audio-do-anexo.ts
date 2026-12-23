import { useEffect, useRef, useState } from 'react'

interface UseAudioDoAnexoOptions {
  // O elemento, e não um ref: o player pode sumir e voltar (por exemplo, depois
  // de uma falha), e os eventos precisam ir para o elemento que está na tela.
  audio: HTMLAudioElement | null
  url: string | undefined
  renovarUrl: () => Promise<string | undefined>
}

// A URL assinada dura 10 min: duas expirações legítimas nunca ficam a menos de
// 1 min uma da outra. Erro de novo antes disso é defeito do arquivo, e renovar
// não resolve.
const INTERVALO_MINIMO_ENTRE_RENOVACOES_MS = 60_000

interface Falha {
  // Só quando a URL é nova: a expirada daria acesso negado.
  urlParaBaixar?: string
}

interface Retomada {
  posicao: number
  tocando: boolean
}

/**
 * Mantém tocável o áudio de um anexo, que vem por URL assinada de curta
 * duração:
 * - segura a URL que está no player, porque trocar o `src` no meio da
 *   reprodução volta o áudio ao início;
 * - quando a URL expira (erro no player), pede outra e retoma do mesmo ponto;
 *   se a nova também falhar em menos de 1 min, desiste e devolve `falhou`, com
 *   `urlParaBaixar` só quando essa URL é nova (a expirada daria acesso negado);
 * - corrige a duração `Infinity` que o Chrome informa para WebM gravado no
 *   navegador, pulando para o fim para ele calcular e voltando em seguida.
 */
export function useAudioDoAnexo({
  audio,
  url,
  renovarUrl,
}: UseAudioDoAnexoOptions) {
  const [src, setSrc] = useState<string | undefined>()
  const [falha, setFalha] = useState<Falha | null>(null)

  if (src === undefined && url !== undefined) setSrc(url)

  const retomadaRef = useRef<Retomada | null>(null)
  const ultimaRenovacaoRef = useRef<number | null>(null)
  const isCorrigindoDuracaoRef = useRef(false)

  useEffect(() => {
    if (!audio) return

    const retomar = (depoisDeCorrigir: boolean) => {
      const retomada = retomadaRef.current
      retomadaRef.current = null

      if (retomada) audio.currentTime = retomada.posicao
      else if (depoisDeCorrigir) audio.currentTime = 0

      // Sem gesto da pessoa, o navegador pode recusar o play; o áudio fica
      // pausado no ponto certo e basta tocar de novo.
      if (retomada?.tocando) audio.play().catch(() => {})
    }

    const handleLoadedMetadata = () => {
      if (audio.duration === Infinity) {
        isCorrigindoDuracaoRef.current = true
        audio.currentTime = Number.MAX_SAFE_INTEGER
        return
      }
      retomar(false)
    }

    const handleDurationChange = () => {
      if (!isCorrigindoDuracaoRef.current) return
      if (!Number.isFinite(audio.duration)) return

      isCorrigindoDuracaoRef.current = false
      retomar(true)
    }

    const handleError = async () => {
      const ultima = ultimaRenovacaoRef.current
      if (
        ultima !== null &&
        Date.now() - ultima < INTERVALO_MINIMO_ENTRE_RENOVACOES_MS
      ) {
        setFalha({ urlParaBaixar: audio.getAttribute('src') ?? undefined })
        return
      }
      ultimaRenovacaoRef.current = Date.now()
      retomadaRef.current = {
        posicao: audio.currentTime,
        tocando: !audio.paused,
      }

      const srcQueFalhou = audio.getAttribute('src')
      const nova = await renovarUrl().catch(() => undefined)

      if (nova === undefined || nova === srcQueFalhou) setFalha({})
      else setSrc(nova)
    }

    audio.addEventListener('loadedmetadata', handleLoadedMetadata)
    audio.addEventListener('durationchange', handleDurationChange)
    audio.addEventListener('error', handleError)

    return () => {
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata)
      audio.removeEventListener('durationchange', handleDurationChange)
      audio.removeEventListener('error', handleError)
    }
  }, [audio, renovarUrl])

  return {
    src,
    falhou: falha !== null,
    urlParaBaixar: falha?.urlParaBaixar,
  }
}
