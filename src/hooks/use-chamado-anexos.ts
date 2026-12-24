import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'

import type { AnexoTipo } from '../entities/tipo-anexo'
import { ANEXO_TIPO, getAnexoTipo } from '../entities/tipo-anexo'

export const MAX_ANEXOS = 4
export const MAX_ANEXO_BYTES = 20 * 1024 * 1024
export const MAX_VIDEO_BYTES = 100 * 1024 * 1024
export const ANEXO_ACCEPT = '.png,.jpg,.jpeg,.pdf,.doc,.docx'
const ANEXO_ACCEPT_COM_VIDEO = `${ANEXO_ACCEPT},.mp4,.webm,.mov`

const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
])

// O `.mov` do iPhone chega como `video/quicktime`.
const VIDEO_MIME_TYPES = new Set(['video/mp4', 'video/webm', 'video/quicktime'])

function isVideoAceito(file: File) {
  return VIDEO_MIME_TYPES.has(file.type)
}

function maxBytes(file: File) {
  return isVideoAceito(file) ? MAX_VIDEO_BYTES : MAX_ANEXO_BYTES
}

export interface AnexoPreview {
  file: File
  previewUrl: string | null
}

const TIPOS_COM_PREVIA = new Set<AnexoTipo>([
  ANEXO_TIPO.IMAGEM,
  ANEXO_TIPO.VIDEO,
])

function createPreview(file: File, withPreviewUrl: boolean): AnexoPreview {
  return {
    file,
    previewUrl:
      withPreviewUrl && TIPOS_COM_PREVIA.has(getAnexoTipo(file.type))
        ? URL.createObjectURL(file)
        : null,
  }
}

interface UseChamadoAnexosOptions {
  withPreviewUrls?: boolean
  // Só a mensagem aceita vídeo: a API recusa vídeo na abertura do chamado.
  aceitarVideo?: boolean
}

export function useChamadoAnexos({
  withPreviewUrls = true,
  aceitarVideo = false,
}: UseChamadoAnexosOptions = {}) {
  const [previews, setPreviews] = useState<AnexoPreview[]>([])

  // Espelha os previews na ref para que o cleanup de desmontagem consiga
  // revogar as object URLs que estavam ativas.
  const previewsRef = useRef<AnexoPreview[]>([])
  useEffect(() => {
    previewsRef.current = previews
  })

  useEffect(() => {
    return () => {
      previewsRef.current.forEach((preview) => {
        if (preview.previewUrl) URL.revokeObjectURL(preview.previewUrl)
      })
    }
  }, [])

  const addFiles = useCallback(
    (selected: File[]) => {
      const isAllowed = (file: File) =>
        ALLOWED_MIME_TYPES.has(file.type) ||
        (aceitarVideo && isVideoAceito(file))

      const tiposAceitos = aceitarVideo
        ? 'PNG, JPG, PDF, DOC ou DOCX, ou vídeo MP4, WEBM ou MOV'
        : 'PNG, JPG, PDF, DOC ou DOCX'
      const nomes = (files: File[]) => files.map((file) => file.name).join(', ')

      const wrongType = selected.filter((file) => !isAllowed(file))
      if (wrongType.length > 0) {
        toast.error(
          `Tipo não suportado: ${nomes(wrongType)}. Use ${tiposAceitos}.`,
        )
      }

      const validType = selected.filter(isAllowed)

      // A API recusa arquivo vazio: avisar antes poupa o upload inteiro.
      const vazios = validType.filter((file) => file.size === 0)
      if (vazios.length > 0) {
        toast.error(
          `Arquivo(s) vazio(s): ${nomes(vazios)}. Escolha outro arquivo.`,
        )
      }

      const oversized = validType.filter((file) => file.size > maxBytes(file))
      // Cada um com o próprio limite: o de 100 MB não confunde quem mandou foto.
      const arquivosGrandes = oversized.filter((file) => !isVideoAceito(file))
      const videosGrandes = oversized.filter(isVideoAceito)
      if (arquivosGrandes.length > 0) {
        toast.error(
          `Arquivo(s) muito grande(s): ${nomes(arquivosGrandes)}. Máximo: 20MB.`,
        )
      }
      if (videosGrandes.length > 0) {
        toast.error(
          `Vídeo(s) muito grande(s): ${nomes(videosGrandes)}. Máximo: 100MB.`,
        )
      }

      const valid = validType.filter(
        (file) => file.size > 0 && file.size <= maxBytes(file),
      )
      const vagas = MAX_ANEXOS - previewsRef.current.length

      if (valid.length > vagas) {
        toast.warning(
          `São permitidos até ${MAX_ANEXOS} anexos por mensagem. Ficaram só os ${MAX_ANEXOS} primeiros.`,
        )
      }

      // Cortar antes de criar a prévia: a URL local que ninguém usa nunca
      // seria revogada e seguraria o arquivo, de até 100 MB, na memória.
      setPreviews([
        ...previewsRef.current,
        ...valid
          .slice(0, Math.max(vagas, 0))
          .map((file) => createPreview(file, withPreviewUrls)),
      ])
    },
    [withPreviewUrls, aceitarVideo],
  )

  const removeFile = useCallback((index: number) => {
    setPreviews((current) => {
      const removed = current[index]
      if (removed?.previewUrl) URL.revokeObjectURL(removed.previewUrl)
      return current.filter((_, position) => position !== index)
    })
  }, [])

  // Entrega as prévias sem revogar as URLs: quem as leva (a bolha que sobe)
  // passa a cuidar delas.
  const soltarPreviews = useCallback(() => {
    const soltas = previewsRef.current
    previewsRef.current = []
    setPreviews([])
    return soltas
  }, [])

  const clearPreviews = useCallback(() => {
    previewsRef.current.forEach((preview) => {
      if (preview.previewUrl) URL.revokeObjectURL(preview.previewUrl)
    })
    setPreviews([])
  }, [])

  return {
    previews,
    addFiles,
    removeFile,
    clearPreviews,
    soltarPreviews,
    canAddMore: previews.length < MAX_ANEXOS,
    accept: aceitarVideo ? ANEXO_ACCEPT_COM_VIDEO : ANEXO_ACCEPT,
  }
}
