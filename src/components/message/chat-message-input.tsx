import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  useIsMobile,
} from '@inmediam/ui'
import {
  KeyboardEvent,
  MouseEvent,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'

import { useChatAdapter } from '../../adapter/use-chat-adapter'
import { CHAMADOS_CHAT_MOBILE_VIEW } from '../../contexts/chamados-chat-context'
import { isChamadoFinalizado } from '../../entities/status'
import { useAudioDoCampo } from '../../hooks/use-audio-do-campo'
import { ANEXO_ACCEPT, MAX_ANEXOS } from '../../hooks/use-chamado-anexos'
import { useChamadoSelecionado } from '../../hooks/use-chamado-selecionado'
import { useChamadosChat } from '../../hooks/use-chamados-chat'
import { useChatMessageComposer } from '../../hooks/use-chat-message-composer'
import { useDevolverFoco } from '../../hooks/use-devolver-foco'
import { inserirNoCursor } from '../../utils/inserir-no-cursor'
import { ChatAudioRecorder } from './chat-audio-recorder'
import { ChatEmojiPicker } from './chat-emoji-picker'
import { ChatMessageActions } from './chat-message-actions'
import { ChatMessageAttachments } from './chat-message-attachments'
import { ChatMessageTextarea } from './chat-message-textarea'

const FINALIZADO_TOOLTIP =
  'Este chamado foi finalizado e não aceita novas mensagens.'
const FINALIZADO_REABRIR_TOOLTIP = `${FINALIZADO_TOOLTIP} Reabra o chamado para continuar a conversa.`

export function ChatMessageInput() {
  const { capabilities } = useChatAdapter()
  const isMobile = useIsMobile()
  const { chamado } = useChamadoSelecionado()
  const isFinalizado = isChamadoFinalizado(chamado?.status)
  const { mobileView } = useChamadosChat()

  const {
    draft,
    atualizarRascunho,
    isSending,
    progress,
    phaseLabel,
    isCancelavel,
    cancelarEnvio,
    previews,
    canAddMore,
    addFiles,
    removeFile,
    send,
    enviarAudio,
  } = useChatMessageComposer()
  const audio = useAudioDoCampo({
    bloqueado: isFinalizado,
    // No celular, a lista esconde o painel por CSS, sem desmontá-lo.
    escondido: isMobile && mobileView === CHAMADOS_CHAT_MOBILE_VIEW.LIST,
    enviarAudio,
  })

  const fileInputRef = useRef<HTMLInputElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const cursorAposEmojiRef = useRef<number | null>(null)
  const botaoPrincipalRef = useRef<HTMLButtonElement>(null)
  const campoJaFocadoRef = useRef(false)
  const [isEmojiPickerOpen, setIsEmojiPickerOpen] = useState(false)
  // Finalizado pela outra tela com o seletor aberto, ele fecha já neste desenho
  // (sem esperar um efeito) e não volta a abrir se o chamado for reaberto.
  if (isFinalizado && isEmojiPickerOpen) setIsEmojiPickerOpen(false)
  const hasAttachments = !isFinalizado && (previews.length > 0 || isSending)

  // A barra de gravação que some devolve o foco ao botão de gravar, que fica
  // desabilitado enquanto o áudio sobe.
  useDevolverFoco({
    aberto: audio.situacao !== null,
    alvoRef: botaoPrincipalRef,
    alvoHabilitado: !isSending,
  })

  // O "Cancelar" some ao cancelar ou quando o upload termina.
  useDevolverFoco({
    aberto: isCancelavel,
    alvoRef: botaoPrincipalRef,
    alvoHabilitado: !isSending,
  })

  // O microfone só aparece sem nada escrito nem anexado: gravar nunca joga
  // fora o que a pessoa já tinha preparado.
  const isAudioComFalha = audio.situacao === 'falhou'
  const isGravacaoPermitida =
    audio.disponivel &&
    !isSending &&
    draft.trim().length === 0 &&
    previews.length === 0

  function handleGravarAudio() {
    audio.gravar()
  }

  function handleDescartarAudio() {
    audio.descartar()
  }

  function handleEnviarAudio() {
    audio.confirmar()
  }

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    addFiles(Array.from(event.target.files ?? []))
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  function handleAttach() {
    fileInputRef.current?.click()
  }

  // Trocar o valor do campo joga o cursor para o fim; ele volta para logo
  // depois do emoji, para o próximo emoji entrar no mesmo lugar.
  useLayoutEffect(
    function restoreCursorAfterEmoji() {
      const cursor = cursorAposEmojiRef.current
      if (cursor === null) return

      textareaRef.current?.setSelectionRange(cursor, cursor)
      cursorAposEmojiRef.current = null
    },
    [draft],
  )

  function handleEmojiSelect(emoji: string) {
    const textarea = textareaRef.current
    if (!textarea) return

    // Montado com o rascunho e sem nunca ter recebido foco, o campo fica com
    // o cursor no começo: aí o emoji entra no fim do que já estava escrito.
    const temCursor = campoJaFocadoRef.current
    const { texto, cursor } = inserirNoCursor({
      texto: draft,
      inicio: temCursor ? textarea.selectionStart : draft.length,
      fim: temCursor ? textarea.selectionEnd : draft.length,
      inserir: emoji,
    })
    cursorAposEmojiRef.current = cursor
    atualizarRascunho(texto)
    // No computador, a pessoa volta a digitar na hora. No celular, o foco
    // abriria o teclado por cima do seletor.
    if (!isMobile) textarea.focus()
  }

  function handleEmojiPickerClose() {
    if (!isMobile) textareaRef.current?.focus()
  }

  // A caixa inteira se comporta como o campo, menos os botões e os anexos.
  function handleComposerMouseDown(event: MouseEvent<HTMLDivElement>) {
    const textarea = textareaRef.current
    const alvo = event.target as Element
    // O clique dentro do seletor de emojis também chega aqui, pelo portal.
    const isForaDaCaixa = !event.currentTarget.contains(alvo)
    if (!textarea || isFinalizado || isForaDaCaixa) return
    if (alvo.closest('button, textarea')) return

    event.preventDefault()
    if (!campoJaFocadoRef.current) {
      textarea.setSelectionRange(draft.length, draft.length)
    }
    textarea.focus()
  }

  // O botão some ao cancelar: o foco volta para o campo, onde estão o texto e
  // os anexos. No celular, o campo abriria o teclado: o `useDevolverFoco` o
  // leva ao botão de enviar.
  function handleCancelarEnvio() {
    cancelarEnvio()
    if (!isMobile) textareaRef.current?.focus()
  }

  function handleSend() {
    setIsEmojiPickerOpen(false)
    send()
  }

  // O Enter só envia com o cursor no fim, para não cortar uma edição no meio de
  // uma mensagem de várias linhas.
  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (
      event.key !== 'Enter' ||
      event.shiftKey ||
      event.nativeEvent.isComposing
    ) {
      return
    }

    const target = event.currentTarget
    const isCaretAtEnd =
      target.selectionStart === target.value.length &&
      target.selectionEnd === target.value.length

    if (!isCaretAtEnd) return

    event.preventDefault()
    handleSend()
  }

  const composer = (
    <div
      className="cursor-text rounded-xl border border-secondary bg-primary px-3.5 py-3 focus-within:border-primary data-[finalizado=true]:cursor-not-allowed"
      data-finalizado={isFinalizado}
      tabIndex={isFinalizado ? 0 : undefined}
      onMouseDown={handleComposerMouseDown}
    >
      {hasAttachments && (
        <ChatMessageAttachments
          previews={previews}
          progress={progress}
          phaseLabel={phaseLabel}
          onRemove={removeFile}
          onCancelar={isCancelavel ? handleCancelarEnvio : undefined}
        />
      )}

      {audio.situacao && (
        <div className="data-[falhou=true]:mb-2" data-falhou={isAudioComFalha}>
          <ChatAudioRecorder
            situacao={audio.situacao}
            segundos={audio.segundos}
            enviando={isSending}
            onDescartar={handleDescartarAudio}
            onEnviar={handleEnviarAudio}
          />
        </div>
      )}

      {/* Gravando, a barra ocupa o lugar do campo. Com o envio que falhou, ela
          fica acima e o campo continua: a pessoa pode estar digitando. */}
      {(!audio.situacao || isAudioComFalha) && (
        <div className="flex items-center gap-3">
          <ChatMessageTextarea
            ref={textareaRef}
            value={draft}
            onChange={atualizarRascunho}
            onKeyDown={handleKeyDown}
            onFocus={() => {
              campoJaFocadoRef.current = true
            }}
            placeholder={
              isFinalizado ? 'Chamado finalizado' : 'Escreva sua mensagem...'
            }
            disabled={isFinalizado}
          />
          <div className="shrink-0">
            <ChatMessageActions
              canAttach={canAddMore}
              isSending={isSending}
              disabled={isFinalizado}
              onAttach={handleAttach}
              onSend={handleSend}
              onGravarAudio={
                isGravacaoPermitida ? handleGravarAudio : undefined
              }
              botaoPrincipalRef={botaoPrincipalRef}
              emojiPicker={
                <ChatEmojiPicker
                  open={isEmojiPickerOpen}
                  onOpenChange={setIsEmojiPickerOpen}
                  disabled={isFinalizado}
                  campoRef={textareaRef}
                  onSelect={handleEmojiSelect}
                  onClose={handleEmojiPickerClose}
                />
              }
            />
          </div>
        </div>
      )}
    </div>
  )

  return (
    <div className="relative px-4 pb-5 pt-3 md:px-6">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept={ANEXO_ACCEPT}
        max={MAX_ANEXOS}
        className="hidden"
        onChange={handleFileChange}
      />

      <Tooltip open={isFinalizado ? undefined : false}>
        <TooltipTrigger asChild>{composer}</TooltipTrigger>
        <TooltipContent className="mb-2">
          {capabilities.reopenChamado
            ? FINALIZADO_REABRIR_TOOLTIP
            : FINALIZADO_TOOLTIP}
        </TooltipContent>
      </Tooltip>
    </div>
  )
}
