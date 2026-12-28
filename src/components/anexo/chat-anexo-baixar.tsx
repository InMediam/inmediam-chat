import type { ReactNode } from 'react'

import { useAnexoUrl } from '../../hooks/use-anexo-url'

interface ChatAnexoBaixarProps {
  apiUrl: string
  // A URL nova com que a mídia falhou. Sem ela, a busca do link está falhando,
  // e quem usa não deve mostrar o link.
  urlDaFalha: string
  children: ReactNode
}

// O link de baixar a mídia que não toca. O aviso pode ficar aberto bem mais
// que a validade do link: ele é trocado antes de vencer, e ao voltar para a
// aba, onde o relógio do navegador para.
export function ChatAnexoBaixar({
  apiUrl,
  urlDaFalha,
  children,
}: ChatAnexoBaixarProps) {
  const { data } = useAnexoUrl(apiUrl, {
    renovarAntesDeVencer: true,
    renovarAoVoltar: true,
  })

  return (
    <a
      href={data ?? urlDaFalha}
      target="_blank"
      rel="noopener noreferrer"
      className="underline"
    >
      {children}
    </a>
  )
}
