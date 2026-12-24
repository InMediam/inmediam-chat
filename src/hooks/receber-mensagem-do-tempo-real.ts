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
  porOuCompletar(queryClient, chamadoId, mensagem)
  depoisDaBuscaEmAndamento(queryClient, chamadoId, () =>
    porOuCompletar(queryClient, chamadoId, mensagem),
  )
}

// A versão com os anexos troca a que só tinha o texto; a só com texto nunca
// troca a completa. Assim, a ordem em que as buscas terminam não importa.
function porOuCompletar(
  queryClient: QueryClient,
  chamadoId: number,
  mensagem: MensagemItem,
) {
  if (mensagem.anexos?.length) {
    substituirMensagemNoCache(queryClient, chamadoId, mensagem)
  }
  appendMensagemToCache(queryClient, chamadoId, mensagem)
}

// A mesma mensagem chega pelo canal do chamado e pelo da pessoa: o
// `fetchQuery` junta as duas buscas numa só enquanto ela está em andamento.
async function buscarMaisRecente(
  queryClient: QueryClient,
  http: ChatHttp,
  chamadoId: number,
) {
  const { data } = await queryClient.fetchQuery({
    queryKey: ['mensagens-mais-recentes', chamadoId],
    queryFn: () => getMensagens(http, { chamadoId }),
    staleTime: 0,
    gcTime: 0,
  })
  return data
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
  const hasListaDeAnexos = mensagem.anexos !== undefined
  // Mensagem de sistema nunca tem anexo.
  const isSistema = mensagem.tipo === MENSAGEM_TIPO.SISTEMA
  const isCompleta = hasAnexos || (hasTexto && (hasListaDeAnexos || isSistema))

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

  const acharNaMaisRecente = async () =>
    (await buscarMaisRecente(queryClient, http, chamadoId)).find(
      (item) => item.id === mensagem.id,
    )

  try {
    // A busca já em andamento pode ter saído antes desta mensagem existir:
    // sem ela na resposta, busca mais uma vez antes de recarregar tudo.
    const completa =
      (await acharNaMaisRecente()) ?? (await acharNaMaisRecente())
    if (completa) {
      porNaConversa(queryClient, chamadoId, completa)
      return
    }
  } catch {
    // Segue para o recarregamento.
  }

  queryClient.invalidateQueries({ queryKey })
}
