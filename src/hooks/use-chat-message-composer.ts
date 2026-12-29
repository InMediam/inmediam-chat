import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'

import { useChatHttp } from '../adapter/use-chat-http'
import type { AnexoRef } from '../api/send-mensagem'
import { subirAnexosDaMensagem } from '../api/subir-anexos-da-mensagem'
import { getUploadErrorMessage } from '../utils/get-upload-error-message'
import { avisarFalhaAoEnviar } from './avisar-falha-ao-enviar'
import type { EnvioParaComparar, Retomada } from './gravar-sem-duplicar'
import {
  buscarMaiorId,
  conferirGravada,
  FALHA_AO_CONFERIR,
  gravar,
  maiorIdNaConversa,
} from './gravar-sem-duplicar'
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

// Nada foi gravado nem ficou subido: tentar de novo recomeça.
const RETOMADA_DO_ZERO: Retomada = {
  ultimoIdAntes: Number.POSITIVE_INFINITY,
  anexos: null,
  isSemResposta: false,
}

export function useChatMessageComposer() {
  const queryClient = useQueryClient()
  const http = useChatHttp()
  const { draft, setDraft, clearDraft, selectedId } = useChamadosChat()
  const anexos = useChamadoAnexos()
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

  // Devolve os anexos subidos, ou `null` se falhou (já avisado).
  async function subirAudio(chamadoId: number, files: File[]) {
    setPhase('presigning')
    try {
      return await subirAnexosDaMensagem(http, chamadoId, files, {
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
      return null
    }
  }

  // Grava a mensagem uma vez só, mesmo que uma tentativa tenha ficado sem
  // resposta. Devolve o que falta para tentar de novo, ou `null` se enviou; a
  // falha já foi avisada.
  async function gravarUmaVez(
    chamadoId: number,
    envio: EnvioParaComparar,
    anexos: AnexoRef[],
    conferirAntes: boolean,
  ): Promise<Retomada | null> {
    const falhar = (isSemResposta: boolean): Retomada => ({
      ultimoIdAntes: envio.ultimoIdAntes,
      anexos,
      isSemResposta,
    })

    if (conferirAntes) {
      try {
        const gravada = await conferirGravada(http, chamadoId, envio)
        if (gravada) {
          appendMensagemToCache(queryClient, chamadoId, gravada)
          return null
        }
      } catch {
        toast.error(FALHA_AO_CONFERIR)
        return falhar(true)
      }
    }

    // Sem este id, a conferência de um POST sem resposta não acha a mensagem.
    if (!Number.isFinite(envio.ultimoIdAntes)) {
      try {
        envio.ultimoIdAntes = await buscarMaiorId(http, chamadoId)
      } catch (erro) {
        avisarFalhaAoEnviar(queryClient, erro, chamadoId)
        return falhar(false)
      }
    }

    const gravacao = await gravar(http, chamadoId, envio, anexos)
    if ('mensagem' in gravacao) {
      appendMensagemToCache(queryClient, chamadoId, gravacao.mensagem)
      return null
    }
    avisarFalhaAoEnviar(queryClient, gravacao.erro, chamadoId)
    return falhar(gravacao.isSemResposta)
  }

  // A parte comum do texto e do áudio: sobe o arquivo, se houver, e grava a
  // mensagem. Devolve o mesmo que `gravarUmaVez`.
  async function enviar(
    chamadoId: number,
    {
      texto = '',
      files,
      retomada,
    }: { texto?: string; files: File[]; retomada?: Retomada },
  ): Promise<Retomada | null> {
    const envio: EnvioParaComparar = {
      ultimoIdAntes:
        retomada?.ultimoIdAntes ?? maiorIdNaConversa(queryClient, chamadoId),
      texto,
      previews: files.map((file) => ({ file })),
    }
    setProgress(0)

    try {
      const anexos =
        retomada?.anexos ??
        (files.length > 0 ? await subirAudio(chamadoId, files) : [])
      if (!anexos) return RETOMADA_DO_ZERO

      setPhase('saving')
      return await gravarUmaVez(
        chamadoId,
        envio,
        anexos,
        retomada?.isSemResposta ?? false,
      )
    } finally {
      resetUpload()
    }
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
    const falha = await enviar(chamadoId, { texto, files: [] })
    // Aqui, e não em `enviar` (que o áudio também usa): o áudio vai sem texto,
    // e o que a pessoa digitou enquanto ele subia fica.
    if (!falha) clearDraft(chamadoId)
  }

  // O áudio vai sozinho na mensagem, sem texto e sem os outros anexos.
  async function enviarAudio(audio: File, retomada?: Retomada) {
    if (selectedId === null || isSending) return retomada ?? RETOMADA_DO_ZERO
    setIsEnvioDeAudio(true)
    return enviar(selectedId, { files: [audio], retomada })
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
    addFiles: anexos.addFiles,
    removeFile: anexos.removeFile,
    send,
    enviarAudio,
  }
}
