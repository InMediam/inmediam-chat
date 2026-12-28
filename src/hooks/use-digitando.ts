import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'

import { useChatAdapter } from '../adapter/use-chat-adapter'
import type { ParticipanteTipo } from '../entities/tipo-participante'
import { useChamadoMensagens } from './use-chamado-mensagens'
import { chamadoCanal } from './use-chamado-mensagens-realtime'

// Cada atividade tem o próprio evento: uma versão anterior do pacote, que só
// conhece o "digitando", ignora os outros em vez de mostrá-los errado.
const ATIVIDADES = ['digitando', 'gravando'] as const
export type AtividadeDoOutroLado = (typeof ATIVIDADES)[number]

// A gravação cancelada não traz mensagem que desligue o aviso: sem este evento,
// o "gravando áudio…" ficaria até expirar.
const PAROU_DE_GRAVAR = 'parou-de-gravar'
type EventoDeAviso = AtividadeDoOutroLado | typeof PAROU_DE_GRAVAR
const EVENTOS: EventoDeAviso[] = [...ATIVIDADES, PAROU_DE_GRAVAR]

const AVISO_INTERVALO_MS = 3000
const AVISO_EXPIRA_MS = 5000

interface AvisoDeAtividade {
  tipo: ParticipanteTipo
  id: number
}

function useEnviarAviso(chamadoId: number | null) {
  const { currentUser, getRealtime } = useChatAdapter()

  return useCallback(
    (evento: EventoDeAviso) => {
      if (chamadoId === null || !currentUser) return false

      const aviso: AvisoDeAtividade = {
        tipo: currentUser.tipo,
        id: currentUser.id,
      }
      getRealtime()
        ?.private(chamadoCanal(chamadoId))
        .whisper?.(evento, { ...aviso })
      return true
    },
    [chamadoId, currentUser, getRealtime],
  )
}

/** Devolve `avisar()`, que manda no máximo um aviso a cada 3 s. */
export function useAvisarDigitando(chamadoId: number | null) {
  const enviarAviso = useEnviarAviso(chamadoId)
  const ultimoAvisoRef = useRef<{ chamadoId: number; em: number } | null>(null)

  return useCallback(
    function avisar() {
      if (chamadoId === null) return

      const agora = Date.now()
      const ultimo = ultimoAvisoRef.current
      if (
        ultimo?.chamadoId === chamadoId &&
        agora - ultimo.em < AVISO_INTERVALO_MS
      ) {
        return
      }

      if (enviarAviso('digitando')) {
        ultimoAvisoRef.current = { chamadoId, em: agora }
      }
    },
    [chamadoId, enviarAviso],
  )
}

/**
 * Enquanto `isGravando`, avisa o outro lado na hora e de novo a cada 3 s, e
 * avisa quando para. Na digitação quem dispara o aviso são as teclas; na
 * gravação não há teclas, então o aviso vem de um relógio.
 */
export function useAvisarGravando(
  chamadoId: number | null,
  isGravando: boolean,
) {
  const enviarAviso = useEnviarAviso(chamadoId)

  // De layout: ao trocar de chamado, o aviso de que parou sai antes de a
  // conversa deixar o canal, que é um efeito comum.
  useLayoutEffect(
    function avisarEnquantoGrava() {
      if (!isGravando) return

      enviarAviso('gravando')
      const relogio = window.setInterval(
        () => enviarAviso('gravando'),
        AVISO_INTERVALO_MS,
      )
      return () => {
        window.clearInterval(relogio)
        enviarAviso(PAROU_DE_GRAVAR)
      }
    },
    [isGravando, enviarAviso],
  )
}

/**
 * Diz o que o outro lado está fazendo no chamado: digitando, gravando ou nada
 * (`null`). Vale o aviso mais recente. Desliga 5 s depois do último aviso, ou
 * na hora em que chega uma mensagem dele.
 */
export function useAtividadeDoOutroLado(
  chamadoId: number | null,
): AtividadeDoOutroLado | null {
  const { currentUser, getRealtime } = useChatAdapter()
  const ultimaDoOutroLadoId = useUltimaMensagemDoOutroLadoId(chamadoId)
  const [aviso, setAviso] = useState<{
    atividade: AtividadeDoOutroLado
    chamadoId: number
    ultimaDoOutroLadoId: number | null
  } | null>(null)

  useEffect(
    function ouvirAvisos() {
      if (chamadoId === null) return

      const channel = getRealtime()?.private(chamadoCanal(chamadoId))
      if (!channel?.listenForWhisper) return

      // O payload é montado pelo navegador de quem avisa: só serve para
      // ignorar o próprio usuário, nunca para exibir.
      const ouvintes = EVENTOS.map((evento) => {
        const ouvinte = (payload?: Partial<AvisoDeAtividade>) => {
          const isProprioUsuario =
            payload?.tipo === currentUser?.tipo &&
            payload?.id === currentUser?.id
          if (isProprioUsuario) return

          if (evento === PAROU_DE_GRAVAR) {
            setAviso((atual) =>
              atual?.atividade === 'gravando' ? null : atual,
            )
            return
          }
          setAviso({ atividade: evento, chamadoId, ultimaDoOutroLadoId })
        }
        channel.listenForWhisper?.(evento, ouvinte)
        return { evento, ouvinte }
      })

      // Quem entra e sai do canal é o useChamadoMensagensRealtime; aqui só
      // saem os próprios ouvintes, passados pelo nome para não levar os outros.
      return () => {
        ouvintes.forEach(({ evento, ouvinte }) =>
          channel.stopListeningForWhisper?.(evento, ouvinte),
        )
      }
    },
    [chamadoId, currentUser, getRealtime, ultimaDoOutroLadoId],
  )

  useEffect(
    function expirarAviso() {
      if (!aviso) return
      const timeout = window.setTimeout(() => setAviso(null), AVISO_EXPIRA_MS)
      return () => window.clearTimeout(timeout)
    },
    [aviso],
  )

  // Uma mensagem nova do outro lado troca o id e desliga o aviso anterior.
  const isAvisoValido =
    aviso !== null &&
    aviso.chamadoId === chamadoId &&
    aviso.ultimaDoOutroLadoId === ultimaDoOutroLadoId
  return isAvisoValido ? aviso.atividade : null
}

function useUltimaMensagemDoOutroLadoId(chamadoId: number | null) {
  // Só lê o cache: quem busca as mensagens é o feed da conversa.
  const { messages } = useChamadoMensagens(chamadoId, false)

  for (let i = messages.length - 1; i >= 0; i--) {
    if (!messages[i].remetente.is_me) return messages[i].id
  }

  return null
}
