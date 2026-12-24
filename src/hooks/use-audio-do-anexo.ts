import { useEffect, useRef, useState } from 'react'

import { isMidiaDaVez, useUmaMidiaPorVez } from './use-uma-midia-por-vez'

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
 * - um áudio por vez: começar este pausa o que estava tocando;
 * - corrige a duração `Infinity` que o Chrome informa para WebM gravado no
 *   navegador, pulando para o fim para ele calcular e voltando em seguida. Só
 *   no primeiro play: pular para o fim baixa o arquivo inteiro, e a conversa
 *   pode ter muitos áudios na tela.
 */
export function useAudioDoAnexo({
  audio,
  url,
  renovarUrl,
}: UseAudioDoAnexoOptions) {
  const [src, setSrc] = useState<string | undefined>()
  const [falha, setFalha] = useState<Falha | null>(null)

  if (src === undefined && url !== undefined) setSrc(url)

  // A volta a tocar depois da URL renovada depende de saber qual é a da vez.
  useUmaMidiaPorVez(audio)

  const retomadaRef = useRef<Retomada | null>(null)
  const ultimaRenovacaoRef = useRef<number | null>(null)
  const isCorrigindoDuracaoRef = useRef(false)
  const isDuracaoPendenteRef = useRef(false)

  useEffect(() => {
    if (!audio) return

    const retomar = (depoisDeCorrigir: boolean) => {
      const retomada = retomadaRef.current
      retomadaRef.current = null

      if (retomada) audio.currentTime = retomada.posicao
      else if (depoisDeCorrigir) audio.currentTime = 0

      // Sem gesto da pessoa, o navegador pode recusar o play; o áudio fica
      // pausado no ponto certo e basta tocar de novo. Se outro áudio ou a
      // gravação começou durante a espera, ele fica parado.
      if (retomada?.tocando && isMidiaDaVez(audio)) {
        audio.play().catch(() => {})
      }
    }

    const corrigirDuracao = () => {
      isCorrigindoDuracaoRef.current = true
      audio.currentTime = Number.MAX_SAFE_INTEGER
    }

    // A pessoa deu play: depois da correção, o áudio volta ao ponto e toca.
    const corrigirDuracaoTocando = () => {
      retomadaRef.current = { posicao: audio.currentTime, tocando: true }
      corrigirDuracao()
    }

    const handleLoadedMetadata = () => {
      if (audio.duration !== Infinity) {
        retomar(false)
        return
      }
      // A URL renovada no meio da reprodução corrige já, para retomar. O
      // play que veio antes dos metadados (o iPhone ignora o `preload`) também.
      if (retomadaRef.current) corrigirDuracao()
      else if (!audio.paused) corrigirDuracaoTocando()
      else isDuracaoPendenteRef.current = true
    }

    const handlePlay = () => {
      if (!isDuracaoPendenteRef.current) return

      isDuracaoPendenteRef.current = false
      // O navegador pode ter achado a duração sozinho enquanto esperava.
      if (!Number.isFinite(audio.duration)) corrigirDuracaoTocando()
    }

    // Pausado durante a correção (pela pessoa ou por outro áudio que começou),
    // ele não volta a tocar sozinho. O salto até o fim também pausa, mas como
    // fim do áudio.
    const handlePause = () => {
      const retomada = retomadaRef.current
      if (isCorrigindoDuracaoRef.current && retomada && !audio.ended) {
        retomada.tocando = false
      }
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
      // No meio da correção, a posição atual é a do salto até o fim: vale a
      // que foi guardada antes dele.
      if (isCorrigindoDuracaoRef.current) {
        isCorrigindoDuracaoRef.current = false
      } else {
        retomadaRef.current = {
          posicao: audio.currentTime,
          tocando: !audio.paused,
        }
      }

      const srcQueFalhou = audio.getAttribute('src')
      const nova = await renovarUrl().catch(() => undefined)

      if (nova === undefined || nova === srcQueFalhou) setFalha({})
      else setSrc(nova)
    }

    audio.addEventListener('loadedmetadata', handleLoadedMetadata)
    audio.addEventListener('durationchange', handleDurationChange)
    audio.addEventListener('play', handlePlay)
    audio.addEventListener('pause', handlePause)
    audio.addEventListener('error', handleError)

    return () => {
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata)
      audio.removeEventListener('durationchange', handleDurationChange)
      audio.removeEventListener('play', handlePlay)
      audio.removeEventListener('pause', handlePause)
      audio.removeEventListener('error', handleError)
    }
  }, [audio, renovarUrl])

  return {
    src,
    falhou: falha !== null,
    urlParaBaixar: falha?.urlParaBaixar,
  }
}
