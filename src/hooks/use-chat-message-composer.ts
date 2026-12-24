import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'

import { useChatHttp } from '../adapter/use-chat-http'
import type { AnexoRef, SendMensagemBody } from '../api/send-mensagem'
import { sendMensagem } from '../api/send-mensagem'
import { subirAnexosDaMensagem } from '../api/subir-anexos-da-mensagem'
import { getUploadErrorMessage } from '../utils/get-upload-error-message'
import { avisarFalhaAoEnviar } from './avisar-falha-ao-enviar'
import { useChamadoAnexos } from './use-chamado-anexos'
import { appendMensagemToCache } from './use-chamado-cache'
import { useChamadosChat } from './use-chamados-chat'
import { useAvisarDigitando } from './use-digitando'
import { useEnvioComAnexos } from './use-envio-com-anexos'

export type UploadPhase = 'presigning' | 'uploading' | 'saving'

export const UPLOAD_PHASE_LABEL: Record<UploadPhase, string> = {
  presigning: 'Preparando...',
  uploading: 'Enviando anexos...',
  saving: 'Enviando...',
}

const AUDIO_UPLOAD_PHASE_LABEL: Record<UploadPhase, string> = {
  ...UPLOAD_PHASE_LABEL,
  uploading: 'Enviando áudio...',
}

const UPLOAD_START_PERCENT = 8
const UPLOAD_RANGE_PERCENT = 77
const SAVING_CEILING_PERCENT = 97

const TRICKLE_INTERVAL_MS = 200
const TRICKLE_FACTOR = 0.18

export function useChatMessageComposer() {
  const queryClient = useQueryClient()
  const http = useChatHttp()
  const { draft, setDraft, clearDraft, selectedId } = useChamadosChat()
  const anexos = useChamadoAnexos({ aceitarVideo: true })
  const { envioComAnexos, enviarComAnexos } = useEnvioComAnexos()
  const avisarDigitando = useAvisarDigitando(selectedId)

  // O envio do texto ou do áudio. A mensagem com anexos sobe na bolha da
  // conversa (`useEnvioComAnexos`) e não prende o campo.
  const [progress, setProgress] = useState<number | null>(null)
  const [phase, setPhase] = useState<UploadPhase | null>(null)
  const [isEnvioDeAudio, setIsEnvioDeAudio] = useState(false)

  const isSending = progress !== null

  useEffect(
    function trickleWhileWaitingForServer() {
      if (phase === null || phase === 'uploading') return

      const ceiling =
        phase === 'presigning' ? UPLOAD_START_PERCENT : SAVING_CEILING_PERCENT

      const interval = window.setInterval(() => {
        setProgress((current) =>
          current === null
            ? current
            : current + (ceiling - current) * TRICKLE_FACTOR,
        )
      }, TRICKLE_INTERVAL_MS)

      return () => window.clearInterval(interval)
    },
    [phase],
  )

  const { mutateAsync: enviarMensagem } = useMutation({
    mutationFn: (body: SendMensagemBody) => sendMensagem(http, body),
    onSuccess: (response, variables) => {
      appendMensagemToCache(queryClient, variables.chamadoId, response.data)
    },
    onError: (error, variables) =>
      avisarFalhaAoEnviar(queryClient, error, variables.chamadoId),
  })

  function resetUpload() {
    setProgress(null)
    setPhase(null)
    setIsEnvioDeAudio(false)
  }

  // Além de guardar o texto, avisa o outro lado que a pessoa está digitando.
  function atualizarRascunho(texto: string) {
    setDraft(texto)
    if (texto.trim().length > 0) avisarDigitando()
  }

  // A parte comum do texto e do áudio: sobe o arquivo, se houver, e grava a
  // mensagem. Devolve se deu certo; a falha já foi avisada.
  async function enviar(
    chamadoId: number,
    { texto, files }: { texto?: string; files: File[] },
  ) {
    setProgress(0)
    setPhase(files.length > 0 ? 'presigning' : 'saving')

    let anexosPayload: AnexoRef[] = []

    if (files.length > 0) {
      try {
        anexosPayload = await subirAnexosDaMensagem(http, chamadoId, files, {
          onSubindo: () => {
            setProgress(UPLOAD_START_PERCENT)
            setPhase('uploading')
          },
          onProgress: (percent) =>
            setProgress(
              UPLOAD_START_PERCENT +
                Math.round((percent / 100) * UPLOAD_RANGE_PERCENT),
            ),
        })
      } catch (error) {
        toast.error(
          getUploadErrorMessage(
            error,
            'Erro ao enviar o áudio. Tente novamente.',
          ),
        )
        resetUpload()
        return false
      }
    }

    setPhase('saving')

    try {
      await enviarMensagem({
        chamadoId,
        texto: texto || undefined,
        anexos: anexosPayload.length > 0 ? anexosPayload : undefined,
      })
    } catch {
      resetUpload()
      return false
    }

    resetUpload()
    return true
  }

  async function send() {
    if (selectedId === null) return
    const chamadoId = selectedId
    const texto = draft.trim()

    // Com anexos, a mensagem vai para a bolha da conversa e o campo esvazia na
    // hora, livre para a próxima. Um envio com anexos por vez.
    if (anexos.previews.length > 0) {
      if (envioComAnexos) return
      clearDraft(chamadoId)
      enviarComAnexos(chamadoId, texto, anexos.soltarPreviews())
      return
    }

    if (isSending || texto.length === 0) return
    const enviou = await enviar(chamadoId, { texto, files: [] })
    // Aqui, e não em `enviar` (que o áudio também usa): o áudio vai sem texto,
    // e o que a pessoa digitou enquanto ele subia fica.
    if (enviou) clearDraft(chamadoId)
  }

  // O áudio vai sozinho na mensagem, sem texto e sem os outros anexos.
  async function enviarAudio(audio: File) {
    if (selectedId === null || isSending) return false
    setIsEnvioDeAudio(true)
    return enviar(selectedId, { files: [audio] })
  }

  const phaseLabels = isEnvioDeAudio
    ? AUDIO_UPLOAD_PHASE_LABEL
    : UPLOAD_PHASE_LABEL

  return {
    draft,
    atualizarRascunho,
    isSending,
    progress,
    phaseLabel: phaseLabels[phase ?? 'saving'],
    previews: anexos.previews,
    canAddMore: anexos.canAddMore && !envioComAnexos,
    isEnvioComFalha: envioComAnexos?.situacao === 'falhou',
    accept: anexos.accept,
    addFiles: anexos.addFiles,
    removeFile: anexos.removeFile,
    send,
    enviarAudio,
  }
}
