import {
  createContext,
  useCallback,
  useDeferredValue,
  useEffect,
  useRef,
  useState,
} from 'react'
import { useSearchParams } from 'react-router-dom'

import type { AnexoRef } from '../api/send-mensagem'
import type { ChamadoFiltro } from '../entities/enum'
import { CHAMADO_FILTRO } from '../entities/enum'
import type { AnexoPreview } from '../hooks/use-chamado-anexos'
import { revogarPrevias } from '../hooks/use-chamado-anexos'

export const CHAMADO_DIALOG = {
  NOVO: 'novo',
  DETAILS: 'details',
  FINALIZAR: 'finalizar',
  REABRIR: 'reabrir',
} as const

export type ChamadoDialog = (typeof CHAMADO_DIALOG)[keyof typeof CHAMADO_DIALOG]

// A mensagem com anexos que ainda está subindo, ou que não foi enviada (falhou
// ou foi cancelada) e espera a pessoa tentar de novo ou descartar.
export interface EnvioComAnexos {
  id: number
  texto: string
  previews: AnexoPreview[]
  // Quanto dos bytes já subiu, de 0 a 100.
  progresso: number
  situacao: 'enviando' | 'gravando' | 'falhou'
  cancelar: () => void
  // O maior id na conversa quando a mensagem saiu: a dela vem depois.
  ultimoIdAntes: number
  // Os anexos que já subiram: tentar de novo refaz só a gravação.
  anexos: AnexoRef[] | null
  // A gravação ficou sem resposta e não deu para conferir se ela entrou:
  // tentar de novo confere antes de gravar.
  isSemResposta: boolean
}

export const CHAMADOS_CHAT_MOBILE_VIEW = {
  LIST: 'list',
  CHAT: 'chat',
} as const

export type ChamadosChatMobileView =
  (typeof CHAMADOS_CHAT_MOBILE_VIEW)[keyof typeof CHAMADOS_CHAT_MOBILE_VIEW]

const FILTER_VALUES: ChamadoFiltro[] = [
  CHAMADO_FILTRO.TODOS,
  CHAMADO_FILTRO.EM_ABERTO,
  CHAMADO_FILTRO.FINALIZADOS,
  CHAMADO_FILTRO.NAO_LIDOS,
]

const MIN_SEARCH_LENGTH = 3

interface ChamadosChatContextProps {
  locacaoId?: number
  emptyStateDescription?: string
  filter: ChamadoFiltro
  search: string
  effectiveSearch: string
  selectedId: number | null
  mobileView: ChamadosChatMobileView
  dialog: ChamadoDialog | null
  draft: string
  setFilter: (filter: ChamadoFiltro) => void
  setSearch: (search: string) => void
  selectChamado: (id: number) => void
  clearSelection: () => void
  backToList: () => void
  openDialog: (dialog: ChamadoDialog) => void
  closeDialog: () => void
  setDraft: (value: string) => void
  clearDraft: (chamadoId: number) => void
  // O áudio do chamado aberto cujo envio falhou. Fica por chamado, como o
  // rascunho: trocar de chamado não o perde.
  audioComFalha: File | null
  guardarAudioComFalha: (chamadoId: number, audio: File | null) => void
  // Se o chamado aberto tem um áudio subindo. Fica aqui, e não no painel, que é
  // recriado ao trocar de chamado e esqueceria o envio em andamento.
  audioEnviando: boolean
  marcarAudioEnviando: (chamadoId: number, enviando: boolean) => void
  // A gravação que ficou para trás ao trocar de chamado, à espera de enviar ou
  // descartar.
  gravacaoGuardada: File | null
  guardarGravacao: (chamadoId: number, gravacao: File | null) => void
  // Por chamado, como o áudio: o painel recriado ao trocar de chamado não perde
  // o envio, que continua subindo.
  envioComAnexos: EnvioComAnexos | null
  atualizarEnvioComAnexos: (
    chamadoId: number,
    atualizar: (atual: EnvioComAnexos | null) => EnvioComAnexos | null,
  ) => void
  // O envio como está agora, para quem continua rodando depois de a tela ter
  // mudado (o upload que termina, a gravação que responde).
  lerEnvioComAnexos: (chamadoId: number) => EnvioComAnexos | null
}

