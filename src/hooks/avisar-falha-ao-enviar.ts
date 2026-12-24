import type { QueryClient } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import { toast } from 'sonner'

import { getHttpErrorMessage } from '../utils/get-http-error-message'
import { invalidateChamadoStatus } from './use-chamado-cache'

// A gravação da mensagem que a API recusou: o texto e os anexos, com ou sem
// upload antes, caem aqui.
export function avisarFalhaAoEnviar(
  queryClient: QueryClient,
  error: unknown,
  chamadoId: number,
) {
  if (!isAxiosError(error)) {
    toast.error('Erro desconhecido, tente novamente mais tarde')
    return
  }
  toast.error(getHttpErrorMessage(error, { 404: 'Chamado não encontrado' }))

  // O 403 mais comum aqui é o chamado finalizado do outro lado.
  if (error.response?.status === 403) {
    invalidateChamadoStatus(queryClient, chamadoId)
  }
}
