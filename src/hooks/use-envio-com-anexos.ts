import type { InfiniteData, QueryClient } from '@tanstack/react-query'
import { useQueryClient } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import { useCallback } from 'react'
import { toast } from 'sonner'

import { useChatHttp } from '../adapter/use-chat-http'
import type { ChatHttp } from '../api/chat-http'
import type { GetMensagensResponse } from '../api/get-mensagens'
import { getMensagens } from '../api/get-mensagens'
import type { AnexoRef } from '../api/send-mensagem'
import { sendMensagem } from '../api/send-mensagem'
import { subirAnexosDaMensagem } from '../api/subir-anexos-da-mensagem'
import type { EnvioComAnexos } from '../contexts/chamados-chat-context'
import type { MensagemItem } from '../entities/interface'
import { getUploadErrorMessage } from '../utils/get-upload-error-message'
import { avisarFalhaAoEnviar } from './avisar-falha-ao-enviar'
import type { AnexoPreview } from './use-chamado-anexos'
import { revogarPrevias } from './use-chamado-anexos'
import { appendMensagemToCache } from './use-chamado-cache'
import { chamadoMensagensQueryKey } from './use-chamado-mensagens'
import { useChamadosChat } from './use-chamados-chat'

let proximoId = 1

type EnvioParaComparar = Pick<
  EnvioComAnexos,
  'ultimoIdAntes' | 'texto' | 'previews'
>

type Retomada = Pick<
  EnvioComAnexos,
  'ultimoIdAntes' | 'anexos' | 'isSemResposta'
>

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

function maiorIdNaConversa(queryClient: QueryClient, chamadoId: number) {
  const conversa = queryClient.getQueryData<InfiniteData<GetMensagensResponse>>(
    chamadoMensagensQueryKey(chamadoId),
  )
  // Sem a conversa carregada não há como saber o que é novo: nada casa.
  if (!conversa) return Number.POSITIVE_INFINITY
  const ids = conversa.pages.flatMap((page) => page.data.map((m) => m.id))
  return Math.max(0, ...ids)
}

async function buscarMaiorId(http: ChatHttp, chamadoId: number) {
  const { data } = await getMensagens(http, { chamadoId })
  return Math.max(0, ...data.map((mensagem) => mensagem.id))
}

// Lança quando nem a conferência consegue resposta.
async function conferirGravada(
  http: ChatHttp,
  chamadoId: number,
  envio: EnvioParaComparar,
) {
  const { data } = await getMensagens(http, { chamadoId })
  return data.find((mensagem) => isMensagemDoEnvio(mensagem, envio))
}

// Devolve os anexos subidos, ou `null` se o upload falhou ou foi cancelado (a
// falha já foi avisada).
async function subirOuDesistir(
  http: ChatHttp,
  chamadoId: number,
  previews: AnexoPreview[],
  options: { signal: AbortSignal; onProgress: (progresso: number) => void },
): Promise<AnexoRef[] | null> {
  try {
    const anexos = await subirAnexosDaMensagem(
      http,
      chamadoId,
      previews.map((preview) => preview.file),
      options,
    )
    // O clique pode chegar depois do último byte e antes de gravar.
    return options.signal.aborted ? null : anexos
  } catch (error) {
    if (!options.signal.aborted) {
      toast.error(
        getUploadErrorMessage(
          error,
          'Erro ao fazer upload dos anexos. Tente novamente.',
        ),
      )
    }
    return null
  }
}

async function gravar(
  http: ChatHttp,
  chamadoId: number,
  envio: EnvioParaComparar,
  anexos: AnexoRef[],
): Promise<Gravacao> {
  try {
    const response = await sendMensagem(http, {
      chamadoId,
      texto: envio.texto || undefined,
      anexos,
    })
    return { mensagem: response.data }
  } catch (erro) {
    if (!isAxiosError(erro) || erro.response) {
      return { erro, isSemResposta: false }
    }
    // Sem resposta, o servidor pode ter gravado: tentar de novo duplicaria.
    try {
      const mensagem = await conferirGravada(http, chamadoId, envio)
      return mensagem ? { mensagem } : { erro, isSemResposta: false }
    } catch {
      return { erro, isSemResposta: true }
    }
  }
}