interface ChamadosChatProviderProps {
  children: React.ReactNode
  locacaoId?: number
  defaultFilter?: ChamadoFiltro
  emptyStateDescription?: string
}

export const ChamadosChatContext = createContext<ChamadosChatContextProps>(
  {} as ChamadosChatContextProps,
)

function readFilterFromParams(
  params: URLSearchParams,
  fallback: ChamadoFiltro,
): ChamadoFiltro {
  const status = params.get('status')
  return status && FILTER_VALUES.includes(status as ChamadoFiltro)
    ? (status as ChamadoFiltro)
    : fallback
}

function readSelectedIdFromParams(params: URLSearchParams): number | null {
  const value = Number(params.get('chamado'))
  return Number.isInteger(value) && value > 0 ? value : null
}

// Põe ou tira (`null`) o valor de um chamado, sem mexer nos outros.
function comValorDoChamado<T>(
  prev: Record<number, T>,
  chamadoId: number,
  valor: T | null,
): Record<number, T> {
  const next = { ...prev }
  if (valor === null) delete next[chamadoId]
  else next[chamadoId] = valor
  return next
}

export function ChamadosChatProvider({
  children,
  locacaoId,
  defaultFilter = CHAMADO_FILTRO.EM_ABERTO,
  emptyStateDescription,
}: ChamadosChatProviderProps) {
  const [searchParams, setSearchParams] = useSearchParams()
  const [mobileView, setMobileView] = useState<ChamadosChatMobileView>(
    CHAMADOS_CHAT_MOBILE_VIEW.LIST,
  )
  const [dialog, setDialog] = useState<ChamadoDialog | null>(null)
  const [drafts, setDrafts] = useState<Record<number, string>>({})
  const [audiosComFalha, setAudiosComFalha] = useState<Record<number, File>>({})
  const [chamadosEnviandoAudio, setChamadosEnviandoAudio] = useState<
    Record<number, true>
  >({})
  const [gravacoesGuardadas, setGravacoesGuardadas] = useState<
    Record<number, File>
  >({})
  const [enviosComAnexos, setEnviosComAnexos] = useState<
    Record<number, EnvioComAnexos>
  >({})

  const filter = readFilterFromParams(searchParams, defaultFilter)
  const selectedId = readSelectedIdFromParams(searchParams)
  const search = searchParams.get('search') ?? ''

  // O termo efetivo é derivado aqui, e não em cada consumidor, para que todos
  // os `useChamadosList` compartilhem a mesma query key e uma única requisição.
  const deferredSearch = useDeferredValue(search)
  const trimmedSearch = deferredSearch.trim()
  const effectiveSearch =
    trimmedSearch.length >= MIN_SEARCH_LENGTH ? trimmedSearch : ''

  const setSearch = useCallback(
    (next: string) => {
      setSearchParams(
        (state) => {
          const value = next.trim()
          if (value) state.set('search', value)
          else state.delete('search')
          return state
        },
        { replace: true },
      )
    },
    [setSearchParams],
  )

  const setFilter = useCallback(
    (next: ChamadoFiltro) => {
      setSearchParams(
        (state) => {
          state.set('status', next)
          return state
        },
        { replace: true },
      )
    },
    [setSearchParams],
  )

  const setSelectedId = useCallback(
    (next: number | null) => {
      setSearchParams(
        (state) => {
          if (next === null) state.delete('chamado')
          else state.set('chamado', String(next))
          return state
        },
        { replace: true },
      )
    },
    [setSearchParams],
  )

  const selectChamado = useCallback(
    (id: number) => {
      setSelectedId(id)
      setMobileView(CHAMADOS_CHAT_MOBILE_VIEW.CHAT)
    },
    [setSelectedId],
  )

  const clearSelection = useCallback(() => setSelectedId(null), [setSelectedId])

  const backToList = useCallback(
    () => setMobileView(CHAMADOS_CHAT_MOBILE_VIEW.LIST),
    [],
  )

  const openDialog = useCallback((next: ChamadoDialog) => setDialog(next), [])

  const closeDialog = useCallback(() => setDialog(null), [])

  const setDraft = useCallback(
    (value: string) => {
      if (selectedId === null) return
      setDrafts((prev) => ({ ...prev, [selectedId]: value }))
    },
    [selectedId],
  )

  const clearDraft = useCallback((chamadoId: number) => {
    setDrafts((prev) => comValorDoChamado(prev, chamadoId, null))
  }, [])

  const draft = selectedId === null ? '' : (drafts[selectedId] ?? '')

  const guardarAudioComFalha = useCallback(
    (chamadoId: number, audio: File | null) => {
      setAudiosComFalha((prev) => comValorDoChamado(prev, chamadoId, audio))
    },
    [],
  )

  const audioComFalha =
    selectedId === null ? null : (audiosComFalha[selectedId] ?? null)

  const marcarAudioEnviando = useCallback(
    (chamadoId: number, enviando: boolean) => {
      setChamadosEnviandoAudio((prev) =>
        comValorDoChamado(prev, chamadoId, enviando ? true : null),
      )
    },
    [],
  )

  const audioEnviando =
    selectedId !== null && chamadosEnviandoAudio[selectedId] === true

  const guardarGravacao = useCallback(
    (chamadoId: number, gravacao: File | null) => {
      setGravacoesGuardadas((prev) =>
        comValorDoChamado(prev, chamadoId, gravacao),
      )
    },
    [],
  )

  const gravacaoGuardada =
    selectedId === null ? null : (gravacoesGuardadas[selectedId] ?? null)

  // A referência é a fonte, e o estado só a desenha: o envio que segue
  // rodando lê o valor atual na hora, sem esperar o próximo render.
  const enviosComAnexosRef = useRef<Record<number, EnvioComAnexos>>({})

  const atualizarEnvioComAnexos = useCallback(
    (
      chamadoId: number,
      atualizar: (atual: EnvioComAnexos | null) => EnvioComAnexos | null,
    ) => {
      const atuais = enviosComAnexosRef.current
      const proximos = comValorDoChamado(
        atuais,
        chamadoId,
        atualizar(atuais[chamadoId] ?? null),
      )
      enviosComAnexosRef.current = proximos
      setEnviosComAnexos(proximos)
    },
    [],
  )

  const lerEnvioComAnexos = useCallback(
    (chamadoId: number) => enviosComAnexosRef.current[chamadoId] ?? null,
    [],
  )

  // Sair da tela de chamados encerra as bolhas: sem elas, o resultado não
  // teria onde aparecer. O upload para, como no ×; a gravação já pedida segue,
  // mas sem avisar falha fora da tela.
  useEffect(
    () => () => {
      Object.values(enviosComAnexosRef.current).forEach((envio) => {
        if (envio.situacao === 'enviando') envio.cancelar()
        revogarPrevias(envio.previews)
      })
      enviosComAnexosRef.current = {}
    },
    [],
  )

  const envioComAnexos =
    selectedId === null ? null : (enviosComAnexos[selectedId] ?? null)

  return (
    <ChamadosChatContext.Provider
      value={{
        locacaoId,
        emptyStateDescription,
        filter,
        search,
        effectiveSearch,
        selectedId,
        mobileView,
        dialog,
        draft,
        setFilter,
        setSearch,
        selectChamado,
        clearSelection,
        backToList,
        openDialog,
        closeDialog,
        setDraft,
        clearDraft,
        audioComFalha,
        guardarAudioComFalha,
        audioEnviando,
        marcarAudioEnviando,
        gravacaoGuardada,
        guardarGravacao,
        envioComAnexos,
        atualizarEnvioComAnexos,
        lerEnvioComAnexos,
      }}
    >
      {children}
    </ChamadosChatContext.Provider>
  )
}
