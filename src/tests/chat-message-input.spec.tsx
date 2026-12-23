import { TooltipProvider } from '@inmediam/ui'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import { AxiosError, AxiosHeaders } from 'axios'
import { act } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { onTestFinished } from 'vitest'

import { createChatAdapterStub } from '../../test/chat-adapter-stub'
import { createRealtimeStub } from '../../test/realtime-stub'
import { setupUser } from '../../test/user-event'
import { setMobileViewport } from '../../test/viewport'
import type { ChatAdapter } from '../adapter/chat-adapter'
import { ChatProvider } from '../adapter/chat-provider'
import { sendMensagem } from '../api/send-mensagem'
import { ChatMessageInput } from '../components/message/chat-message-input'
import { ChamadosChatProvider } from '../contexts/chamados-chat-context'
import type { Chamado } from '../entities/interface'
import { mockChamado } from './fixtures'

const { useChamadoSelecionadoMock } = vi.hoisted(() => ({
  useChamadoSelecionadoMock: vi.fn(),
}))

vi.mock('../hooks/use-chamado-selecionado', () => ({
  useChamadoSelecionado: useChamadoSelecionadoMock,
}))
vi.mock('../api/send-mensagem', () => ({ sendMensagem: vi.fn() }))

function renderInput({
  chamado = mockChamado,
  adapter = {},
}: { chamado?: Chamado; adapter?: Partial<ChatAdapter> } = {}) {
  useChamadoSelecionadoMock.mockReturnValue({ chamado })

  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })

  const buildTree = (inputKey = 0) => (
    <QueryClientProvider client={queryClient}>
      <ChatProvider adapter={createChatAdapterStub(adapter)}>
        <TooltipProvider delayDuration={0} skipDelayDuration={0}>
          <MemoryRouter initialEntries={[`/chamados?chamado=${chamado.id}`]}>
            <ChamadosChatProvider>
              <ChatMessageInput key={inputKey} />
            </ChamadosChatProvider>
          </MemoryRouter>
        </TooltipProvider>
      </ChatProvider>
    </QueryClientProvider>
  )

  const view = render(buildTree())

  return {
    ...view,
    queryClient,
    rerender: () => view.rerender(buildTree()),
    remount: () => view.rerender(buildTree(1)),
  }
}

