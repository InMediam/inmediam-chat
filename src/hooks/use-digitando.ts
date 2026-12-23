import { useCallback, useEffect, useRef, useState } from 'react'

import { useChatAdapter } from '../adapter/use-chat-adapter'
import type { ParticipanteTipo } from '../entities/tipo-participante'
import { useChamadoMensagens } from './use-chamado-mensagens'
import { chamadoCanal } from './use-chamado-mensagens-realtime'

const EVENTO_DIGITANDO = 'digitando'
const AVISO_INTERVALO_MS = 3000
const DIGITANDO_EXPIRA_MS = 5000

interface AvisoDigitando {
  tipo: ParticipanteTipo
  id: number
}

/** Devolve `avisar()`, que manda no máximo um aviso a cada 3 s. */
export function useAvisarDigitando(chamadoId: number | null) {
  const { currentUser, getRealtime } = useChatAdapter()
  const ultimoAvisoRef = useRef<{ chamadoId: number; em: number } | null>(null)

  return useCallback(
    function avisar() {
      if (chamadoId === null || !currentUser) return

      const agora = Date.now()
      const ultimo = ultimoAvisoRef.current
      if (
        ultimo?.chamadoId === chamadoId &&
        agora - ultimo.em < AVISO_INTERVALO_MS
      ) {
        return
      }

      const aviso: AvisoDigitando = {
        tipo: currentUser.tipo,
        id: currentUser.id,
      }
      getRealtime()
        ?.private(chamadoCanal(chamadoId))
        .whisper?.(EVENTO_DIGITANDO, { ...aviso })
      ultimoAvisoRef.current = { chamadoId, em: agora }
    },
    [chamadoId, currentUser, getRealtime],
  )
}

/**
 * Diz se o outro lado está digitando no chamado. Desliga 5 s depois do último
 * aviso, ou na hora em que chega uma mensagem dele.
 */
export function useOutroLadoDigitando(chamadoId: number | null) {
  const { currentUser, getRealtime } = useChatAdapter()
  const ultimaDoOutroLadoId = useUltimaMensagemDoOutroLadoId(chamadoId)
  const [aviso, setAviso] = useState<{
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
      const ouvinte = (payload?: Partial<AvisoDigitando>) => {
        const isProprioUsuario =
          payload?.tipo === currentUser?.tipo && payload?.id === currentUser?.id
        if (!isProprioUsuario) setAviso({ chamadoId, ultimaDoOutroLadoId })
      }

      channel.listenForWhisper(EVENTO_DIGITANDO, ouvinte)

      // Quem entra e sai do canal é o useChamadoMensagensRealtime; aqui só
      // sai o próprio ouvinte, passado pelo nome para não levar os outros.
      return () => {
        channel.stopListeningForWhisper?.(EVENTO_DIGITANDO, ouvinte)
      }
    },
    [chamadoId, currentUser, getRealtime, ultimaDoOutroLadoId],
  )

  useEffect(
    function expirarAviso() {
      if (!aviso) return
      const timeout = window.setTimeout(
        () => setAviso(null),
        DIGITANDO_EXPIRA_MS,
      )
      return () => window.clearTimeout(timeout)
    },
    [aviso],
  )

  // Uma mensagem nova do outro lado troca o id e desliga o aviso anterior.
  return (
    aviso !== null &&
    aviso.chamadoId === chamadoId &&
    aviso.ultimaDoOutroLadoId === ultimaDoOutroLadoId
  )
}

function useUltimaMensagemDoOutroLadoId(chamadoId: number | null) {
  // Só lê o cache: quem busca as mensagens é o feed da conversa.
  const { messages } = useChamadoMensagens(chamadoId, false)

  for (let i = messages.length - 1; i >= 0; i--) {
    if (!messages[i].remetente.is_me) return messages[i].id
  }

  return null
}
