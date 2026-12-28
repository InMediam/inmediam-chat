export interface FormatoDeAudio {
  // O que se pede ao MediaRecorder, com o codec.
  mimeGravacao: string
  // O que vai para o upload e para a API, que comparam o tipo sem parâmetros.
  mimeBase: string
  extensao: string
}

// Em ordem de preferência. AAC em MP4 vem primeiro porque toca em qualquer
// navegador, inclusive iPhone antigo; WebM e OGG ficam para quem não grava MP4
// (Firefox, Chrome sem codificador AAC).
const FORMATOS: FormatoDeAudio[] = [
  {
    mimeGravacao: 'audio/mp4;codecs=mp4a.40.2',
    mimeBase: 'audio/mp4',
    extensao: 'm4a',
  },
  { mimeGravacao: 'audio/mp4', mimeBase: 'audio/mp4', extensao: 'm4a' },
  {
    mimeGravacao: 'audio/webm;codecs=opus',
    mimeBase: 'audio/webm',
    extensao: 'webm',
  },
  {
    mimeGravacao: 'audio/ogg;codecs=opus',
    mimeBase: 'audio/ogg',
    extensao: 'ogg',
  },
]

export function escolherFormatoDeAudio(): FormatoDeAudio | null {
  if (typeof MediaRecorder === 'undefined') return null

  return (
    FORMATOS.find((formato) =>
      MediaRecorder.isTypeSupported(formato.mimeGravacao),
    ) ?? null
  )
}

// O microfone só é liberado em HTTPS (ou localhost); fora disso, ou sem um
// formato que a API aceite, o botão de gravar nem aparece.
export function gravacaoDeAudioDisponivel(): boolean {
  return (
    globalThis.isSecureContext === true &&
    typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices?.getUserMedia === 'function' &&
    escolherFormatoDeAudio() !== null
  )
}
