import { useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'
import { toast } from 'sonner'

import { useChatHttp } from '../adapter/use-chat-http'
import { sendMensagem } from '../api/send-mensagem'
import { subirAnexosDaMensagem } from '../api/subir-anexos-da-mensagem'
import type { EnvioComAnexos } from '../contexts/chamados-chat-context'
import { getUploadErrorMessage } from '../utils/get-upload-error-message'
import { avisarFalhaAoEnviar } from './avisar-falha-ao-enviar'
import type { AnexoPreview } from './use-chamado-anexos'
import { appendMensagemToCache } from './use-chamado-cache'
import { useChamadosChat } from './use-chamados-chat'

let proximoId = 1

function revogarPrevias(previews: AnexoPreview[]) {
  previews.forEach((preview) => {
    if (preview.previewUrl) URL.revokeObjectURL(preview.previewUrl)
  })
}

// A mensagem com anexos sobe numa bolha na conversa, e o campo fica livre. O
// envio segue mesmo com o painel recriado: tudo passa pelo estado do chamado.
export function useEnvioComAnexos() {
  const queryClient = useQueryClient()
  const http = useChatHttp()
  const { envioComAnexos, atualizarEnvioComAnexos } = useChamadosChat()

  const enviarComAnexos = useCallback(
    async (chamadoId: number, texto: string, previews: AnexoPreview[]) => {
      const id = proximoId++
      const controller = new AbortController()
      // Só mexe no próprio envio: um descartado ou trocado por "Tentar de
      // novo" não volta.
      const atualizar = (mudar: (envio: EnvioComAnexos) => EnvioComAnexos) =>
        atualizarEnvioComAnexos(chamadoId, (atual) =>
          atual?.id === id ? mudar(atual) : atual,
        )
      const marcarFalha = () =>
        atualizar((envio) => ({ ...envio, situacao: 'falhou' }))

      atualizarEnvioComAnexos(chamadoId, () => ({
        id,
        texto,
        previews,
        progresso: 0,
        situacao: 'enviando',
        cancelar: () => controller.abort(),
      }))

      let anexos
      try {
        anexos = await subirAnexosDaMensagem(
          http,
          chamadoId,
          previews.map((preview) => preview.file),
          {
            signal: controller.signal,
            onProgress: (progresso) =>
              atualizar((envio) => ({ ...envio, progresso })),
          },
        )
      } catch (error) {
        if (!controller.signal.aborted) {
          toast.error(
            getUploadErrorMessage(
              error,
              'Erro ao fazer upload dos anexos. Tente novamente.',
            ),
          )
        }
        marcarFalha()
        return
      }

      // O clique pode chegar depois do último byte e antes de gravar.
      if (controller.signal.aborted) {
        marcarFalha()
        return
      }

      atualizar((envio) => ({ ...envio, progresso: 100, situacao: 'gravando' }))

      try {
        const response = await sendMensagem(http, {
          chamadoId,
          texto: texto || undefined,
          anexos,
        })
        appendMensagemToCache(queryClient, chamadoId, response.data)
      } catch (error) {
        avisarFalhaAoEnviar(queryClient, error, chamadoId)
        marcarFalha()
        return
      }

      atualizarEnvioComAnexos(chamadoId, (atual) =>
        atual?.id === id ? null : atual,
      )
      revogarPrevias(previews)
    },
    [http, queryClient, atualizarEnvioComAnexos],
  )

  function tentarDeNovo(chamadoId: number) {
    if (envioComAnexos?.situacao !== 'falhou') return
    enviarComAnexos(chamadoId, envioComAnexos.texto, envioComAnexos.previews)
  }

  function descartar(chamadoId: number) {
    if (envioComAnexos?.situacao !== 'falhou') return
    revogarPrevias(envioComAnexos.previews)
    atualizarEnvioComAnexos(chamadoId, () => null)
  }

  return { envioComAnexos, enviarComAnexos, tentarDeNovo, descartar }
}