describe('ChatMessageInput', () => {
  beforeEach(() => {
    useChamadoSelecionadoMock.mockReset()
    vi.mocked(sendMensagem).mockReset()
    vi.mocked(sendMensagem).mockResolvedValue({
      data: {
        id: 10,
        tipo: 'usuario',
        texto: 'Olá',
        remetente: { id: 1, nome: 'Eu', tipo: 'imobiliaria', is_me: true },
        created_at: '01/05/2026 às 10:00',
        readed_at: null,
      },
    })
  })

  it('renderiza o placeholder da mensagem', () => {
    renderInput()

    expect(
      screen.getByPlaceholderText('Escreva sua mensagem...'),
    ).toBeInTheDocument()
  })

  it('guarda o texto digitado no rascunho do chamado', async () => {
    const user = setupUser()
    renderInput()

    const input = screen.getByPlaceholderText('Escreva sua mensagem...')
    await user.type(input, 'Olá')

    expect(input).toHaveValue('Olá')
  })

  it('foca o campo ao clicar em qualquer ponto da caixa, no fim do rascunho', async () => {
    const user = setupUser()
    const { remount } = renderInput()
    await user.type(
      screen.getByPlaceholderText('Escreva sua mensagem...'),
      'Olá',
    )
    remount()
    const input = screen.getByPlaceholderText<HTMLTextAreaElement>(
      'Escreva sua mensagem...',
    )
    input.setSelectionRange(0, 0)

    await user.click(input.closest('[data-finalizado]')!)

    expect(input).toHaveFocus()
    expect(input.selectionStart).toBe(3)
  })

  it('avisa o outro lado que está digitando', async () => {
    const user = setupUser()
    const { realtime, whisper } = createRealtimeStub()
    renderInput({ adapter: { getRealtime: () => realtime } })

    await user.type(
      screen.getByPlaceholderText('Escreva sua mensagem...'),
      'Olá',
    )

    expect(realtime.private).toHaveBeenCalledWith(`chamado.${mockChamado.id}`)
    expect(whisper).toHaveBeenCalledTimes(1)
  })

  it('envia a mensagem sem anexos ao clicar em enviar', async () => {
    const user = setupUser()
    renderInput()

    const input = screen.getByPlaceholderText('Escreva sua mensagem...')
    await user.type(input, 'Olá')

    const sendButton = screen.getByRole('button', { name: 'Enviar mensagem' })
    await user.click(sendButton)

    expect(sendMensagem).toHaveBeenCalledWith(expect.anything(), {
      chamadoId: mockChamado.id,
      texto: 'Olá',
      anexos: undefined,
    })
  })

  it('não envia quando o rascunho está vazio', async () => {
    const user = setupUser()
    renderInput()

    const sendButton = screen.getByRole('button', { name: 'Enviar mensagem' })
    await user.click(sendButton)

    expect(sendMensagem).not.toHaveBeenCalled()
  })

  it('renderiza as ações de anexo e emoji', () => {
    renderInput()

    expect(
      screen.getByRole('button', { name: 'Adicionar anexo' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Emoji' })).toBeInTheDocument()
  })

  it('insere o emoji no cursor e deixa continuar digitando com o seletor aberto', async () => {
    const user = setupUser()
    renderInput()
    const input = screen.getByPlaceholderText<HTMLTextAreaElement>(
      'Escreva sua mensagem...',
    )
    await user.type(input, 'Olá mundo')
    input.setSelectionRange(4, 4)

    await user.click(screen.getByRole('button', { name: 'Emoji' }))
    await user.click(screen.getByRole('button', { name: 'joinha' }))

    expect(input).toHaveFocus()
    await user.keyboard('!')
    expect(input).toHaveValue('Olá 👍!mundo')

    await user.click(input)
    expect(
      screen.getByRole('searchbox', { name: 'Buscar emoji' }),
    ).toBeInTheDocument()
  })

  it('busca o emoji por palavra-chave', async () => {
    const user = setupUser()
    renderInput()

    await user.click(screen.getByRole('button', { name: 'Emoji' }))
    await user.keyboard('vazamento')
    await user.click(screen.getByRole('button', { name: "gota d'água" }))

    expect(screen.getByPlaceholderText('Escreva sua mensagem...')).toHaveValue(
      '💧',
    )
  })

  it('no celular, escolher o emoji não abre o teclado', async () => {
    setMobileViewport()
    const user = setupUser()
    renderInput()

    await user.click(screen.getByRole('button', { name: 'Emoji' }))
    await user.click(screen.getByRole('button', { name: 'joinha' }))

    const input = screen.getByPlaceholderText('Escreva sua mensagem...')
    expect(input).toHaveValue('👍')
    expect(input).not.toHaveFocus()
    expect(
      screen.getByRole('searchbox', { name: 'Buscar emoji' }),
    ).not.toHaveFocus()

    await user.click(input)
    expect(
      screen.queryByRole('searchbox', { name: 'Buscar emoji' }),
    ).not.toBeInTheDocument()
  })

  it('põe o emoji no fim do rascunho quando o campo ainda não recebeu foco', async () => {
    const user = setupUser()
    const { remount } = renderInput()
    await user.type(
      screen.getByPlaceholderText('Escreva sua mensagem...'),
      'Bom dia',
    )

    // Voltar ao chamado monta o campo de novo com o rascunho, e o navegador
    // deixa o cursor no começo.
    remount()
    const input = screen.getByPlaceholderText('Escreva sua mensagem...')
    ;(input as HTMLTextAreaElement).setSelectionRange(0, 0)

    await user.click(screen.getByRole('button', { name: 'Emoji' }))
    await user.click(screen.getByRole('button', { name: 'mãos juntas' }))

    expect(input).toHaveValue('Bom dia🙏')
  })

  it('fecha o seletor de emojis ao enviar a mensagem com Enter', async () => {
    const user = setupUser()
    renderInput()
    await user.type(
      screen.getByPlaceholderText('Escreva sua mensagem...'),
      'Obrigado',
    )

    await user.click(screen.getByRole('button', { name: 'Emoji' }))
    await user.click(screen.getByRole('button', { name: 'mãos juntas' }))
    await user.keyboard('{Enter}')

    expect(sendMensagem).toHaveBeenCalledWith(expect.anything(), {
      chamadoId: mockChamado.id,
      texto: 'Obrigado🙏',
      anexos: undefined,
    })
    expect(
      screen.queryByRole('searchbox', { name: 'Buscar emoji' }),
    ).not.toBeInTheDocument()
  })

  it('devolve o foco ao campo ao fechar o seletor de emojis', async () => {
    const user = setupUser()
    renderInput()

    await user.click(screen.getByRole('button', { name: 'Emoji' }))
    await user.keyboard('{Escape}')

    // O Radix devolve o foco num setTimeout depois de fechar.
    await waitFor(() =>
      expect(
        screen.getByPlaceholderText('Escreva sua mensagem...'),
      ).toHaveFocus(),
    )
  })

  it('não tira o foco do campo que a pessoa clicou para fechar o seletor', async () => {
    const user = setupUser()
    renderInput()
    // Um campo de outra parte da tela, como a busca de chamados.
    const busca = document.createElement('input')
    document.body.appendChild(busca)
    onTestFinished(() => busca.remove())

    await user.click(screen.getByRole('button', { name: 'Emoji' }))
    await user.click(busca)
    // Espera o setTimeout em que o Radix devolve o foco.
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)))

    expect(busca).toHaveFocus()
  })

  it('recarrega o status do chamado quando a API recusa o envio com 403', async () => {
    const user = setupUser()
    const { queryClient } = renderInput()
    const invalidateQueries = vi.spyOn(queryClient, 'invalidateQueries')
    vi.mocked(sendMensagem).mockRejectedValue(
      new AxiosError('Forbidden', '403', undefined, undefined, {
        status: 403,
        statusText: 'Forbidden',
        headers: {},
        config: { headers: new AxiosHeaders() },
        data: {
          message: 'Este chamado foi finalizado e não aceita novas mensagens.',
        },
      }),
    )

    await user.type(
      screen.getByPlaceholderText('Escreva sua mensagem...'),
      'Olá',
    )
    await user.click(screen.getByRole('button', { name: 'Enviar mensagem' }))

    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: ['chamado', mockChamado.id],
    })
  })

  describe('com o chamado finalizado', () => {
    const chamadoFinalizado: Chamado = { ...mockChamado, status: 'fechado' }

    // O campo desabilitado não recebe ponteiro: o tooltip mora na caixa em volta.
    function getComposer() {
      const composer = screen
        .getByRole('textbox')
        .closest<HTMLElement>('[data-finalizado="true"]')
      if (!composer) throw new Error('Caixa do input não encontrada')
      return composer
    }

    it('desabilita o campo, o envio e os anexos', () => {
      renderInput({ chamado: chamadoFinalizado })

      expect(screen.getByPlaceholderText('Chamado finalizado')).toBeDisabled()
      expect(
        screen.getByRole('button', { name: 'Enviar mensagem' }),
      ).toBeDisabled()
      expect(screen.getByRole('button', { name: 'Emoji' })).toBeDisabled()
      expect(
        screen.getByRole('button', { name: 'Adicionar anexo' }),
      ).toBeDisabled()
    })

    it('desabilita o campo quando o chamado é finalizado com a tela aberta', async () => {
      const user = setupUser()
      const { rerender } = renderInput()

      await user.type(
        screen.getByPlaceholderText('Escreva sua mensagem...'),
        'Olá',
      )

      useChamadoSelecionadoMock.mockReturnValue({ chamado: chamadoFinalizado })
      rerender()

      const input = screen.getByRole('textbox')
      expect(input).toBeDisabled()
      expect(input).toHaveValue('Olá')
      expect(
        screen.getByRole('button', { name: 'Enviar mensagem' }),
      ).toBeDisabled()
      expect(sendMensagem).not.toHaveBeenCalled()
    })

    it('fecha o seletor de emojis quando o chamado é finalizado com ele aberto', async () => {
      const user = setupUser()
      const { realtime, whisper } = createRealtimeStub()
      const { rerender } = renderInput({
        adapter: { getRealtime: () => realtime },
      })
      await user.click(screen.getByRole('button', { name: 'Emoji' }))

      useChamadoSelecionadoMock.mockReturnValue({ chamado: chamadoFinalizado })
      rerender()

      expect(
        screen.queryByRole('button', { name: 'mãos juntas' }),
      ).not.toBeInTheDocument()
      expect(whisper).not.toHaveBeenCalled()

      // Reaberto o chamado, o seletor não volta a abrir sozinho.
      useChamadoSelecionadoMock.mockReturnValue({ chamado: mockChamado })
      rerender()

      expect(
        screen.queryByRole('button', { name: 'mãos juntas' }),
      ).not.toBeInTheDocument()
    })

    it('mostra o tooltip ao focar a caixa pelo teclado', async () => {
      renderInput({ chamado: chamadoFinalizado })

      await act(async () => getComposer().focus())

      expect(getComposer()).toHaveFocus()
      expect(await screen.findByRole('tooltip')).toHaveTextContent(
        'Este chamado foi finalizado e não aceita novas mensagens.',
      )
    })

    it('explica no tooltip que o chamado pode ser reaberto', async () => {
      const user = setupUser()
      renderInput({ chamado: chamadoFinalizado })

      await user.hover(getComposer())

      expect(await screen.findByRole('tooltip')).toHaveTextContent(
        'Este chamado foi finalizado e não aceita novas mensagens. Reabra o chamado para continuar a conversa.',
      )
    })

    it('não sugere reabrir quando o app não permite', async () => {
      const user = setupUser()
      renderInput({
        chamado: chamadoFinalizado,
        adapter: {
          capabilities: {
            createChamado: true,
            selectDestinatario: false,
            finalizeChamado: false,
            reopenChamado: false,
          },
        },
      })

      await user.hover(getComposer())

      const tooltip = await screen.findByRole('tooltip')
      expect(tooltip).toHaveTextContent(
        'Este chamado foi finalizado e não aceita novas mensagens.',
      )
      expect(tooltip).not.toHaveTextContent('Reabra')
    })
  })
})
