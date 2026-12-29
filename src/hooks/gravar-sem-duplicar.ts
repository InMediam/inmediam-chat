import type { InfiniteData, QueryClient } from '@tanstack/react-query'
import { isAxiosError } from 'axios'

import type { ChatHttp } from '../api/chat-http'
import type { GetMensagensResponse } from '../api/get-mensagens'
import { getMensagens } from '../api/get-mensagens'
import type { AnexoRef } from '../api/send-mensagem'
import { sendMensagem } from '../api/send-mensagem'
import type { MensagemItem } from '../entities/interface'
import { chamadoMensagensQueryKey } from './use-chamado-mensagens'

export const FALHA_AO_CONFERIR =
  'Não foi possível conferir se a mensagem foi enviada. Tente de novo.'

// O que identifica a mensagem deste envio entre as da conversa.
export interface EnvioParaComparar {
  // O maior id na conversa quando a mensagem saiu: a dela vem depois.
  ultimoIdAntes: number
  texto: string
  previews: { file: File }[]
}

// O que "Tentar de novo" precisa saber da tentativa que falhou.
export interface Retomada {
  ultimoIdAntes: number
  // Os anexos que já subiram: tentar de novo refaz só a gravação.
  anexos: AnexoRef[] | null
  // A gravação ficou sem resposta e a mensagem não foi achada na conversa, mas
  // ainda pode aparecer: tentar de novo confere antes de gravar.
  isSemResposta: boolean
}

type Gravacao =
  { mensagem: MensagemItem } | { erro: unknown; isSemResposta: boolean }

function assinaturaDosAnexos(anexos: { mime: string; bytes: number }[]) {
  return anexos
    .map(({ mime, bytes }) => `${mime}:${bytes}`)
    .sort()
    .join(',')
}

// A mensagem gravada para este envio: a pessoa, o texto e os anexos (tipo e
// tamanho) batem, e ela é mais nova que tudo o que havia na conversa ao enviar.
export function isMensagemDoEnvio(
  mensagem: MensagemItem,
  envio: EnvioParaComparar,
) {
  return (
    mensagem.id > envio.ultimoIdAntes &&
    mensagem.remetente.is_me &&
    (mensagem.texto ?? '') === envio.texto &&
    assinaturaDosAnexos(mensagem.anexos ?? []) ===
      assinaturaDosAnexos(
        envio.previews.map(({ file }) => ({
          mime: file.type,
          bytes: file.size,
        })),
      )
  )
}

export function maiorIdNaConversa(queryClient: QueryClient, chamadoId: number) {
  const conversa = queryClient.getQueryData<InfiniteData<GetMensagensResponse>>(
    chamadoMensagensQueryKey(chamadoId),
  )
  // Sem a conversa carregada não há como saber o que é novo: nada casa.
  if (!conversa) return Number.POSITIVE_INFINITY
  const ids = conversa.pages.flatMap((page) => page.data.map((m) => m.id))
  return Math.max(0, ...ids)
}

export async function buscarMaiorId(http: ChatHttp, chamadoId: number) {
  const { data } = await getMensagens(http, { chamadoId })
  return Math.max(0, ...data.map((mensagem) => mensagem.id))
}

// Lança quando nem a conferência consegue resposta.
export async function conferirGravada(
  http: ChatHttp,
  chamadoId: number,
  envio: EnvioParaComparar,
) {
  const { data } = await getMensagens(http, { chamadoId })
  return data.find((mensagem) => isMensagemDoEnvio(mensagem, envio))
}

export async function gravar(
  http: ChatHttp,
  chamadoId: number,
  envio: EnvioParaComparar,
  anexos: AnexoRef[],
): Promise<Gravacao> {
  try {
    const response = await sendMensagem(http, {
      chamadoId,
      texto: envio.texto || undefined,
      anexos: anexos.length > 0 ? anexos : undefined,
    })
    return { mensagem: response.data }
  } catch (erro) {
    // Sem resposta, o servidor pode ter gravado: tentar de novo duplicaria.
    const isSemResposta = isAxiosError(erro) && !erro.response
    const mensagem = isSemResposta
      ? await conferirGravada(http, chamadoId, envio).catch(() => undefined)
      : undefined
    return mensagem ? { mensagem } : { erro, isSemResposta }
  }
}
