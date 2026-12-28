import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { onTestFinished } from 'vitest'

import { createChatAdapterStub } from '../../test/chat-adapter-stub'
import { createRealtimeStub } from '../../test/realtime-stub'
import { setupUser } from '../../test/user-event'
import type { ChatAdapter } from '../adapter/chat-adapter'
import { ChatProvider } from '../adapter/chat-provider'
import { ChatMessageFeed } from '../components/message/chat-message-feed'
import type { MensagemItem } from '../entities/interface'
import { PARTICIPANTE_TIPO } from '../entities/tipo-participante'

const { conversa, chat } = vi.hoisted(() => ({
  conversa: { messages: [] as unknown[], hasMoreMessages: false },
  chat: {
    selectedId: 1,
    envioComAnexos: null as { id: number } | null,
  },
}))

vi.mock('../hooks/use-chamado-mensagens', () => ({
  useChamadoMensagens: () => ({
    messages: conversa.messages,
    isLoading: false,
    isFetchingMore: false,
    hasMoreMessages: conversa.hasMoreMessages,
    fetchOlderMessages: vi.fn(),
  }),
}))
vi.mock('../hooks/use-chamados-chat', () => ({
  useChamadosChat: () => chat,
}))
vi.mock('../components/message/chat-message-pendente', () => ({
  ChatMessagePendente: () => null,
}))
vi.mock('../hooks/use-chamados-list', () => ({
  useChamadosList: () => ({ chamados: [] }),
}))
vi.mock('../hooks/use-chamado-selecionado', () => ({
  useChamadoSelecionado: () => ({
    chamado: { id: 1, participante: null },
    isPending: false,
  }),
}))

const ALTURA_VISIVEL = 400

function criarMensagem(id: number, texto: string): MensagemItem {
  return {
    id,
    tipo: 'usuario',
    texto,
    remetente: { id: 2, nome: 'Marina', tipo: 'locatario', is_me: false },
    created_at: `22/12/2026 às 10:0${id}`,
    readed_at: null,
  }
}

function criarFeed(adapter: Partial<ChatAdapter> = {}) {
  return (
    <ChatProvider adapter={createChatAdapterStub(adapter)}>
      <ChatMessageFeed />
    </ChatProvider>
  )
}

// O happy-dom não calcula layout: a altura acompanha o tamanho do texto.
function simularAlturaPeloTexto() {
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(
    function (this: HTMLElement) {
      return this.textContent?.length ?? 0
    },
  )
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(
    ALTURA_VISIVEL,
  )
}

function renderizarFeed(adapter: Partial<ChatAdapter> = {}) {
  const queryClient = new QueryClient()
  return render(criarFeed(adapter), {
    wrapper: ({ children }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    ),
  })
}

describe('ChatMessageFeed ler mais', () => {
  beforeEach(simularAlturaPeloTexto)

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('não tira do lugar quem abriu a última mensagem quando chega outra', async () => {
    const user = setupUser()
    const longa = criarMensagem(1, 'palavra '.repeat(300))
    conversa.messages = [longa]
    const { rerender } = renderizarFeed()
    const lerMais = screen.getByRole('button', { name: 'Ler mais' })
    const feed = lerMais.closest('[data-pending]')!
    feed.scrollTop = feed.scrollHeight - ALTURA_VISIVEL
    const posicaoDaLeitura = feed.scrollTop

    await user.click(lerMais)
    conversa.messages = [longa, criarMensagem(2, 'chegou outra')]
    rerender(criarFeed())

    expect(feed.scrollTop).toBe(posicaoDaLeitura)
    expect(
      screen.getByRole('button', { name: 'Nova mensagem' }),
    ).toBeInTheDocument()
  })
})

