import {
  criarControllerLigadoA,
  uploadArquivoParaSpaces,
} from './upload-para-spaces'

interface ArquivoParaSubir {
  uploadUrl: string
  file: File
}

interface UploadArquivosOptions {
  onProgress?: (index: number, percent: number) => void
  signal?: AbortSignal
}

// Sobe todos juntos e, se um falhar, interrompe os outros: não adianta
// continuar gastando a conexão com uma mensagem que não vai ser enviada.
export async function uploadArquivosParaSpaces(
  arquivos: ArquivoParaSubir[],
  { onProgress, signal }: UploadArquivosOptions = {},
): Promise<void> {
  const { controller, soltar } = criarControllerLigadoA(signal)

  try {
    await Promise.all(
      arquivos.map(({ uploadUrl, file }, index) =>
        uploadArquivoParaSpaces(uploadUrl, file, {
          signal: controller.signal,
          onProgress: onProgress && ((percent) => onProgress(index, percent)),
        }),
      ),
    )
  } catch (error) {
    controller.abort()
    throw error
  } finally {
    soltar()
  }
}
