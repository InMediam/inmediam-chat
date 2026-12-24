import { EnvioParadoError, SemConexaoError } from '../api/upload-para-spaces'

// O envio parado e a falta de conexão têm causa conhecida, e dizer isso ajuda a
// pessoa a saber o que fazer antes de tentar de novo.
export function getUploadErrorMessage(error: unknown, fallback: string) {
  // Sem internet ao enviar, quem falha é o primeiro pedido, antes do upload.
  if (error instanceof SemConexaoError || !navigator.onLine) {
    return 'Sem conexão. Confira a internet e tente de novo.'
  }
  return error instanceof EnvioParadoError
    ? 'O envio parou. Confira a conexão e tente de novo.'
    : fallback
}
