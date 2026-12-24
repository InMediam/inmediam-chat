import { useQuery } from '@tanstack/react-query'

import { useChatAdapter } from '../adapter/use-chat-adapter'

interface UseAnexoUrlOptions {
  enabled?: boolean
  // Só onde um anexo por vez está na tela, como a galeria: lá, o link de
  // Download precisa valer mesmo depois de a pessoa passar um tempo fora.
  renovarAoVoltar?: boolean
}

// A URL do anexo é resolvida sob demanda porque o back devolve um link
// assinado de curta duração — daí o staleTime menor que a expiração.
export function useAnexoUrl(
  apiUrl: string,
  { enabled = true, renovarAoVoltar = false }: UseAnexoUrlOptions = {},
) {
  const { api } = useChatAdapter()

  return useQuery({
    queryKey: ['anexo-url', apiUrl],
    queryFn: () =>
      api.get<{ url: string }>(apiUrl).then((response) => response.data.url),
    staleTime: 1000 * 60 * 8,
    // Cada URL renovada é outra, e a foto ou o vídeo já na tela seria baixado
    // de novo. Quem precisa (abrir a galeria, o player que falha) renova.
    refetchOnWindowFocus: renovarAoVoltar,
    enabled,
  })
}
