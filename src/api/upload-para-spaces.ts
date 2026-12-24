import axios from 'axios'

export interface AnexoUploadado {
  path: string
  mime: string
  bytes: number
}

// Sem progresso por esse tempo, a conexão parou: um tempo total fixo cortaria
// o envio lento e saudável de um arquivo grande.
export const TEMPO_SEM_PROGRESSO_MS = 30_000
// Com o último byte já enviado, não há mais progresso: o storage pode levar
// mais tempo para responder sobre um arquivo grande.
const TEMPO_PARA_RESPONDER_MS = 120_000

export class EnvioParadoError extends Error {
  constructor() {
    super('O envio do arquivo parou de progredir.')
    this.name = 'EnvioParadoError'
  }
}

export class SemConexaoError extends Error {
  constructor() {
    super('A conexão caiu durante o envio do arquivo.')
    this.name = 'SemConexaoError'
  }
}

/**
 * Um controller próprio que também aborta quando o `signal` de fora aborta.
 * Quem chama precisa de um seu para abortar sem mexer no de fora; `soltar`
 * desliga os dois no fim.
 */
export function criarControllerLigadoA(signal?: AbortSignal): {
  controller: AbortController
  soltar: () => void
} {
  const controller = new AbortController()
  const abortar = () => controller.abort()
  if (signal?.aborted) abortar()
  signal?.addEventListener('abort', abortar)
  return {
    controller,
    soltar: () => signal?.removeEventListener('abort', abortar),
  }
}

interface UploadOptions {
  onProgress?: (percent: number) => void
  signal?: AbortSignal
}

export async function uploadArquivoParaSpaces(
  uploadUrl: string,
  file: File,
  { onProgress, signal }: UploadOptions = {},
): Promise<void> {
  const { controller, soltar } = criarControllerLigadoA(signal)

  let isParado = false
  let isSemConexao = false
  let relogio: number | undefined
  function reiniciarRelogio(prazo = TEMPO_SEM_PROGRESSO_MS) {
    window.clearTimeout(relogio)
    relogio = window.setTimeout(() => {
      isParado = true
      controller.abort()
    }, prazo)
  }

  // O navegador avisa na hora quando a conexão cai: não há por que esperar o
  // relógio. Ele segue valendo para a conexão que trava sem cair.
  function perderConexao() {
    isSemConexao = true
    controller.abort()
  }

  reiniciarRelogio()
  window.addEventListener('offline', perderConexao)
  try {
    await axios.put(uploadUrl, file, {
      headers: { 'Content-Type': file.type },
      transformRequest: [(data) => data],
      signal: controller.signal,
      onUploadProgress: (e) => {
        const isUltimoByte = e.total !== undefined && e.loaded >= e.total
        reiniciarRelogio(
          isUltimoByte ? TEMPO_PARA_RESPONDER_MS : TEMPO_SEM_PROGRESSO_MS,
        )
        if (!onProgress) return
        const percent = e.total ? Math.round((e.loaded / e.total) * 100) : 0
        onProgress(Math.min(percent, 99))
      },
    })
  } catch (error) {
    if (isSemConexao) throw new SemConexaoError()
    if (isParado) throw new EnvioParadoError()
    throw error
  } finally {
    window.clearTimeout(relogio)
    window.removeEventListener('offline', perderConexao)
    soltar()
  }
}
