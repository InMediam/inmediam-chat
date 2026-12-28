export const ANEXO_TIPO = {
  IMAGEM: 'imagem',
  VIDEO: 'video',
  AUDIO: 'audio',
  DOCUMENTO: 'documento',
} as const

export type AnexoTipo = (typeof ANEXO_TIPO)[keyof typeof ANEXO_TIPO]

const TIPO_POR_FAMILIA = new Map<string, AnexoTipo>([
  ['image', ANEXO_TIPO.IMAGEM],
  ['video', ANEXO_TIPO.VIDEO],
  ['audio', ANEXO_TIPO.AUDIO],
])

// Decide pela família do mime (antes da "/"), então "audio/webm;codecs=opus"
// também é áudio. Sem a "/" não há família: o tipo é tratado como documento,
// como qualquer outro que não seja mídia conhecida.
export function getAnexoTipo(mime: string): AnexoTipo {
  const barra = mime.indexOf('/')
  if (barra <= 0) return ANEXO_TIPO.DOCUMENTO

  return TIPO_POR_FAMILIA.get(mime.slice(0, barra)) ?? ANEXO_TIPO.DOCUMENTO
}
