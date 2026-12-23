import { EnvioParadoError } from '../api/upload-para-spaces'

// O envio parado tem causa conhecida (a conexão), e dizer isso ajuda a pessoa a
// saber o que fazer antes de tentar de novo.
export function getUploadErrorMessage(error: unknown, fallback: string) {
  return error instanceof EnvioParadoError
    ? 'O envio parou. Confira a conexão e tente de novo.'
    : fallback
}
