import {
  Input,
  Popover,
  PopoverContent,
  PopoverTrigger,
  useIsMobile,
} from '@inmediam/ui'
import { Search, Smile } from 'lucide-react'
import type { RefObject } from 'react'
import { useState } from 'react'

import { filtrarEmojis } from '../../utils/filtrar-emojis'
import { CATEGORIAS_EMOJI } from './emojis'

interface ChatEmojiPickerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  disabled: boolean
  /** Campo da mensagem: no computador, digitar nele não fecha o seletor. */
  campoRef: RefObject<HTMLElement | null>
  onSelect: (emoji: string) => void
  onClose: () => void
}

export function ChatEmojiPicker({
  open,
  onOpenChange,
  disabled,
  campoRef,
  onSelect,
  onClose,
}: ChatEmojiPickerProps) {
  const isMobile = useIsMobile()
  const [busca, setBusca] = useState('')
  const categorias = filtrarEmojis(CATEGORIAS_EMOJI, busca)

  function handleOpenChange(isOpen: boolean) {
    if (isOpen) setBusca('')
    onOpenChange(isOpen)
  }

  // No celular, dar foco a um campo abre o teclado do sistema, que cobriria a
  // lista. Por isso lá o seletor abre sem foco na busca e fecha ao tocar no
  // campo da mensagem.
  function manterAbertoAoUsarOCampo(event: Event) {
    const isCampo = campoRef.current?.contains(event.target as Node)
    if (isCampo && !isMobile) event.preventDefault()
  }

  // Fechado pelo Escape, o foco estava no seletor, que sumiu, e volta para o
  // campo da mensagem. Fechado com um clique em outro campo ou botão, o foco
  // fica onde a pessoa escolheu.
  function devolverFocoAoFechar(event: Event) {
    event.preventDefault()
    const focoAtual = document.activeElement
    if (focoAtual && focoAtual !== document.body) return
    onClose()
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          className="rounded-md p-1.5 text-fg-quaternary hover:text-fg-tertiary disabled:pointer-events-none disabled:opacity-50"
          aria-label="Emoji"
        >
          <Smile className="h-4 w-4" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="end"
        className="flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2 p-2"
        onOpenAutoFocus={(event) => {
          if (isMobile) event.preventDefault()
        }}
        onCloseAutoFocus={devolverFocoAoFechar}
        onInteractOutside={manterAbertoAoUsarOCampo}
        onFocusOutside={manterAbertoAoUsarOCampo}
      >
        <div className="relative flex items-center">
          <Search
            className="pointer-events-none absolute left-2.5 h-4 w-4 text-fg-quaternary"
            aria-hidden
          />
          <Input
            type="search"
            value={busca}
            onChange={(event) => setBusca(event.target.value)}
            placeholder="Buscar emoji"
            aria-label="Buscar emoji"
            className="h-9 pl-8"
          />
        </div>

        <div className="max-h-64 overflow-y-auto">
          {categorias.length === 0 && (
            <p className="py-6 text-center text-sm text-tertiary">
              Nenhum emoji encontrado
            </p>
          )}
          {categorias.map((categoria) => (
            <section key={categoria.titulo} aria-label={categoria.titulo}>
              <h3 className="sticky top-0 bg-popover px-1 py-1.5 text-xs font-semibold text-tertiary">
                {categoria.titulo}
              </h3>
              <div className="grid grid-cols-8 gap-1">
                {categoria.emojis.map(({ emoji, nome }) => (
                  <button
                    key={nome}
                    type="button"
                    aria-label={nome}
                    title={nome}
                    onClick={() => onSelect(emoji)}
                    className="flex h-8 w-8 items-center justify-center rounded-md text-xl hover:bg-secondary-hover focus-visible:bg-secondary-hover focus-visible:outline-none"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )
}
