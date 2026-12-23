import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'

import { createChatAdapterStub } from '../../test/chat-adapter-stub'
import { createRealtimeStub } from '../../test/realtime-stub'
import { setupUser } from '../../test/user-event'
import type { ChatAdapter } from '../adapter/chat-adapter'
import { ChatProvider } from '../adapter/chat-provider'
import { ChatMessageFeed } from '../components/message/chat-message-feed'
import type { MensagemItem } from '../entities/interface'
import { PARTICIPANTE_TIPO } from '../entities/tipo-participante'

const { conversa } = vi.hoisted(() => ({
  conversa: { messages: [] as unknown[] },
}))

vi.mock('../hooks/use-chamado-mensagens', () => ({
  useChamadoMensagens: () => ({
    messages: conversa.messages,
    isLoading: false,
    isFetchingMore: false,
    hasMoreMessages: false,
    fetchOlderMessages: vi.fn(),
  }),
}))
vi.mock('../hooks/use-chamados-chat', () => ({
  useChamadosChat: () => ({ selectedId: 1 }),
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

describe('ChatMessageFeed ler mais', () => {
  beforeEach(() => {
    // O happy-dom não calcula layout: a altura acompanha o tamanho do texto.
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(
      function (this: HTMLElement) {
        return this.textContent?.length ?? 0
      },
    )
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(
      ALTURA_VISIVEL,
    )
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('não tira do lugar quem abriu a última mensagem quando chega outra', async () => {
    const user = setupUser()
    const longa = criarMensagem(1, 'palavra '.repeat(300))
    conversa.messages = [longa]
    const queryClient = new QueryClient()
    const { rerender } = render(criarFeed(), {
      wrapper: ({ children }) => (
        <QueryClientProvider client={queryClient}>
          {children}
        </QueryClientProvider>
      ),
    })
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
    render(criarFeed({ getRealtime: () => realtime }), {
      wrapper: ({ children }) => (
        <QueryClientProvider client={new QueryClient()}>
          {children}
        </QueryClientProvider>
      ),
    })
    const feed = screen.getByText('Bom dia').closest('[data-pending]')!
    vi.spyOn(feed, 'scrollHeight', 'get').mockReturnValue(1000)
    vi.spyOn(feed, 'clientHeight', 'get').mockReturnValue(ALTURA_VISIVEL)

    return {
      feed,
      encolherFeed: () => aoRedimensionar.get(feed)?.(),
      outroLadoDigita: () =>
        receberAviso('digitando', { tipo: PARTICIPANTE_TIPO.LOCATARIO, id: 2 }),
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

    expect(screen.getByTestId('chat-digitando')).toBeInTheDocument()
    expect(feed.scrollTop).toBe(1000)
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
