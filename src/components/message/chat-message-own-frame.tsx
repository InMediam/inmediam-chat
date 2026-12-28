import type { ReactNode } from 'react'

interface ChatMessageOwnFrameProps {
  // À direita do "Você": a hora com o visto, ou a situação do envio.
  meta: ReactNode
  children: ReactNode
  // Abaixo da bolha, como as ações da mensagem que não foi enviada.
  rodape?: ReactNode
}

// A bolha de quem envia, igual para a mensagem gravada e para a que ainda sobe.
export function ChatMessageOwnFrame({
  meta,
  children,
  rodape,
}: ChatMessageOwnFrameProps) {
  return (
    <div className="flex items-start justify-end pl-8">
      <div className="flex max-w-[560px] flex-col gap-1.5">
        <div className="flex items-center gap-2 whitespace-nowrap">
          <p className="min-w-0 flex-1 overflow-hidden text-ellipsis text-sm font-medium text-secondary">
            Você
          </p>
          {meta}
        </div>
        <div className="rounded-bl-lg rounded-br-lg rounded-tl-lg border border-secondary bg-primary px-3 py-2 dark:bg-tertiary">
          {children}
        </div>
        {rodape}
      </div>
    </div>
  )
}
