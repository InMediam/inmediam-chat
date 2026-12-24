import type { ChatHttp } from './chat-http'
import { gerarPresignedUrls } from './gerar-presigned-url'
import type { AnexoRef } from './send-mensagem'
import { uploadArquivosParaSpaces } from './upload-arquivos-para-spaces'

interface SubirAnexosOptions {
  signal?: AbortSignal
  // Os links já saíram e os bytes vão começar a subir.
  onSubindo?: () => void
  // Quanto dos bytes de todos os arquivos já subiu, de 0 a 100.
  onProgress?: (percent: number) => void
}

// Pede os links, sobe os arquivos e devolve o que a mensagem precisa gravar.
export async function subirAnexosDaMensagem(
  http: ChatHttp,
  chamadoId: number,
  files: File[],
  { signal, onSubindo, onProgress }: SubirAnexosOptions = {},
): Promise<AnexoRef[]> {
  const presignedUrls = await gerarPresignedUrls(http, chamadoId, files.length)
  onSubindo?.()

  const totalBytes = files.reduce((sum, file) => sum + file.size, 0)
  const uploadedBytes = new Array<number>(files.length).fill(0)

  await uploadArquivosParaSpaces(
    presignedUrls.map((item, index) => ({
      uploadUrl: item.upload_url,
      file: files[index],
    })),
    {
      signal,
      onProgress: (index, percent) => {
        uploadedBytes[index] = (percent / 100) * files[index].size
        const sent = uploadedBytes.reduce((sum, bytes) => sum + bytes, 0)
        onProgress?.(totalBytes > 0 ? (sent / totalBytes) * 100 : 100)
      },
    },
  )

  return presignedUrls.map<AnexoRef>((item, index) => ({
    path: item.path,
    mime: files[index].type,
    bytes: files[index].size,
  }))
}
