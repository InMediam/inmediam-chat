import type { InfiniteData, QueryClient } from '@tanstack/react-query'

import type { ChatHttp } from '../api/chat-http'
import { getMensagens, type GetMensagensResponse } from '../api/get-mensagens'
import { MENSAGEM_TIPO } from '../entities/enum'
import type { MensagemItem } from '../entities/interface'
import {
  appendMensagemToCache,
  substituirMensagemNoCache,
  temMensagem,
} from './use-chamado-cache'
import { chamadoMensagensQueryKey } from './use-chamado-mensagens'

interface ReceberMensagemOptions {
  queryClient: QueryClient
  http: ChatHttp
  chamadoId: number
  mensagem: MensagemItem
}

// Roda `acao` quando a busca da conversa em andamento terminar. Sem busca em
// andamento, não faz nada.
function depoisDaBuscaEmAndamento(
  queryClient: QueryClient,
  chamadoId: number,
  acao: () => void,
) {
  const query = queryClient
    .getQueryCache()
    .find({ queryKey: chamadoMensagensQueryKey(chamadoId), exact: true })
  if (query?.state.fetchStatus !== 'fetching') return

  const pararDeOuvir = queryClient.getQueryCache().subscribe((event) => {
    if (event.query !== query) return
    // Removida do cache no meio da busca, ela nunca termina: só para de ouvir.
    if (event.type === 'removed') {
      pararDeOuvir()
      return
    }
    if (query.state.fetchStatus === 'fetching') return
    pararDeOuvir()
    acao()
  })
}

// Uma busca da conversa em andamento (como a de mensagens antigas) grava o
// cache ao terminar, por cima da mensagem que entrou nesse meio-tempo: quando
// ela termina, a mensagem entra de novo.
function porNaConversa(
  queryClient: QueryClient,
  chamadoId: number,
  mensagem: MensagemItem,
) {
  appendMensagemToCache(queryClient, chamadoId, mensagem)
  depoisDaBuscaEmAndamento(queryClient, chamadoId, () =>
    appendMensagemToCache(queryClient, chamadoId, mensagem),
  )
}

/**
 * Entrada das mensagens que chegam pelo tempo real. O evento da API não traz os
 * anexos, então a mensagem que chega sem a lista pode ter anexo: o texto, se
 * houver, entra na hora, e a página mais recente, que traz a mensagem
 * completa, é buscada para pôr os anexos. Mensagem sem texto e sem anexo não
 * existe (a API exige um dos dois): sem texto, ela só aparece com a busca. Se
 * o evento passar a trazer os anexos, a mensagem entra direto.
 *
 * A busca é só da página mais recente, e não um recarregamento da conversa:
 * recarregar cancelaria a busca de mensagens antigas que a pessoa pediu ao
 * rolar.
 */
export async function receberMensagemDoTempoReal(
  options: ReceberMensagemOptions,
) {
  const { queryClient, http, chamadoId, mensagem } = options
  const hasTexto = Boolean(mensagem.texto)
  const hasAnexos = (mensagem.anexos?.length ?? 0) > 0
  // Mensagem de sistema nunca tem anexo.
  const isCompleta =
    hasAnexos ||
    (hasTexto &&
      (mensagem.anexos !== undefined ||
        mensagem.tipo === MENSAGEM_TIPO.SISTEMA))

  if (isCompleta) {
    porNaConversa(queryClient, chamadoId, mensagem)
    return
  }

  const queryKey = chamadoMensagensQueryKey(chamadoId)
  const conversa =
    queryClient.getQueryData<InfiniteData<GetMensagensResponse>>(queryKey)

  if (!conversa) {
    // Abrindo pela primeira vez: a resposta pode ter sido montada antes da
    // mensagem existir. Terminada a busca, tenta de novo. Sem busca, a conversa
    // traz tudo quando abrir.
    depoisDaBuscaEmAndamento(queryClient, chamadoId, () => {
      receberMensagemDoTempoReal(options)
    })
    return
  }

  // A que já tem a mensagem (como a que esta tela acabou de enviar) não precisa
  // de nada.
  if (temMensagem(conversa, mensagem.id)) return

  if (hasTexto) porNaConversa(queryClient, chamadoId, mensagem)

  try {
    // A mesma mensagem chega pelo canal do chamado e pelo da pessoa: o
    // `fetchQuery` junta as duas buscas numa só enquanto ela está em andamento.
    const { data } = await queryClient.fetchQuery({
      queryKey: ['mensagens-mais-recentes', chamadoId],
      queryFn: () => getMensagens(http, { chamadoId }),
      staleTime: 0,
      gcTime: 0,
    })
    const completa = data.find((item) => item.id === mensagem.id)
    if (completa) {
      substituirMensagemNoCache(queryClient, chamadoId, completa)
      porNaConversa(queryClient, chamadoId, completa)
      return
    }
  } catch {
    // Segue para o recarregamento.
  }

  queryClient.invalidateQueries({ queryKey })
}