// A mensagem com anexos sobe numa bolha na conversa, e o campo fica livre. O
// envio segue mesmo com o painel recriado: tudo passa pelo estado do chamado.
export function useEnvioComAnexos() {
  const queryClient = useQueryClient()
  const http = useChatHttp()
  const { envioComAnexos, atualizarEnvioComAnexos, lerEnvioComAnexos } =
    useChamadosChat()

  const enviarComAnexos = useCallback(
    async (
      chamadoId: number,
      texto: string,
      previews: AnexoPreview[],
      retomada?: Retomada,
    ) => {
      const id = proximoId++
      const controller = new AbortController()
      const envio: EnvioParaComparar = {
        ultimoIdAntes:
          retomada?.ultimoIdAntes ?? maiorIdNaConversa(queryClient, chamadoId),
        texto,
        previews,
      }

      // Só mexe no próprio envio: um concluído, descartado ou trocado por
      // "Tentar de novo" não volta.
      const isAtivo = () => lerEnvioComAnexos(chamadoId)?.id === id
      const atualizar = (mudanca: Partial<EnvioComAnexos>) =>
        atualizarEnvioComAnexos(chamadoId, (atual) =>
          atual?.id === id ? { ...atual, ...mudanca } : atual,
        )
      const falhar = (isSemResposta = false) =>
        atualizar({ situacao: 'falhou', isSemResposta })
      const concluir = (mensagem: MensagemItem) => {
        appendMensagemToCache(queryClient, chamadoId, mensagem)
        atualizarEnvioComAnexos(chamadoId, (atual) =>
          atual?.id === id ? null : atual,
        )
        revogarPrevias(previews)
      }

      atualizarEnvioComAnexos(chamadoId, () => ({
        ...envio,
        id,
        progresso: retomada?.anexos ? 100 : 0,
        situacao: retomada?.anexos ? 'gravando' : 'enviando',
        // Na hora, e não quando o upload desiste: o pedido dos links não
        // tem como ser interrompido.
        cancelar: () => {
          controller.abort()
          falhar()
        },
        anexos: retomada?.anexos ?? null,
        isSemResposta: false,
      }))

      if (retomada?.isSemResposta) {
        const conferencia = await conferirGravada(http, chamadoId, envio).then(
          (mensagem) => ({ mensagem }),
          () => null,
        )
        if (!conferencia) {
          if (!isAtivo()) return
          toast.error(
            'Não foi possível conferir se a mensagem foi enviada. Tente de novo.',
          )
          falhar(true)
          return
        }
        if (conferencia.mensagem) {
          concluir(conferencia.mensagem)
          return
        }
      }

      const anexos =
        retomada?.anexos ??
        (await subirOuDesistir(http, chamadoId, previews, {
          signal: controller.signal,
          onProgress: (progresso) => atualizar({ progresso }),
        }))
      if (!anexos) {
        falhar()
        return
      }
      atualizar({ anexos, progresso: 100, situacao: 'gravando' })

      // Sem este id, a conferência de um POST sem resposta não acha a mensagem.
      if (!Number.isFinite(envio.ultimoIdAntes)) {
        try {
          envio.ultimoIdAntes = await buscarMaiorId(http, chamadoId)
        } catch (erro) {
          if (!isAtivo()) return
          avisarFalhaAoEnviar(queryClient, erro, chamadoId)
          falhar()
          return
        }
        atualizar({ ultimoIdAntes: envio.ultimoIdAntes })
      }

      const gravacao = await gravar(http, chamadoId, envio, anexos)
      if ('mensagem' in gravacao) {
        concluir(gravacao.mensagem)
        return
      }
      // A bolha já saiu (a mensagem chegou pelo tempo real): nada a avisar.
      if (!isAtivo()) return
      avisarFalhaAoEnviar(queryClient, gravacao.erro, chamadoId)
      falhar(gravacao.isSemResposta)
    },
    [http, queryClient, atualizarEnvioComAnexos, lerEnvioComAnexos],
  )

  const tirarBolha = useCallback(
    (chamadoId: number) => {
      const envio = lerEnvioComAnexos(chamadoId)
      if (envio) revogarPrevias(envio.previews)
      atualizarEnvioComAnexos(chamadoId, () => null)
    },
    [lerEnvioComAnexos, atualizarEnvioComAnexos],
  )

  function tentarDeNovo(chamadoId: number) {
    const envio = lerEnvioComAnexos(chamadoId)
    if (envio?.situacao !== 'falhou') return
    enviarComAnexos(chamadoId, envio.texto, envio.previews, envio)
  }

  function descartar(chamadoId: number) {
    if (lerEnvioComAnexos(chamadoId)?.situacao === 'falhou') {
      tirarBolha(chamadoId)
    }
  }

  return {
    envioComAnexos,
    enviarComAnexos,
    tentarDeNovo,
    descartar,
    tirarBolha,
  }
}