// O áudio só com anexo é buscado depois do evento e entra pelo id: pode ficar
// antes de uma mensagem que chegou durante a busca.
describe('ChatMessageFeed mensagem fora de ordem', () => {
  beforeEach(simularAlturaPeloTexto)

  afterEach(() => {
    vi.restoreAllMocks()
  })

  function abrirConversa() {
    // Já lida: o divisor que importa é o das mensagens que chegam depois.
    const antiga = {
      ...criarMensagem(1, 'palavra '.repeat(300)),
      readed_at: '22/12/2026 às 10:05',
    }
    conversa.messages = [antiga]
    const { rerender } = renderizarFeed()
    const feed = screen.getByText(/palavra/).closest('[data-pending]')!

    return {
      feed,
      receber: (...mensagens: MensagemItem[]) => {
        conversa.messages = [antiga, ...mensagens]
        rerender(criarFeed())
      },
    }
  }

  it('mantém o fim à vista quando a mensagem entra antes da última', () => {
    const { feed, receber } = abrirConversa()
    const texto = criarMensagem(3, 'chegou durante a busca')

    receber(texto)
    receber(criarMensagem(2, 'o áudio buscado depois'), texto)

    expect(feed.scrollTop).toBe(feed.scrollHeight)
  })

  it('conta como nova a mensagem que entra antes da última', () => {
    const { feed, receber } = abrirConversa()
    feed.scrollTop = 0
    fireEvent.scroll(feed)
    const texto = criarMensagem(3, 'chegou durante a busca')

    receber(texto)
    receber(criarMensagem(2, 'o áudio buscado depois'), texto)

    expect(
      screen.getByRole('button', { name: '2 novas mensagens' }),
    ).toBeInTheDocument()
  })

  it('põe o divisor de não lidas antes da mensagem que entrou fora de ordem', () => {
    const { feed, receber } = abrirConversa()
    feed.scrollTop = 0
    fireEvent.scroll(feed)
    const texto = criarMensagem(3, 'chegou durante a busca')

    receber(texto)
    receber(criarMensagem(2, 'o áudio buscado depois'), texto)

    const divisor = screen.getByText('2 mensagens não lidas')
    const audio = screen.getByText('o áudio buscado depois')
    expect(
      divisor.compareDocumentPosition(audio) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })

  it('na conversa que abriu vazia, conta a mensagem que entra fora de ordem', () => {
    conversa.messages = []
    const { rerender } = renderizarFeed()
    const texto = {
      ...criarMensagem(3, `chegou primeiro ${'palavra '.repeat(300)}`),
      readed_at: '22/12/2026 às 10:05',
    }
    conversa.messages = [texto]
    rerender(criarFeed())
    const feed = screen.getByText(/chegou primeiro/).closest('[data-pending]')!

    conversa.messages = [
      { ...criarMensagem(2, 'o áudio buscado depois'), readed_at: null },
      texto,
    ]
    rerender(criarFeed())

    expect(feed.scrollTop).toBe(feed.scrollHeight)
  })

  it('não conta como novas as mensagens antigas carregadas ao subir', () => {
    // Longa, para a pessoa poder sair do fim da conversa.
    const recente = criarMensagem(5, `a mais recente ${'palavra '.repeat(300)}`)
    conversa.messages = [recente]
    conversa.hasMoreMessages = true
    onTestFinished(() => {
      conversa.hasMoreMessages = false
    })
    const { rerender } = renderizarFeed()
    const feed = screen.getByText(/a mais recente/).closest('[data-pending]')!
    feed.scrollTop = 0
    fireEvent.scroll(feed)

    conversa.messages = [criarMensagem(3, 'uma antiga'), recente]
    rerender(criarFeed())

    expect(
      screen.queryByRole('button', { name: /nova/i }),
    ).not.toBeInTheDocument()
  })
})

describe('ChatMessageFeed digitando', () => {
  function abrirConversa() {
    const { realtime, receberAviso } = createRealtimeStub()
    const aoRedimensionar = new Map<Element, () => void>()
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(private callback: () => void) {}
        observe(alvo: Element) {
          aoRedimensionar.set(alvo, this.callback)
        }

        unobserve() {}
        disconnect() {}
      },
    )
    conversa.messages = [criarMensagem(1, 'Bom dia')]
    renderizarFeed({ getRealtime: () => realtime })
    const feed = screen.getByText('Bom dia').closest('[data-pending]')!
    vi.spyOn(feed, 'scrollHeight', 'get').mockReturnValue(1000)
    vi.spyOn(feed, 'clientHeight', 'get').mockReturnValue(ALTURA_VISIVEL)

    return {
      feed,
      encolherFeed: () => aoRedimensionar.get(feed)?.(),
      outroLadoDigita: () =>
        receberAviso('digitando', { tipo: PARTICIPANTE_TIPO.LOCATARIO, id: 2 }),
      outroLadoGrava: () =>
        receberAviso('gravando', { tipo: PARTICIPANTE_TIPO.LOCATARIO, id: 2 }),
    }
  }

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('mostra os pontinhos e mantém o fim da conversa à vista', () => {
    const { feed, encolherFeed, outroLadoDigita } = abrirConversa()
    expect(screen.queryByTestId('chat-digitando')).not.toBeInTheDocument()

    outroLadoDigita()
    encolherFeed()

    expect(screen.getByTestId('chat-digitando-pontos')).toBeInTheDocument()
    expect(feed.scrollTop).toBe(1000)
  })

  it('mostra o microfone no lugar dos pontinhos enquanto o outro lado grava', () => {
    const { outroLadoGrava } = abrirConversa()

    outroLadoGrava()

    expect(screen.getByTestId('chat-digitando')).toBeInTheDocument()
    expect(screen.getByTestId('chat-gravando')).toBeInTheDocument()
    expect(
      screen.queryByTestId('chat-digitando-pontos'),
    ).not.toBeInTheDocument()
  })

  it('não puxa para o fim quem está lendo mensagens antigas', () => {
    const { feed, encolherFeed, outroLadoDigita } = abrirConversa()
    feed.scrollTop = 100
    fireEvent.scroll(feed)

    outroLadoDigita()
    encolherFeed()

    expect(screen.getByTestId('chat-digitando')).toBeInTheDocument()
    expect(feed.scrollTop).toBe(100)
  })
})

describe('ChatMessageFeed bolha do envio com anexos', () => {
  beforeEach(simularAlturaPeloTexto)

  afterEach(() => {
    chat.selectedId = 1
    chat.envioComAnexos = null
    vi.restoreAllMocks()
  })

  function abrirConversaLendoOInicio() {
    conversa.messages = [criarMensagem(1, 'palavra '.repeat(300))]
    const { rerender } = renderizarFeed()
    const feed = screen.getByText(/palavra/).closest('[data-pending]')!
    feed.scrollTop = 0
    return { feed, rerender }
  }

  it('leva ao fim da conversa a bolha que acabou de sair', () => {
    const { feed, rerender } = abrirConversaLendoOInicio()

    chat.envioComAnexos = { id: 7 }
    rerender(criarFeed())

    expect(feed.scrollTop).toBe(feed.scrollHeight)
  })

  it('não mexe na posição quando a bolha sai da conversa', () => {
    chat.envioComAnexos = { id: 7 }
    const { feed, rerender } = abrirConversaLendoOInicio()

    chat.envioComAnexos = null
    rerender(criarFeed())

    expect(feed.scrollTop).toBe(0)
  })

  it('não mexe na posição ao abrir um chamado que já tem bolha', () => {
    const { feed, rerender } = abrirConversaLendoOInicio()

    chat.selectedId = 2
    chat.envioComAnexos = { id: 7 }
    rerender(criarFeed())

    expect(feed.scrollTop).toBe(0)
  })
})
