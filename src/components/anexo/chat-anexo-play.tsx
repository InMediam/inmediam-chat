import { Play } from 'lucide-react'

// O ▶ por cima do quadro da miniatura: clicar abre o vídeo na galeria.
export function ChatAnexoPlay() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 flex items-center justify-center"
    >
      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white group-data-[destaque=true]:h-12 group-data-[destaque=true]:w-12">
        <Play className="ml-0.5 h-3.5 w-3.5 fill-current group-data-[destaque=true]:h-6 group-data-[destaque=true]:w-6" />
      </span>
    </div>
  )
}
