import { X } from 'lucide-react'

import { ANEXO_TIPO, getAnexoTipo } from '../../entities/tipo-anexo'
import type { AnexoPreview } from '../../hooks/use-chamado-anexos'
import { useChamadosChat } from '../../hooks/use-chamados-chat'
import { useEnvioComAnexos } from '../../hooks/use-envio-com-anexos'
import { ChatAnexoPrevia } from '../anexo/chat-anexo-previa'
import { ChatMessageBody } from './chat-message-body'

const ROTULO_DA_SITUACAO = {
  gravando: 'Enviando...',
  falhou: 'Não enviada',
} as const

const RAIO_DO_ANEL = 18
const VOLTA_DO_ANEL = 2 * Math.PI * RAIO_DO_ANEL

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
  const { envioComAnexos: envio, tentarDeNovo, descartar } = useEnvioComAnexos()

  if (!envio || selectedId === null) return null
  const chamadoId = selectedId

  function handleCancelar() {
    envio?.cancelar()
  }

  function handleDescartar() {
    descartar(chamadoId)
  }

  function handleTentarDeNovo() {
    tentarDeNovo(chamadoId)
  }

  const isFalhou = envio.situacao === 'falhou'
  const isDestaque =
    envio.previews.length === 1 && isImagemOuVideo(envio.previews[0])
  const progresso = Math.round(envio.progresso)
  const rotulo =
    envio.situacao === 'enviando'
      ? `Enviando... ${progresso}%`
      : ROTULO_DA_SITUACAO[envio.situacao]

  return (
    <div className="flex items-start justify-end pl-8">
      <div className="flex max-w-[560px] flex-col gap-1.5">
        <div className="flex items-center gap-2 whitespace-nowrap">
          <p className="min-w-0 flex-1 overflow-hidden text-ellipsis text-sm font-medium text-secondary">
            Você
          </p>
          <span
            data-falhou={isFalhou}
            className="shrink-0 text-xs text-quaternary data-[falhou=true]:text-error-primary"
          >
            {rotulo}
          </span>
        </div>

        <div className="rounded-bl-lg rounded-br-lg rounded-tl-lg border border-secondary bg-primary px-3 py-2 dark:bg-tertiary">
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

            {/* Por cima de todos os anexos: eles sobem juntos. */}
            {!isFalhou && (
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
                      strokeDashoffset={
                        VOLTA_DO_ANEL * (1 - Math.max(progresso, 5) / 100)
                      }
                      className="stroke-white transition-[stroke-dashoffset] duration-300"
                    />
                  </svg>
                  {/* Depois do upload, a mensagem pode já ter sido gravada. */}
                  {envio.situacao === 'enviando' && (
                    <button
                      type="button"
                      aria-label="Cancelar envio"
                      onClick={handleCancelar}
                      className="relative flex h-8 w-8 items-center justify-center rounded-full text-white hover:bg-white/10"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {isFalhou && (
          <div className="flex justify-end gap-4 text-xs font-semibold">
            <button
              type="button"
              onClick={handleDescartar}
              className="min-h-11 text-tertiary hover:text-secondary md:min-h-0"
            >
              Descartar
            </button>
            <button
              type="button"
              onClick={handleTentarDeNovo}
              className="hover:text-brand-secondary_hover min-h-11 text-brand-secondary md:min-h-0"
            >
              Tentar de novo
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
