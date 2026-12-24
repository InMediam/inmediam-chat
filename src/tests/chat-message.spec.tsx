import {
  focusManager,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import { useReducedMotion } from 'framer-motion'
import { onTestFinished, vi } from 'vitest'

import { createChatAdapterStub } from '../../test/chat-adapter-stub'
import { setupUser } from '../../test/user-event'
import { ChatProvider } from '../adapter/chat-provider'
import { ChatMessage } from '../components/chat-message'
import type { MensagemView } from '../entities/interface'

vi.mock('framer-motion', async (importOriginal) => ({
  ...(await importOriginal<typeof import('framer-motion')>()),
  useReducedMotion: vi.fn(() => false),
}))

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

describe('ChatMessage com áudio e vídeo', () => {
  const URL_ASSINADA = 'https://storage.test/anexo?assinatura=1'
  const URL_RENOVADA = 'https://storage.test/anexo?assinatura=2'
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

    const { unmount } = render(
      <QueryClientProvider client={queryClient}>
        <ChatProvider adapter={adapter}>
          <ChatMessage
            message={{ ...baseOwnerMessage, body: null, anexos }}
            participante={null}
          />
        </ChatProvider>
      </QueryClientProvider>,
    )

    return { adapter, unmount }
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

  const imagem = (id: number) => ({
    url: `/anexos/${id}`,
    mime: 'image/png',
    bytes: 1024,
  })

  it('mostra os anexos lado a lado, e cada um abre o seu na galeria', async () => {
    const user = setupUser()
    renderComAnexos([imagem(1), imagem(2)])

    const miniaturas = await screen.findAllByRole('button', {
      name: 'Visualizar imagem',
    })
    await user.click(miniaturas[1])

    expect(await screen.findByText('2 / 2')).toBeInTheDocument()
  })

  it('mostra grande a foto ou o vídeo sozinho, e o documento continua pequeno', async () => {
    const { unmount } = renderComAnexos([imagem(1)])
    expect(
      await screen.findByRole('button', { name: 'Visualizar imagem' }),
    ).toHaveAttribute('data-destaque', 'true')
    unmount()

    renderComAnexos([{ url: '/anexos/2', mime: 'application/pdf', bytes: 1 }])
    expect(
      await screen.findByRole('button', { name: 'Visualizar arquivo PDF' }),
    ).toHaveAttribute('data-destaque', 'false')
  })

  it('na mensagem com mais de 4 anexos, a quarta miniatura diz quantos faltam', async () => {
    const user = setupUser()
    renderComAnexos([1, 2, 3, 4, 5, 6].map(imagem))

    await screen.findAllByRole('button', { name: 'Visualizar imagem' })
    await user.click(
      screen.getByRole('button', { name: 'Visualizar imagem e mais 2 anexos' }),
    )

    expect(await screen.findByText('4 / 6')).toBeInTheDocument()
  })

  const anexoDeVideo = { url: '/anexos/11', mime: 'video/mp4', bytes: 4096 }

  async function abrirVideoNaGaleria(user: ReturnType<typeof setupUser>) {
    const [primeiro] = await screen.findAllByRole('button', {
      name: 'Assistir vídeo',
    })
    await user.click(primeiro)
    const player = await screen.findByLabelText('Vídeo do anexo')
    await waitFor(() => expect(player).toHaveAttribute('src', URL_ASSINADA))
    return player
  }

  it('mostra a miniatura do vídeo e toca na galeria com a URL assinada', async () => {
    const user = setupUser()
    renderComAnexos([anexoDeVideo])

    const player = await abrirVideoNaGaleria(user)

    expect(player).toHaveAttribute('controls')
  })

  it('oferece baixar quando nem a URL renovada toca o vídeo', async () => {
    const user = setupUser()
    const { adapter } = renderComAnexos([anexoDeVideo])
    const player = await abrirVideoNaGaleria(user)
    vi.mocked(adapter.api.get).mockResolvedValue({
      data: { url: URL_RENOVADA },
    })

    act(() => {
      player.dispatchEvent(new Event('error'))
    })
    await waitFor(() => expect(player).toHaveAttribute('src', URL_RENOVADA))
    act(() => {
      player.dispatchEvent(new Event('error'))
    })

    expect(
      await screen.findByText('Não foi possível tocar este vídeo.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Baixar vídeo' })).toHaveAttribute(
      'href',
      URL_RENOVADA,
    )
  })

  it('mostra o ícone na miniatura quando o navegador não abre o vídeo', async () => {
    renderComAnexos([anexoDeVideo])
    const botao = await screen.findByRole('button', { name: 'Assistir vídeo' })
    const quadro = await within(botao).findByTestId('chat-anexo-quadro')

    act(() => {
      quadro.dispatchEvent(new Event('error'))
    })

    expect(
      within(botao).queryByTestId('chat-anexo-quadro'),
    ).not.toBeInTheDocument()
    expect(botao).toHaveTextContent('MP4')
  })

  it('não repete o Download do cabeçalho quando o vídeo não toca', async () => {
    const user = setupUser()
    renderComAnexos([anexoDeVideo])
    const player = await abrirVideoNaGaleria(user)
    expect(screen.getByRole('link', { name: 'Download' })).toBeInTheDocument()

    Object.defineProperty(player, 'videoWidth', { value: 0 })
    act(() => {
      player.dispatchEvent(new Event('loadedmetadata'))
    })

    await screen.findByRole('link', { name: 'Baixar vídeo' })
    expect(
      screen.queryByRole('link', { name: 'Download' }),
    ).not.toBeInTheDocument()
  })

  it('volta a oferecer o Download ao reabrir o vídeo que tinha falhado', async () => {
    const user = setupUser()
    renderComAnexos([
      anexoDeVideo,
      { url: '/anexos/12', mime: 'image/png', bytes: 1024 },
    ])
    const player = await abrirVideoNaGaleria(user)
    Object.defineProperty(player, 'videoWidth', { value: 0 })
    act(() => {
      player.dispatchEvent(new Event('loadedmetadata'))
    })
    await screen.findByRole('link', { name: 'Baixar vídeo' })

    await user.click(screen.getByRole('button', { name: 'Próximo anexo' }))
    await user.click(screen.getByRole('button', { name: 'Anexo anterior' }))

    await screen.findByLabelText('Vídeo do anexo')
    expect(screen.getByRole('link', { name: 'Download' })).toBeInTheDocument()
  })

  it('leva o foco ao aviso quando o vídeo focado deixa de tocar', async () => {
    const user = setupUser()
    renderComAnexos([anexoDeVideo])
    const player = await abrirVideoNaGaleria(user)
    act(() => player.focus())

    Object.defineProperty(player, 'videoWidth', { value: 0 })
    act(() => {
      player.dispatchEvent(new Event('loadedmetadata'))
    })

    const aviso = await screen.findByText('Não foi possível tocar este vídeo.')
    await waitFor(() => expect(aviso.parentElement).toHaveFocus())
  })

  it('com um anexo só, as setas não trazem o Download de volta', async () => {
    const user = setupUser()
    renderComAnexos([anexoDeVideo])
    const player = await abrirVideoNaGaleria(user)
    Object.defineProperty(player, 'videoWidth', { value: 0 })
    act(() => {
      player.dispatchEvent(new Event('loadedmetadata'))
    })
    await screen.findByRole('link', { name: 'Baixar vídeo' })

    await user.keyboard('{ArrowRight}')

    expect(
      screen.queryByRole('link', { name: 'Download' }),
    ).not.toBeInTheDocument()
  })

  it('continua pronto para tocar sozinho até o vídeo começar, mesmo com a rede lenta', async () => {
    const user = setupUser()
    renderComAnexos([anexoDeVideo])
    const player = await abrirVideoNaGaleria(user)

    // O primeiro quadro chega antes de o navegador ter o bastante para tocar.
    act(() => {
      player.dispatchEvent(new Event('loadeddata'))
    })
    expect(player).toHaveAttribute('autoplay')

    act(() => {
      player.dispatchEvent(new Event('play'))
    })
    expect(player).not.toHaveAttribute('autoplay')
  })

  it('não toca o vídeo sozinho para quem pede menos movimento', async () => {
    vi.mocked(useReducedMotion).mockReturnValue(true)
    onTestFinished(() => {
      vi.mocked(useReducedMotion).mockReturnValue(false)
    })
    const user = setupUser()
    renderComAnexos([anexoDeVideo])

    const player = await abrirVideoNaGaleria(user)

    expect(player).not.toHaveAttribute('autoplay')
  })

  it('pausa o áudio da conversa quando o vídeo começa a tocar', async () => {
    const user = setupUser()
    renderComAnexos([anexoDeAudio, anexoDeVideo])
    const audio = await screen.findByLabelText('Mensagem de áudio')
    const pause = vi.spyOn(audio as HTMLAudioElement, 'pause')
    act(() => {
      audio.dispatchEvent(new Event('play'))
    })

    const player = await abrirVideoNaGaleria(user)
    act(() => {
      player.dispatchEvent(new Event('play'))
    })

    expect(pause).toHaveBeenCalled()
  })

  it('oferece baixar quando o navegador toca só o som do vídeo', async () => {
    const user = setupUser()
    renderComAnexos([anexoDeVideo])
    const player = await abrirVideoNaGaleria(user)

    // Como o `.mov` em HEVC que o Chrome abre só com o som.
    Object.defineProperty(player, 'videoWidth', { value: 0 })
    act(() => {
      player.dispatchEvent(new Event('loadedmetadata'))
    })

    expect(
      await screen.findByText('Não foi possível tocar este vídeo.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Baixar vídeo' })).toHaveAttribute(
      'href',
      URL_ASSINADA,
    )
  })

  it('sem conseguir o link do vídeo, o aviso fica parado e não insiste', async () => {
    const user = setupUser()
    const { adapter } = renderComAnexos([anexoDeVideo], { naTela: false })
    vi.mocked(adapter.api.get).mockRejectedValue(new Error('rede'))

    await user.click(
      await screen.findByRole('button', { name: 'Assistir vídeo' }),
    )
    await screen.findByText('Não foi possível tocar este vídeo.')
    const chamadas = vi.mocked(adapter.api.get).mock.calls.length
    await act(() => new Promise((resolve) => setTimeout(resolve, 100)))

    expect(
      screen.getByText('Não foi possível tocar este vídeo.'),
    ).toBeInTheDocument()
    expect(vi.mocked(adapter.api.get).mock.calls.length).toBe(chamadas)
    expect(
      screen.queryByRole('link', { name: 'Baixar vídeo' }),
    ).not.toBeInTheDocument()
  })

  it('o "Baixar vídeo" pede um link novo ao aparecer', async () => {
    const user = setupUser()
    const { adapter } = renderComAnexos([anexoDeVideo])
    const player = await abrirVideoNaGaleria(user)
    vi.mocked(adapter.api.get).mockResolvedValue({
      data: { url: URL_RENOVADA },
    })

    Object.defineProperty(player, 'videoWidth', { value: 0 })
    act(() => {
      player.dispatchEvent(new Event('loadedmetadata'))
    })

    await waitFor(() =>
      expect(
        screen.getByRole('link', { name: 'Baixar vídeo' }),
      ).toHaveAttribute('href', URL_RENOVADA),
    )
  })

  it('o "Baixar vídeo" troca o link antes de ele vencer', async () => {
    const user = setupUser()
    const { adapter } = renderComAnexos([anexoDeVideo])
    const player = await abrirVideoNaGaleria(user)
    vi.useFakeTimers({ shouldAdvanceTime: true })
    onTestFinished(() => {
      vi.useRealTimers()
    })

    Object.defineProperty(player, 'videoWidth', { value: 0 })
    act(() => {
      player.dispatchEvent(new Event('loadedmetadata'))
    })
    const link = await screen.findByRole('link', { name: 'Baixar vídeo' })
    expect(link).toHaveAttribute('href', URL_ASSINADA)
    vi.mocked(adapter.api.get).mockResolvedValue({
      data: { url: URL_RENOVADA },
    })
    await act(() => vi.advanceTimersByTimeAsync(8 * 60_000))

    expect(screen.getByRole('link', { name: 'Baixar vídeo' })).toHaveAttribute(
      'href',
      URL_RENOVADA,
    )
  })

  it('troca o vídeo ao passar para o próximo anexo', async () => {
    const user = setupUser()
    const { adapter } = renderComAnexos(
      [anexoDeVideo, { url: '/anexos/13', mime: 'video/webm', bytes: 4096 }],
      { naTela: false },
    )
    vi.mocked(adapter.api.get).mockImplementation(async (url) => ({
      data: {
        url: url === '/anexos/13' ? URL_RENOVADA : URL_ASSINADA,
      },
    }))
    await abrirVideoNaGaleria(user)

    await user.click(screen.getByRole('button', { name: 'Próximo anexo' }))

    await waitFor(() =>
      expect(screen.getByLabelText('Vídeo do anexo')).toHaveAttribute(
        'src',
        URL_RENOVADA,
      ),
    )
  })

  it('mostra que o vídeo está carregando enquanto a URL não chega', async () => {
    const user = setupUser()
    const { adapter } = renderComAnexos(
      [anexoDeVideo, { url: '/anexos/13', mime: 'video/webm', bytes: 4096 }],
      { naTela: false },
    )
    vi.mocked(adapter.api.get).mockImplementation((url) =>
      url === '/anexos/13'
        ? new Promise(() => {})
        : Promise.resolve({ data: { url: URL_ASSINADA } }),
    )
    await abrirVideoNaGaleria(user)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Próximo anexo' }))

    expect(
      await screen.findByRole('status', { name: 'Carregando vídeo' }),
    ).toBeInTheDocument()
  })

  it('mostra que a imagem está carregando até ela aparecer', async () => {
    const user = setupUser()
    renderComAnexos([{ url: '/anexos/12', mime: 'image/png', bytes: 1024 }])

    await user.click(
      await screen.findByRole('button', { name: 'Visualizar imagem' }),
    )
    const carregando = await screen.findByRole('status', {
      name: 'Carregando imagem',
    })
    // Só a imagem da galeria marca se carregou; a da miniatura, não.
    const imagem = await waitFor(() => {
      const img = document.querySelector<HTMLImageElement>('img[data-loaded]')
      expect(img).toHaveAttribute('src', URL_ASSINADA)
      return img!
    })
    act(() => {
      imagem.dispatchEvent(new Event('load'))
    })

    expect(carregando).not.toBeInTheDocument()
  })

  it('com o foco no vídeo, as setas ficam com o player e não trocam de anexo', async () => {
    const user = setupUser()
    renderComAnexos([
      anexoDeVideo,
      { url: '/anexos/12', mime: 'image/png', bytes: 1024 },
    ])
    const player = await abrirVideoNaGaleria(user)

    player.focus()
    await user.keyboard('{ArrowRight}')

    expect(screen.getByText('1 / 2')).toBeInTheDocument()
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
