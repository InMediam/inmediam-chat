interface ChatMessageBodyProps {
  texto: string
}

export function ChatMessageBody({ texto }: ChatMessageBodyProps) {
  return (
    <p className="whitespace-pre-wrap text-base font-normal leading-6 text-primary [overflow-wrap:anywhere]">
      {texto}
    </p>
  )
}
