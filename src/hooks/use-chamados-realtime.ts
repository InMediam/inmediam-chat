import { type InfiniteData, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'

import type { ChatCurrentUser } from '../adapter/chat-adapter'
import { useChatAdapter } from '../adapter/use-chat-adapter'
import { useChatHttp } from '../adapter/use-chat-http'
import type { GetMensagensResponse } from '../api/get-mensagens'
import type { MensagemTipo } from '../entities/enum'
import { MENSAGEM_TIPO } from '../entities/enum'
import type { AnexoItem, MensagemItem } from '../entities/interface'
import type { ParticipanteTipo } from '../entities/tipo-participante'
import { receberMensagemDoTempoReal } from './receber-mensagem-do-tempo-real'
import { invalidateChamadoStatus } from './use-chamado-cache'
import { chamadoMensagensQueryKey } from './use-chamado-mensagens'

export interface EchoMensagemPayload {
  mensagem: {
    id: number
    tipo: MensagemTipo
    texto: string | null
    chamado_id: number
    remetente: {
      id: number
      nome: string | null
      tipo: ParticipanteTipo
    }
    created_at: string
    readed_at: string | null
    anexos?: AnexoItem[]
  }
}

/**
 * O broadcast é um payload só para todos os ouvintes, então `is_me` não pode
 * vir dele: cada lado resolve comparando a identidade do remetente com a sua.
 * A comparação é pelo par tipo + id porque a conversa nem sempre tem tipos
 * distintos dos dois lados — no chamado para a InMediam ambos são
 * `imobiliaria`.
 */
export function payloadToMensagem(
  payload: EchoMensagemPayload,
  currentUser: ChatCurrentUser | null,
): MensagemItem {
  const { mensagem } = payload

  return {
    id: mensagem.id,
    tipo: mensagem.tipo ?? MENSAGEM_TIPO.USUARIO,
    texto: mensagem.texto,
    remetente: {
      id: mensagem.remetente.id,
      nome: mensagem.remetente.nome,
      tipo: mensagem.remetente.tipo,
      is_me:
        currentUser !== null &&
        mensagem.remetente.tipo === currentUser.tipo &&
        mensagem.remetente.id === currentUser.id,
    },
    created_at: mensagem.created_at,
    readed_at: mensagem.readed_at,
    ...(mensagem.anexos && { anexos: mensagem.anexos }),
  }
}

export function useChamadosRealtime() {
  const queryClient = useQueryClient()
  const http = useChatHttp()
  const { realtimeChannel, getRealtime, onRealtimeReconnect, currentUser } =
    useChatAdapter()

  useEffect(() => {
    if (!realtimeChannel) return

    const realtime = getRealtime()
    if (!realtime) return

    const channel = realtime.private(realtimeChannel)

    const handler = (payload: EchoMensagemPayload) => {
      const chamadoId = payload.mensagem.chamado_id
      const mensagem = payloadToMensagem(payload, currentUser)

      receberMensagemDoTempoReal({ queryClient, http, chamadoId, mensagem })

      // Fora da conversa aberta, só este canal recebe o finalizar e o reabrir;
      // sem invalidar o detalhe, o chamado volta do cache com o status antigo.
      if (mensagem.tipo === MENSAGEM_TIPO.SISTEMA) {
        invalidateChamadoStatus(queryClient, chamadoId)
        return
      }

      queryClient.invalidateQueries({ queryKey: ['chamados', 'lista'] })
    }

    const lidasHandler = (payload: { chamado_id: number }) => {
      const readedAt = new Date().toISOString()

      queryClient.setQueryData<InfiniteData<GetMensagensResponse>>(
        chamadoMensagensQueryKey(payload.chamado_id),
        (old) => {
          if (!old) return old
          let changed = false
          const pages = old.pages.map((page) => ({
            ...page,
            data: page.data.map((m) => {
              if (m.remetente.is_me && m.readed_at === null) {
                changed = true
                return { ...m, readed_at: readedAt }
              }
              return m
            }),
          }))
          return changed ? { ...old, pages } : old
        },
      )
    }

    channel.listen('.mensagem.criada', handler)
    channel.listen('.mensagens.lidas', lidasHandler)

    return () => {
      channel.stopListening('.mensagem.criada')
      channel.stopListening('.mensagens.lidas')
      realtime.leave(realtimeChannel)
    }
  }, [realtimeChannel, getRealtime, http, queryClient, currentUser])

  useEffect(() => {
    if (!onRealtimeReconnect) return

    return onRealtimeReconnect(() => {
      queryClient.invalidateQueries({ queryKey: ['chamado-mensagens'] })
      queryClient.invalidateQueries({ queryKey: ['chamados', 'lista'] })
    })
  }, [onRealtimeReconnect, queryClient])
}
