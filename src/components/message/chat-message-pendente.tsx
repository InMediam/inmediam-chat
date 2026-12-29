import { X } from 'lucide-react'
import { useEffect, useRef } from 'react'

import type { EnvioComAnexos } from '../../contexts/chamados-chat-context'
import { ANEXO_TIPO, getAnexoTipo } from '../../entities/tipo-anexo'
import { isMensagemDoEnvio } from '../../hooks/gravar-sem-duplicar'
import type { AnexoPreview } from '../../hooks/use-chamado-anexos'
import { useChamadoMensagens } from '../../hooks/use-chamado-mensagens'
import { useChamadosChat } from '../../hooks/use-chamados-chat'
import { useEnvioComAnexos } from '../../hooks/use-envio-com-anexos'
import { ChatAnexoPrevia } from '../anexo/chat-anexo-previa'
import { ChatMessageBody } from './chat-message-body'
import { ChatMessageOwnFrame } from './chat-message-own-frame'

const ROTULO_DA_SITUACAO = {
  gravando: 'Enviando...',
  falhou: 'Não enviada',
} as const

const RAIO_DO_ANEL = 18
const VOLTA_DO_ANEL = 2 * Math.PI * RAIO_DO_ANEL
// No começo do upload, o anel já mostra um pedaço: vazio, parece parado.
const ARCO_MINIMO_PERCENT = 5

function isImagemOuVideo(preview: AnexoPreview) {
  const tipo = getAnexoTipo(preview.file.type)
  return tipo === ANEXO_TIPO.IMAGEM || tipo === ANEXO_TIPO.VIDEO
}

interface ChatMessagePendenteProps {
  onExpand?: () => void
}

// A mensagem com anexos enquanto sobe, no fim da conversa, como a de quem
// envia. Cancelada ou com falha, fica até a pessoa tentar de novo ou descartar.
export function ChatMessagePendente({ onExpand }: ChatMessagePendenteProps) {
  const { selectedId } = useChamadosChat()
  const {
    envioComAnexos: envio,
    tentarDeNovo,
    descartar,
    tirarBolha,
  } = useEnvioComAnexos()
  const tentarDeNovoRef = useRef<HTMLButtonElement>(null)
  // O × some com o clique: o foco vai para o "Tentar de novo" que aparece. Só
  // quando a pessoa cancelou, para uma falha sozinha não puxar a conversa.
  const idCanceladoNoXRef = useRef<number | null>(null)
  const idQueFalhou = envio?.situacao === 'falhou' ? envio.id : null
  useEffect(
    function focarTentarDeNovoAoCancelar() {
      if (idQueFalhou === null || idQueFalhou !== idCanceladoNoXRef.current) {
        return
      }
      idCanceladoNoXRef.current = null
      tentarDeNovoRef.current?.focus()
    },
    [idQueFalhou],
  )
  // Só lê a conversa que o feed já carrega.
  const { messages } = useChamadoMensagens(selectedId, false)

  // O tempo real pode trazer a mensagem antes da resposta do envio: a bolha
  // sai para ela não aparecer duas vezes.
  const isNaConversa = envio
    ? messages.some((mensagem) => isMensagemDoEnvio(mensagem, envio))
    : false
  useEffect(
    function tirarQuandoChegar() {
      if (isNaConversa && selectedId !== null) tirarBolha(selectedId)
    },
    [isNaConversa, selectedId, tirarBolha],
  )

  if (!envio || selectedId === null || isNaConversa) return null

  const handleCancelar = () => {
    idCanceladoNoXRef.current = envio.id
    envio.cancelar()
  }
  const handleDescartar = () => descartar(selectedId)
  const handleTentarDeNovo = () => tentarDeNovo(selectedId)

  const isFalhou = envio.situacao === 'falhou'
  const isDestaque =
    envio.previews.length === 1 && isImagemOuVideo(envio.previews[0])
  const rotulo =
    envio.situacao === 'enviando'
      ? `Enviando... ${Math.round(envio.progresso)}%`
      : ROTULO_DA_SITUACAO[envio.situacao]

  return (
    <ChatMessageOwnFrame
      meta={
        <span
          data-falhou={isFalhou}
          className="shrink-0 text-xs text-quaternary data-[falhou=true]:text-error-primary"
        >
          {rotulo}
        </span>
      }
      rodape={
        isFalhou && (
          <div className="flex justify-end gap-4 text-xs font-semibold">
            <button
              type="button"
              onClick={handleDescartar}
              className="min-h-11 text-tertiary hover:text-secondary md:min-h-0"
            >
              Descartar
            </button>
            <button
              ref={tentarDeNovoRef}
              type="button"
              onClick={handleTentarDeNovo}
              className="min-h-11 text-brand-secondary hover:text-fg-brand-secondary-hover md:min-h-0"
            >
              Tentar de novo
            </button>
          </div>
        )
      }
    >
      {envio.texto && (
        <ChatMessageBody texto={envio.texto} onExpand={onExpand} />
      )}
      <div className="relative mt-2 flex flex-wrap items-center gap-2 first:mt-0">
        {envio.previews.map((preview, index) => (
          <ChatAnexoPrevia
            key={preview.file.name + index}
            preview={preview}
            isDestaque={isDestaque}
          />
        ))}
        {!isFalhou && <AnelDoEnvio envio={envio} onCancelar={handleCancelar} />}
      </div>
    </ChatMessageOwnFrame>
  )
}

// Por cima de todos os anexos, que sobem juntos.
interface AnelDoEnvioProps {
  envio: EnvioComAnexos
  onCancelar: () => void
}

function AnelDoEnvio({ envio, onCancelar }: AnelDoEnvioProps) {
  const progresso = Math.round(envio.progresso)
  const arco = Math.max(progresso, ARCO_MINIMO_PERCENT)

  return (
    <div className="absolute inset-0 flex items-center justify-center rounded-md bg-black/40">
      <div
        role="progressbar"
        aria-label="Enviando anexos"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progresso}
        className="relative flex h-11 w-11 items-center justify-center"
      >
        <svg
          aria-hidden
          viewBox="0 0 44 44"
          data-gravando={envio.situacao === 'gravando'}
          className="absolute inset-0 -rotate-90 data-[gravando=true]:animate-spin motion-reduce:animate-none"
        >
          <circle
            cx="22"
            cy="22"
            r={RAIO_DO_ANEL}
            fill="none"
            strokeWidth="3"
            className="stroke-white/30"
          />
          <circle
            cx="22"
            cy="22"
            r={RAIO_DO_ANEL}
            fill="none"
            strokeWidth="3"
            strokeLinecap="round"
            strokeDasharray={VOLTA_DO_ANEL}
            strokeDashoffset={VOLTA_DO_ANEL * (1 - arco / 100)}
            className="stroke-white transition-[stroke-dashoffset] duration-300"
          />
        </svg>
        {/* Depois do upload, a mensagem pode já ter sido gravada. */}
        {envio.situacao === 'enviando' && (
          <button
            type="button"
            aria-label="Cancelar envio"
            onClick={onCancelar}
            className="relative flex h-8 w-8 items-center justify-center rounded-full text-white hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  )
}
