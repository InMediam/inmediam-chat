import {
  focusManager,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import { onTestFinished, vi } from 'vitest'

import { createChatAdapterStub } from '../../test/chat-adapter-stub'
import { setupUser } from '../../test/user-event'
import { ChatProvider } from '../adapter/chat-provider'
import { ChatMessage } from '../components/chat-message'
import type { MensagemView } from '../entities/interface'

const baseOwnerMessage: MensagemView = {
  id: '1',
  tipo: 'usuario',
  author: 'Você',
  isMe: true,
  body: 'Olá, como posso ajudar?',
  time: '10:00',
  read: false,
  anexos: [],
}

describe('ChatMessage read receipts', () => {
  it('shows single check (Enviada) when own message is not read', () => {
    render(<ChatMessage message={baseOwnerMessage} participante={null} />)

    expect(screen.getByLabelText('Enviada')).toBeInTheDocument()
    expect(screen.queryByLabelText('Lida')).not.toBeInTheDocument()
  })

  it('shows double check (Lida) when own message is read', () => {
    render(
      <ChatMessage
        message={{ ...baseOwnerMessage, read: true }}
        participante={null}
      />,
    )

    expect(screen.getByLabelText('Lida')).toBeInTheDocument()
    expect(screen.queryByLabelText('Enviada')).not.toBeInTheDocument()
  })

  it('does not show receipts on incoming messages', () => {
    render(
      <ChatMessage
        message={{ ...baseOwnerMessage, isMe: false, read: true }}
        participante={{ id: 1, nome: 'Marina', tipo: 'locatario', foto: null }}
      />,
    )

    expect(screen.queryByLabelText('Lida')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Enviada')).not.toBeInTheDocument()
  })
})

describe('ChatMessage links', () => {
  it('mostra o link da mensagem clicável, abrindo em nova aba', () => {
    render(
      <ChatMessage
        message={{ ...baseOwnerMessage, body: 'veja https://exemplo.com.' }}
        participante={null}
      />,
    )

    const link = screen.getByRole('link', { name: 'https://exemplo.com' })
    expect(link).toHaveAttribute('href', 'https://exemplo.com')
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  })
})

describe('ChatMessage ler mais', () => {
  const mensagemLonga = `${'palavra '.repeat(70)}fim`

  it('não mostra o botão na mensagem curta', () => {
    render(<ChatMessage message={baseOwnerMessage} participante={null} />)

    expect(
      screen.queryByRole('button', { name: 'Ler mais' }),
    ).not.toBeInTheDocument()
  })

  it('corta a mensagem longa e mostra o texto inteiro ao clicar em Ler mais', async () => {
    const user = setupUser()
    render(
      <ChatMessage
        message={{ ...baseOwnerMessage, body: mensagemLonga }}
        participante={null}
      />,
    )
    expect(screen.queryByText(/fim$/)).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Ler mais' }))

    expect(screen.getByText(/fim$/)).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Ler mais' }),
    ).not.toBeInTheDocument()
  })
  it('leva o foco para o texto ao abrir pelo teclado, sem perder o lugar', async () => {
    const user = setupUser()
    render(
      <ChatMessage
        message={{ ...baseOwnerMessage, body: mensagemLonga }}
        participante={null}
      />,
    )

    screen.getByRole('button', { name: 'Ler mais' }).focus()
    await user.keyboard('{Enter}')

    expect(screen.getByText(/fim$/)).toHaveFocus()
  })
})

describe('ChatMessage só com anexo', () => {
  it('mostra a mensagem sem texto, só com o anexo, dos dois lados', () => {
    const soAnexo: MensagemView = {
      ...baseOwnerMessage,
      body: null,
      anexos: [{ url: '/anexos/1', mime: 'application/pdf', bytes: 1024 }],
    }

    render(
      <QueryClientProvider client={new QueryClient()}>
        <ChatProvider adapter={createChatAdapterStub()}>
          <ChatMessage message={soAnexo} participante={null} />
          <ChatMessage
            message={{ ...soAnexo, id: '2', isMe: false }}
            participante={null}
          />
        </ChatProvider>
      </QueryClientProvider>,
    )

    expect(
      screen.getAllByRole('button', { name: /Visualizar arquivo/ }),
    ).toHaveLength(2)
  })
})

describe('ChatMessage com áudio', () => {
  const URL_ASSINADA = 'https://storage.test/audio.m4a?assinatura=1'
  const URL_RENOVADA = 'https://storage.test/audio.m4a?assinatura=2'
  let queryClient: QueryClient

  class IntersectionObserverQueJaEntrou {
    constructor(private readonly callback: IntersectionObserverCallback) {}

    observe() {
      this.callback(
        [{ isIntersecting: true } as IntersectionObserverEntry],
        this as unknown as IntersectionObserver,
      )
    }

    disconnect() {}
  }

  class IntersectionObserverForaDaTela {
    static ultimo: IntersectionObserverForaDaTela | null = null

    constructor(private readonly callback: IntersectionObserverCallback) {
      IntersectionObserverForaDaTela.ultimo = this
    }

    observe() {}

    disconnect() {}

    entrar() {
      this.callback(
        [{ isIntersecting: true } as IntersectionObserverEntry],
        this as unknown as IntersectionObserver,
      )
    }
  }

  function renderComAnexos(
    anexos: MensagemView['anexos'],
    { naTela = true } = {},
  ) {
    vi.stubGlobal(
      'IntersectionObserver',
      naTela ? IntersectionObserverQueJaEntrou : IntersectionObserverForaDaTela,
    )
    onTestFinished(() => {
      vi.unstubAllGlobals()
    })

    const adapter = createChatAdapterStub()
    vi.mocked(adapter.api.get).mockResolvedValue({
      data: { url: URL_ASSINADA },
    })

    // Sem retry: a busca que falha vira erro na hora, como depois das
    // tentativas automáticas do React Query.
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })

    render(
      <QueryClientProvider client={queryClient}>
        <ChatProvider adapter={adapter}>
          <ChatMessage
            message={{ ...baseOwnerMessage, body: null, anexos }}
            participante={null}
          />
        </ChatProvider>
      </QueryClientProvider>,
    )

    return { adapter }
  }

  const anexoDeAudio = { url: '/anexos/9', mime: 'audio/mp4', bytes: 2048 }

  it('mostra o player com a URL assinada no lugar da miniatura', async () => {
    const { adapter } = renderComAnexos([anexoDeAudio])

    const player = await screen.findByLabelText('Mensagem de áudio')

    await waitFor(() => expect(player).toHaveAttribute('src', URL_ASSINADA))
    expect(adapter.api.get).toHaveBeenCalledWith('/anexos/9')
    expect(
      screen.queryByRole('button', { name: /Visualizar/ }),
    ).not.toBeInTheDocument()
  })

  it('só pede a URL assinada quando o player chega perto da tela', async () => {
    const { adapter } = renderComAnexos([anexoDeAudio], { naTela: false })
    const player = screen.getByLabelText('Mensagem de áudio')

    expect(adapter.api.get).not.toHaveBeenCalled()
    expect(player).not.toHaveAttribute('src')

    const observer = IntersectionObserverForaDaTela.ultimo
    if (!observer) throw new Error('IntersectionObserver não foi criado')
    act(() => observer.entrar())

    await waitFor(() => expect(player).toHaveAttribute('src', URL_ASSINADA))
    expect(adapter.api.get).toHaveBeenCalledWith('/anexos/9')
  })

  it('mostra o player e a miniatura quando a mensagem tem áudio e imagem', async () => {
    renderComAnexos([
      anexoDeAudio,
      { url: '/anexos/10', mime: 'image/png', bytes: 1024 },
    ])

    expect(
      await screen.findByLabelText('Mensagem de áudio'),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Visualizar imagem' }),
    ).toBeInTheDocument()
  })

  it('oferece baixar quando nem a URL renovada toca', async () => {
    const { adapter } = renderComAnexos([anexoDeAudio])
    vi.mocked(adapter.api.get).mockResolvedValue({
      data: { url: URL_RENOVADA },
    })
    const player = await screen.findByLabelText('Mensagem de áudio')
    await waitFor(() => expect(player).toHaveAttribute('src', URL_ASSINADA))

    act(() => {
      player.dispatchEvent(new Event('error'))
    })
    await waitFor(() => expect(player).toHaveAttribute('src', URL_RENOVADA))
    act(() => {
      player.dispatchEvent(new Event('error'))
    })

    expect(
      await screen.findByText('Não foi possível tocar este áudio.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Baixar áudio' })).toHaveAttribute(
      'href',
      URL_RENOVADA,
    )
  })

  // As duas URLs falham no player: aparece o aviso com o "Baixar áudio".
  async function mostrarAvisoComBaixar(player: HTMLElement) {
    act(() => {
      player.dispatchEvent(new Event('error'))
    })
    await waitFor(() => expect(player).toHaveAttribute('src', URL_RENOVADA))
    act(() => {
      player.dispatchEvent(new Event('error'))
    })
    return screen.findByRole('link', { name: 'Baixar áudio' })
  }

  it('o "Baixar áudio" troca o link antes de ele vencer', async () => {
    const { adapter } = renderComAnexos([anexoDeAudio])
    vi.mocked(adapter.api.get).mockResolvedValue({
      data: { url: URL_RENOVADA },
    })
    const player = await screen.findByLabelText('Mensagem de áudio')
    await waitFor(() => expect(player).toHaveAttribute('src', URL_ASSINADA))
    vi.useFakeTimers({ shouldAdvanceTime: true })
    onTestFinished(() => {
      vi.useRealTimers()
    })

    const link = await mostrarAvisoComBaixar(player)
    expect(link).toHaveAttribute('href', URL_RENOVADA)
    const urlSeguinte = 'https://storage.test/audio.m4a?assinatura=3'
    vi.mocked(adapter.api.get).mockResolvedValue({ data: { url: urlSeguinte } })
    await act(() => vi.advanceTimersByTimeAsync(1000 * 60 * 8))

    expect(screen.getByRole('link', { name: 'Baixar áudio' })).toHaveAttribute(
      'href',
      urlSeguinte,
    )
  })

  it('não oferece baixar a URL que expirou quando a renovação não traz outra', async () => {
    renderComAnexos([anexoDeAudio])
    const player = await screen.findByLabelText('Mensagem de áudio')
    await waitFor(() => expect(player).toHaveAttribute('src', URL_ASSINADA))

    act(() => {
      player.dispatchEvent(new Event('error'))
    })

    expect(
      await screen.findByText('Não foi possível tocar este áudio.'),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: 'Baixar áudio' }),
    ).not.toBeInTheDocument()
  })

  // Passa do prazo de 8 min da URL e simula a pessoa voltando para a janela.
  function voltarParaAJanelaDepoisDoPrazo() {
    const agora = Date.now()
    vi.spyOn(Date, 'now').mockReturnValue(agora + 1000 * 60 * 9)
    onTestFinished(() => {
      vi.mocked(Date.now).mockRestore()
      focusManager.setFocused(undefined)
    })
    act(() => {
      focusManager.setFocused(false)
      focusManager.setFocused(true)
    })
  }

  it('não busca de novo a URL do anexo ao voltar para a janela', async () => {
    const { adapter } = renderComAnexos([anexoDeAudio])
    const player = await screen.findByLabelText('Mensagem de áudio')
    await waitFor(() => expect(player).toHaveAttribute('src', URL_ASSINADA))
    const buscas = vi.mocked(adapter.api.get).mock.calls.length

    // Passado o prazo da URL, voltar para a janela a trocaria, e a foto ou o
    // vídeo na tela seria baixado de novo.
    voltarParaAJanelaDepoisDoPrazo()
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)))

    expect(adapter.api.get).toHaveBeenCalledTimes(buscas)
  })

  it('com o aviso do áudio aberto, voltar para a janela renova o "Baixar áudio"', async () => {
    const { adapter } = renderComAnexos([anexoDeAudio])
    vi.mocked(adapter.api.get).mockResolvedValue({
      data: { url: URL_RENOVADA },
    })
    const player = await screen.findByLabelText('Mensagem de áudio')
    await waitFor(() => expect(player).toHaveAttribute('src', URL_ASSINADA))
    await mostrarAvisoComBaixar(player)
    const urlSeguinte = 'https://storage.test/audio.m4a?assinatura=3'
    vi.mocked(adapter.api.get).mockResolvedValue({ data: { url: urlSeguinte } })

    voltarParaAJanelaDepoisDoPrazo()

    await waitFor(() =>
      expect(
        screen.getByRole('link', { name: 'Baixar áudio' }),
      ).toHaveAttribute('href', urlSeguinte),
    )
  })

  it('com a galeria aberta, voltar para a janela renova o link do anexo', async () => {
    const user = setupUser()
    const { adapter } = renderComAnexos([
      { url: '/anexos/12', mime: 'image/png', bytes: 1024 },
    ])
    await user.click(
      await screen.findByRole('button', { name: 'Visualizar imagem' }),
    )
    await screen.findByRole('link', { name: 'Download' })
    const buscas = vi.mocked(adapter.api.get).mock.calls.length

    voltarParaAJanelaDepoisDoPrazo()

    await waitFor(() =>
      expect(adapter.api.get).toHaveBeenCalledTimes(buscas + 1),
    )
  })

  it('continua tocando quando a busca da URL em segundo plano falha', async () => {
    const { adapter } = renderComAnexos([anexoDeAudio])
    const player = await screen.findByLabelText('Mensagem de áudio')
    await waitFor(() => expect(player).toHaveAttribute('src', URL_ASSINADA))

    vi.mocked(adapter.api.get).mockRejectedValue(new Error('rede'))
    await act(async () => {
      await queryClient.refetchQueries({ queryKey: ['anexo-url'] })
    })
    // O React Query avisa os componentes no próximo ciclo; sem esperar por ele,
    // a asserção abaixo olharia a tela de antes da falha.
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
    expect(
      queryClient.getQueryState(['anexo-url', anexoDeAudio.url])?.status,
    ).toBe('error')

    expect(screen.getByLabelText('Mensagem de áudio')).toHaveAttribute(
      'src',
      URL_ASSINADA,
    )
    expect(
      screen.queryByText('Não foi possível tocar este áudio.'),
    ).not.toBeInTheDocument()
  })
})
