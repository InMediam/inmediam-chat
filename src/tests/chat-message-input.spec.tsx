import { TooltipProvider } from '@inmediam/ui'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, renderHook, screen, waitFor } from '@testing-library/react'
import { AxiosError, AxiosHeaders } from 'axios'
import { act } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { toast } from 'sonner'
import { onTestFinished } from 'vitest'

import { createChatAdapterStub } from '../../test/chat-adapter-stub'
import { instalarMicrofoneFalso } from '../../test/media-recorder-stub'
import { createRealtimeStub } from '../../test/realtime-stub'
import { setupUser } from '../../test/user-event'
import { setMobileViewport } from '../../test/viewport'
import type { ChatAdapter } from '../adapter/chat-adapter'
import { ChatProvider } from '../adapter/chat-provider'
import { gerarPresignedUrls } from '../api/gerar-presigned-url'
import { getMensagens } from '../api/get-mensagens'
import { sendMensagem } from '../api/send-mensagem'
import {
  EnvioParadoError,
  SemConexaoError,
  uploadArquivoParaSpaces,
} from '../api/upload-para-spaces'
import { ChatMessageInput } from '../components/message/chat-message-input'
import { ChatMessagePendente } from '../components/message/chat-message-pendente'
import { ChamadosChatProvider } from '../contexts/chamados-chat-context'
import type { Chamado, MensagemItem } from '../entities/interface'
import { chamadoMensagensQueryKey } from '../hooks/use-chamado-mensagens'
import { useChamadosChat } from '../hooks/use-chamados-chat'
import { useUmaMidiaPorVez } from '../hooks/use-uma-midia-por-vez'
import { mockChamado } from './fixtures'

const { useChamadoSelecionadoMock } = vi.hoisted(() => ({
  useChamadoSelecionadoMock: vi.fn(),
}))

vi.mock('../hooks/use-chamado-selecionado', () => ({
  useChamadoSelecionado: useChamadoSelecionadoMock,
}))
vi.mock('../api/send-mensagem', () => ({ sendMensagem: vi.fn() }))
vi.mock('../api/get-mensagens', () => ({ getMensagens: vi.fn() }))
vi.mock('../api/gerar-presigned-url', () => ({ gerarPresignedUrls: vi.fn() }))
vi.mock('../api/upload-para-spaces', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/upload-para-spaces')>()),
  uploadArquivoParaSpaces: vi.fn(),
}))

function renderInput({
  chamado = mockChamado,
  adapter = {},
}: { chamado?: Chamado; adapter?: Partial<ChatAdapter> } = {}) {
  useChamadoSelecionadoMock.mockReturnValue({ chamado })

  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })

  // Fica dentro do provider só para o teste usar a lista como a tela usa:
  // abrir um chamado e, no celular, voltar para a lista.
  let lista: Pick<
    ReturnType<typeof useChamadosChat>,
    'selectChamado' | 'backToList'
  > = { selectChamado: () => {}, backToList: () => {} }
  function ControleDaLista() {
    lista = useChamadosChat()
    return null
  }

  const buildTree = (inputKey = 0) => (
    <QueryClientProvider client={queryClient}>
      <ChatProvider adapter={createChatAdapterStub(adapter)}>
        <TooltipProvider delayDuration={0} skipDelayDuration={0}>
          <MemoryRouter initialEntries={[`/chamados?chamado=${chamado.id}`]}>
            <ChamadosChatProvider>
              <ControleDaLista />
              <ChatMessagePendente key={`bolha-${inputKey}`} />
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
    // Como a tela: o chamado selecionado muda e, em seguida, o painel é
    // recriado com o `key` do chamado novo.
    trocarDeChamado: (id: number) => {
      act(() => lista.selectChamado(id))
      view.rerender(buildTree(id))
    },
    voltarParaALista: () => act(() => lista.backToList()),
  }
}

describe('ChatMessageInput', () => {
  beforeEach(() => {
    useChamadoSelecionadoMock.mockReset()
    vi.mocked(getMensagens).mockReset()
    vi.mocked(getMensagens).mockResolvedValue({
      data: [],
      meta: { next_cursor: null, has_more: false },
    })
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
    await waitFor(() => expect(input).toHaveValue(''))
  })

  it('sem resposta, limpa o texto se a mensagem já foi gravada', async () => {
    vi.mocked(sendMensagem).mockRejectedValueOnce(erroDeRede())
    vi.mocked(getMensagens).mockResolvedValue({
      data: [{ ...mensagemGravada, texto: 'Olá', anexos: [] }],
      meta: { next_cursor: null, has_more: false },
    })
    const user = setupUser()
    const { queryClient } = renderInput()
    porNaConversa(queryClient, [])

    const input = screen.getByRole('textbox')
    await user.type(input, 'Olá{Enter}')

    await waitFor(() => expect(input).toHaveValue(''))
    expect(sendMensagem).toHaveBeenCalledTimes(1)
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

  it('envia a mensagem com anexos numa bolha e deixa o campo livre', async () => {
    vi.mocked(gerarPresignedUrls).mockResolvedValue([
      { upload_url: 'https://storage.test/put', path: 'chamados/1/video.mp4' },
    ])
    let terminarUpload = () => {}
    vi.mocked(uploadArquivoParaSpaces).mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          terminarUpload = resolve
        }),
    )
    const user = setupUser()
    const { container } = renderInput()
    const campo = screen.getByPlaceholderText('Escreva sua mensagem...')
    const enviarMensagem = () =>
      user.click(screen.getByRole('button', { name: 'Enviar mensagem' }))

    await user.type(campo, 'Segue o vídeo')
    await user.upload(
      container.querySelector<HTMLInputElement>('input[type="file"]')!,
      new File(['x'], 'video.mp4', { type: 'video/mp4' }),
    )
    await enviarMensagem()
    await screen.findByRole('progressbar', { name: 'Enviando anexos' })
    expect(screen.getByText('Segue o vídeo')).toBeInTheDocument()
    expect(campo).toHaveValue('')
    expect(screen.queryByText('1/4 anexos')).not.toBeInTheDocument()

    await user.type(campo, 'Já está subindo')
    await enviarMensagem()
    await waitFor(() =>
      expect(sendMensagem).toHaveBeenCalledWith(expect.anything(), {
        chamadoId: 1,
        texto: 'Já está subindo',
        anexos: undefined,
      }),
    )

    await act(async () => terminarUpload())
    await waitFor(() =>
      expect(sendMensagem).toHaveBeenLastCalledWith(
        expect.anything(),
        expect.objectContaining({ texto: 'Segue o vídeo' }),
      ),
    )
    await waitFor(() =>
      expect(
        screen.queryByRole('progressbar', { name: 'Enviando anexos' }),
      ).not.toBeInTheDocument(),
    )
  })

  it('cancelar deixa a mensagem como não enviada, sem avisar erro, até descartar', async () => {
    vi.mocked(gerarPresignedUrls).mockResolvedValue([
      { upload_url: 'https://storage.test/put', path: 'chamados/1/print.png' },
    ])
    vi.mocked(uploadArquivoParaSpaces).mockImplementation(
      (_url, _arquivo, { signal } = {}) =>
        new Promise((_resolve, reject) => {
          signal?.addEventListener('abort', () =>
            reject(new Error('cancelado')),
          )
        }),
    )
    const erro = vi.spyOn(toast, 'error')
    onTestFinished(() => erro.mockRestore())
    const user = setupUser()
    const { container } = renderInput()

    await user.type(
      screen.getByPlaceholderText('Escreva sua mensagem...'),
      'Segue o print',
    )
    await user.upload(
      container.querySelector<HTMLInputElement>('input[type="file"]')!,
      new File(['x'], 'print.png', { type: 'image/png' }),
    )
    await user.click(screen.getByRole('button', { name: 'Enviar mensagem' }))
    await user.click(
      await screen.findByRole('button', { name: 'Cancelar envio' }),
    )

    expect(await screen.findByText('Não enviada')).toBeInTheDocument()
    expect(erro).not.toHaveBeenCalled()
    expect(sendMensagem).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Descartar' }))
    expect(screen.queryByText('Segue o print')).not.toBeInTheDocument()
  })

  it('cancelar no × leva o foco ao "Tentar de novo"', async () => {
    vi.mocked(uploadArquivoParaSpaces).mockReturnValue(new Promise(() => {}))
    const user = setupUser()
    const { container } = renderInput()

    await enviarPrintComTexto(user, container)
    await user.click(
      await screen.findByRole('button', { name: 'Cancelar envio' }),
    )

    expect(
      await screen.findByRole('button', { name: 'Tentar de novo' }),
    ).toHaveFocus()
  })

  it('descartar a bolha leva o foco ao botão de enviar', async () => {
    vi.mocked(uploadArquivoParaSpaces).mockRejectedValue(new EnvioParadoError())
    const user = setupUser()
    const { container } = renderInput()

    await enviarPrintComTexto(user, container)
    await user.click(await screen.findByRole('button', { name: 'Descartar' }))

    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Enviar mensagem' }),
      ).toHaveFocus(),
    )
  })

  it('a gravação que falha depois de sair da tela de chamados não avisa', async () => {
    vi.mocked(uploadArquivoParaSpaces).mockResolvedValue()
    let recusarGravacao: (erro: unknown) => void = () => {}
    vi.mocked(sendMensagem).mockReturnValue(
      new Promise((_resolve, reject) => {
        recusarGravacao = reject
      }),
    )
    const erro = vi.spyOn(toast, 'error')
    onTestFinished(() => erro.mockRestore())
    const user = setupUser()
    const { container, unmount } = renderInput()

    await enviarPrintComTexto(user, container)
    await screen.findByText('Enviando...')
    unmount()
    await act(async () => recusarGravacao(new Error('falhou')))

    expect(erro).not.toHaveBeenCalled()
  })

  it('tentar de novo envia a mesma mensagem que falhou', async () => {
    vi.mocked(gerarPresignedUrls).mockResolvedValue([
      { upload_url: 'https://storage.test/put', path: 'chamados/1/print.png' },
    ])
    vi.mocked(uploadArquivoParaSpaces)
      .mockRejectedValueOnce(new EnvioParadoError())
      .mockResolvedValueOnce()
    const user = setupUser()
    const { container } = renderInput()

    await user.type(
      screen.getByPlaceholderText('Escreva sua mensagem...'),
      'Segue o print',
    )
    await user.upload(
      container.querySelector<HTMLInputElement>('input[type="file"]')!,
      new File(['x'], 'print.png', { type: 'image/png' }),
    )
    await user.click(screen.getByRole('button', { name: 'Enviar mensagem' }))
    const tentarDeNovo = await screen.findByRole('button', {
      name: 'Tentar de novo',
    })
    // Falhou sozinha: o foco fica onde a pessoa estava.
    expect(tentarDeNovo).not.toHaveFocus()
    await user.click(tentarDeNovo)

    await waitFor(() =>
      expect(sendMensagem).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ texto: 'Segue o print' }),
      ),
    )
  })

  it('trocar de chamado durante o envio não perde a bolha que sobe', async () => {
    vi.mocked(gerarPresignedUrls).mockResolvedValue([
      { upload_url: 'https://storage.test/put', path: 'chamados/1/print.png' },
    ])
    vi.mocked(uploadArquivoParaSpaces).mockReturnValue(new Promise(() => {}))
    const user = setupUser()
    const { container, trocarDeChamado } = renderInput()

    await user.upload(
      container.querySelector<HTMLInputElement>('input[type="file"]')!,
      new File(['x'], 'print.png', { type: 'image/png' }),
    )
    await user.click(screen.getByRole('button', { name: 'Enviar mensagem' }))
    await screen.findByRole('progressbar', { name: 'Enviando anexos' })

    trocarDeChamado(2)
    expect(
      screen.queryByRole('progressbar', { name: 'Enviando anexos' }),
    ).not.toBeInTheDocument()
    trocarDeChamado(1)

    expect(
      screen.getByRole('progressbar', { name: 'Enviando anexos' }),
    ).toBeInTheDocument()
  })

  // A mensagem que o servidor gravou para o envio de "Segue o print" com um
  // anexo, como chega pelo tempo real ou na página mais recente.
  const mensagemGravada: MensagemItem = {
    id: 11,
    tipo: 'usuario',
    texto: 'Segue o print',
    remetente: { id: 1, nome: 'Eu', tipo: 'imobiliaria', is_me: true },
    created_at: '01/05/2026 às 10:00',
    readed_at: null,
    anexos: [{ url: '/anexos/11', mime: 'image/png', bytes: 1 }],
  }

  const erroDeRede = () => new AxiosError('Network Error', 'ERR_NETWORK')

  function porNaConversa(queryClient: QueryClient, mensagens: MensagemItem[]) {
    act(() =>
      queryClient.setQueryData(chamadoMensagensQueryKey(mockChamado.id), {
        pages: [
          { data: mensagens, meta: { next_cursor: null, has_more: false } },
        ],
        pageParams: [null],
      }),
    )
  }

  it('cancelar enquanto os links são pedidos mostra "Não enviada" na hora', async () => {
    const user = setupUser()
    const { container } = renderInput()

    vi.mocked(gerarPresignedUrls).mockReturnValue(new Promise(() => {}))
    await user.upload(
      container.querySelector<HTMLInputElement>('input[type="file"]')!,
      new File(['x'], 'print.png', { type: 'image/png' }),
    )
    await user.click(screen.getByRole('button', { name: 'Enviar mensagem' }))
    await user.click(
      await screen.findByRole('button', { name: 'Cancelar envio' }),
    )

    expect(await screen.findByText('Não enviada')).toBeInTheDocument()
  })

  async function enviarPrintComTexto(
    user: ReturnType<typeof setupUser>,
    container: HTMLElement,
  ) {
    vi.mocked(gerarPresignedUrls).mockResolvedValue([
      { upload_url: 'https://storage.test/put', path: 'chamados/1/print.png' },
    ])
    await user.type(
      screen.getByPlaceholderText('Escreva sua mensagem...'),
      'Segue o print',
    )
    await user.upload(
      container.querySelector<HTMLInputElement>('input[type="file"]')!,
      new File(['x'], 'print.png', { type: 'image/png' }),
    )
    await user.click(screen.getByRole('button', { name: 'Enviar mensagem' }))
  }

  it('a bolha some quando a mensagem dela chega antes da resposta do envio', async () => {
    vi.mocked(uploadArquivoParaSpaces).mockResolvedValue()
    vi.mocked(sendMensagem).mockReturnValue(new Promise(() => {}))
    const user = setupUser()
    const { container, queryClient } = renderInput()
    porNaConversa(queryClient, [])

    await enviarPrintComTexto(user, container)
    await screen.findByText('Enviando...')
    act(() =>
      queryClient.setQueryData(chamadoMensagensQueryKey(mockChamado.id), {
        pages: [
          {
            data: [mensagemGravada],
            meta: { next_cursor: null, has_more: false },
          },
        ],
        pageParams: [null],
      }),
    )

    await waitFor(() =>
      expect(screen.queryByText('Enviando...')).not.toBeInTheDocument(),
    )
  })

  it('a bolha cuida das prévias: recriar o campo não as solta, concluir solta', async () => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:previa')
    const revogar = vi
      .spyOn(URL, 'revokeObjectURL')
      .mockImplementation(() => {})
    onTestFinished(() => {
      vi.restoreAllMocks()
    })
    let terminarUpload = () => {}
    vi.mocked(uploadArquivoParaSpaces).mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          terminarUpload = resolve
        }),
    )
    const user = setupUser()
    const { container, remount } = renderInput()

    await enviarPrintComTexto(user, container)
    await screen.findByRole('progressbar', { name: 'Enviando anexos' })
    remount()
    expect(revogar).not.toHaveBeenCalled()

    await act(async () => terminarUpload())
    await waitFor(() => expect(revogar).toHaveBeenCalledWith('blob:previa'))
  })

  it('sair da tela de chamados encerra a bolha: cancela o upload e solta as prévias', async () => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:previa')
    const revogar = vi
      .spyOn(URL, 'revokeObjectURL')
      .mockImplementation(() => {})
    onTestFinished(() => {
      vi.restoreAllMocks()
    })
    let sinal: AbortSignal | undefined
    vi.mocked(uploadArquivoParaSpaces).mockImplementation(
      (_url, _arquivo, { signal } = {}) => {
        sinal = signal
        return new Promise(() => {})
      },
    )
    const user = setupUser()
    const { container, unmount } = renderInput()

    await enviarPrintComTexto(user, container)
    await screen.findByRole('progressbar', { name: 'Enviando anexos' })
    unmount()

    expect(sinal?.aborted).toBe(true)
    expect(revogar).toHaveBeenCalledWith('blob:previa')
  })

  it('não avisa erro da gravação quando a mensagem já chegou pelo tempo real', async () => {
    vi.mocked(uploadArquivoParaSpaces).mockResolvedValue()
    let recusarGravacao: (erro: unknown) => void = () => {}
    vi.mocked(sendMensagem).mockReturnValue(
      new Promise((_resolve, reject) => {
        recusarGravacao = reject
      }),
    )
    const erro = vi.spyOn(toast, 'error')
    onTestFinished(() => erro.mockRestore())
    const user = setupUser()
    const { container, queryClient } = renderInput()
    porNaConversa(queryClient, [])

    await enviarPrintComTexto(user, container)
    await screen.findByText('Enviando...')
    porNaConversa(queryClient, [mensagemGravada])
    await waitFor(() =>
      expect(screen.queryByText('Enviando...')).not.toBeInTheDocument(),
    )
    await act(async () => recusarGravacao(new Error('falhou')))

    expect(erro).not.toHaveBeenCalled()
  })

  it('não deixa anexar outra mensagem enquanto há uma bolha na conversa', async () => {
    vi.mocked(uploadArquivoParaSpaces).mockReturnValue(new Promise(() => {}))
    const user = setupUser()
    const { container } = renderInput()

    await enviarPrintComTexto(user, container)
    await screen.findByRole('progressbar', { name: 'Enviando anexos' })

    expect(
      screen.queryByRole('button', { name: 'Adicionar anexo' }),
    ).not.toBeInTheDocument()
  })

  it('a bolha não some com outra mensagem minha de anexo diferente', async () => {
    vi.mocked(uploadArquivoParaSpaces).mockResolvedValue()
    vi.mocked(sendMensagem).mockReturnValue(new Promise(() => {}))
    const user = setupUser()
    const { container, queryClient } = renderInput()

    await enviarPrintComTexto(user, container)
    await screen.findByText('Enviando...')
    porNaConversa(queryClient, [
      {
        ...mensagemGravada,
        anexos: [{ url: '/anexos/11', mime: 'audio/webm', bytes: 5 }],
      },
    ])
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)))

    expect(screen.getByText('Enviando...')).toBeInTheDocument()
  })

  it('a bolha não some com uma mensagem igual que já estava na conversa', async () => {
    vi.mocked(uploadArquivoParaSpaces).mockResolvedValue()
    vi.mocked(sendMensagem).mockReturnValue(new Promise(() => {}))
    const user = setupUser()
    const { container, queryClient } = renderInput()
    porNaConversa(queryClient, [mensagemGravada])

    await enviarPrintComTexto(user, container)
    await screen.findByText('Enviando...')
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)))

    expect(screen.getByText('Enviando...')).toBeInTheDocument()
  })

  it('sem resposta e sem conseguir conferir, tentar de novo confere antes de gravar', async () => {
    vi.mocked(uploadArquivoParaSpaces).mockResolvedValue()
    vi.mocked(sendMensagem).mockRejectedValueOnce(erroDeRede())
    vi.mocked(getMensagens)
      .mockRejectedValueOnce(erroDeRede())
      .mockResolvedValueOnce({
        data: [mensagemGravada],
        meta: { next_cursor: null, has_more: false },
      })
    const user = setupUser()
    const { container, queryClient } = renderInput()
    porNaConversa(queryClient, [])

    await enviarPrintComTexto(user, container)
    await user.click(
      await screen.findByRole('button', { name: 'Tentar de novo' }),
    )

    await waitFor(() =>
      expect(screen.queryByText('Segue o print')).not.toBeInTheDocument(),
    )
    expect(sendMensagem).toHaveBeenCalledTimes(1)
  })

  it('tentar de novo depois de a gravação falhar não sobe os arquivos outra vez', async () => {
    vi.mocked(uploadArquivoParaSpaces).mockResolvedValue()
    vi.mocked(sendMensagem).mockRejectedValueOnce(
      new AxiosError('Unprocessable', '422', undefined, undefined, {
        status: 422,
        statusText: 'Unprocessable',
        headers: {},
        config: { headers: new AxiosHeaders() },
        data: {},
      }),
    )
    const user = setupUser()
    const { container } = renderInput()

    await enviarPrintComTexto(user, container)
    await user.click(
      await screen.findByRole('button', { name: 'Tentar de novo' }),
    )

    await waitFor(() => expect(sendMensagem).toHaveBeenCalledTimes(2))
    expect(uploadArquivoParaSpaces).toHaveBeenCalledTimes(1)
  })

  it('sem resposta da gravação, a bolha some se a mensagem já foi gravada', async () => {
    vi.mocked(uploadArquivoParaSpaces).mockResolvedValue()
    vi.mocked(sendMensagem).mockRejectedValueOnce(erroDeRede())
    vi.mocked(getMensagens).mockResolvedValue({
      data: [mensagemGravada],
      meta: { next_cursor: null, has_more: false },
    })
    const user = setupUser()
    const { container, queryClient } = renderInput()
    porNaConversa(queryClient, [])

    await enviarPrintComTexto(user, container)

    await waitFor(() => expect(getMensagens).toHaveBeenCalled())
    await waitFor(() =>
      expect(screen.queryByText('Segue o print')).not.toBeInTheDocument(),
    )
    expect(screen.queryByText('Não enviada')).not.toBeInTheDocument()
  })

  it('sem a conversa carregada, a bolha some se a mensagem já foi gravada', async () => {
    vi.mocked(uploadArquivoParaSpaces).mockResolvedValue()
    vi.mocked(sendMensagem).mockRejectedValueOnce(erroDeRede())
    vi.mocked(getMensagens)
      .mockResolvedValueOnce({
        data: [],
        meta: { next_cursor: null, has_more: false },
      })
      .mockResolvedValueOnce({
        data: [mensagemGravada],
        meta: { next_cursor: null, has_more: false },
      })
    const user = setupUser()
    const { container } = renderInput()

    await enviarPrintComTexto(user, container)

    await waitFor(() =>
      expect(screen.queryByText('Segue o print')).not.toBeInTheDocument(),
    )
    expect(screen.queryByText('Não enviada')).not.toBeInTheDocument()
    expect(sendMensagem).toHaveBeenCalledTimes(1)
  })

  it('sem conseguir ler a conversa, não grava a mensagem', async () => {
    vi.mocked(uploadArquivoParaSpaces).mockResolvedValue()
    vi.mocked(getMensagens).mockRejectedValue(erroDeRede())
    const user = setupUser()
    const { container } = renderInput()

    await enviarPrintComTexto(user, container)

    expect(await screen.findByText('Não enviada')).toBeInTheDocument()
    expect(sendMensagem).not.toHaveBeenCalled()
  })

  it('não grava a mensagem quando o cancelar chega com o último byte já enviado', async () => {
    vi.mocked(gerarPresignedUrls).mockResolvedValue([
      { upload_url: 'https://storage.test/put', path: 'chamados/1/print.png' },
    ])
    // O upload termina mesmo com o cancelar: o último byte já tinha saído.
    let terminarUpload = () => {}
    vi.mocked(uploadArquivoParaSpaces).mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          terminarUpload = resolve
        }),
    )
    const user = setupUser()
    const { container } = renderInput()

    await user.upload(
      container.querySelector<HTMLInputElement>('input[type="file"]')!,
      new File(['x'], 'print.png', { type: 'image/png' }),
    )
    await user.click(screen.getByRole('button', { name: 'Enviar mensagem' }))
    await user.click(
      await screen.findByRole('button', { name: 'Cancelar envio' }),
    )
    await act(async () => terminarUpload())

    expect(await screen.findByText('Não enviada')).toBeInTheDocument()
    expect(sendMensagem).not.toHaveBeenCalled()
  })

  it('avisa que o envio parou por causa da conexão', async () => {
    vi.mocked(gerarPresignedUrls).mockResolvedValue([
      { upload_url: 'https://storage.test/put', path: 'chamados/1/print.png' },
    ])
    vi.mocked(uploadArquivoParaSpaces).mockRejectedValue(new EnvioParadoError())
    const erro = vi.spyOn(toast, 'error')
    onTestFinished(() => erro.mockRestore())
    const user = setupUser()
    const { container } = renderInput()

    await user.upload(
      container.querySelector<HTMLInputElement>('input[type="file"]')!,
      new File(['x'], 'print.png', { type: 'image/png' }),
    )
    await user.click(screen.getByRole('button', { name: 'Enviar mensagem' }))

    await waitFor(() =>
      expect(erro).toHaveBeenCalledWith(
        'O envio parou. Confira a conexão e tente de novo.',
      ),
    )
  })

  it('avisa quando a conexão cai durante o envio', async () => {
    vi.mocked(gerarPresignedUrls).mockResolvedValue([
      { upload_url: 'https://storage.test/put', path: 'chamados/1/print.png' },
    ])
    vi.mocked(uploadArquivoParaSpaces).mockRejectedValue(new SemConexaoError())
    const erro = vi.spyOn(toast, 'error')
    onTestFinished(() => erro.mockRestore())
    const user = setupUser()
    const { container } = renderInput()

    await user.upload(
      container.querySelector<HTMLInputElement>('input[type="file"]')!,
      new File(['x'], 'print.png', { type: 'image/png' }),
    )
    await user.click(screen.getByRole('button', { name: 'Enviar mensagem' }))

    await waitFor(() =>
      expect(erro).toHaveBeenCalledWith(
        'Sem conexão. Confira a internet e tente de novo.',
      ),
    )
  })

  it('avisa a falta de conexão quando já está sem internet ao enviar', async () => {
    vi.mocked(gerarPresignedUrls).mockRejectedValue(new Error('Network Error'))
    const offline = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    const erro = vi.spyOn(toast, 'error')
    onTestFinished(() => {
      erro.mockRestore()
      offline.mockRestore()
    })
    const user = setupUser()
    const { container } = renderInput()

    await user.upload(
      container.querySelector<HTMLInputElement>('input[type="file"]')!,
      new File(['x'], 'print.png', { type: 'image/png' }),
    )
    await user.click(screen.getByRole('button', { name: 'Enviar mensagem' }))

    await waitFor(() =>
      expect(erro).toHaveBeenCalledWith(
        'Sem conexão. Confira a internet e tente de novo.',
      ),
    )
  })

  it('oferece vídeo no seletor de anexos da mensagem', () => {
    const { container } = renderInput()

    expect(
      container.querySelector('input[type="file"]')?.getAttribute('accept'),
    ).toContain('.mp4')
  })

  it('interrompe os outros anexos quando um falha ao subir', async () => {
    vi.mocked(gerarPresignedUrls).mockResolvedValue([
      { upload_url: 'https://storage.test/put/1', path: 'chamados/1/a.png' },
      { upload_url: 'https://storage.test/put/2', path: 'chamados/1/b.png' },
    ])
    const sinais: AbortSignal[] = []
    vi.mocked(uploadArquivoParaSpaces).mockImplementation(
      (url, _arquivo, { signal } = {}) => {
        if (signal) sinais.push(signal)
        return url.endsWith('/1')
          ? Promise.reject(new Error('falhou'))
          : new Promise(() => {})
      },
    )
    const user = setupUser()
    const { container } = renderInput()

    await user.upload(
      container.querySelector<HTMLInputElement>('input[type="file"]')!,
      [
        new File(['a'], 'a.png', { type: 'image/png' }),
        new File(['b'], 'b.png', { type: 'image/png' }),
      ],
    )
    await user.click(screen.getByRole('button', { name: 'Enviar mensagem' }))

    await waitFor(() => expect(sinais[1]?.aborted).toBe(true))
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

  describe('com áudio', () => {
    const PATH = 'chamados/7/audio.webm'

    function setupAudio(
      opcoes: Parameters<typeof instalarMicrofoneFalso>[0] = {},
    ) {
      const microfone = instalarMicrofoneFalso(opcoes)
      onTestFinished(microfone.desinstalar)
      // Só o relógio é falso: o tempo da gravação vem de `Date.now()`.
      vi.useFakeTimers({ toFake: ['Date'] })
      onTestFinished(() => {
        vi.useRealTimers()
      })

      vi.mocked(gerarPresignedUrls).mockResolvedValue([
        { upload_url: 'https://storage.test/put', path: PATH },
      ])
      vi.mocked(uploadArquivoParaSpaces).mockResolvedValue(undefined)

      return microfone
    }

    async function gravar(
      user: ReturnType<typeof setupUser>,
      microfone: ReturnType<typeof setupAudio>,
      { segundos = 3 } = {},
    ) {
      await user.click(screen.getByRole('button', { name: 'Gravar áudio' }))
      await act(async () => microfone.responderPermissao())
      vi.setSystemTime(Date.now() + segundos * 1000)
    }

    it('pausa o áudio da conversa que está tocando ao começar a gravar', async () => {
      const microfone = setupAudio()
      const user = setupUser()
      const player = document.createElement('audio')
      const pause = vi.spyOn(player, 'pause').mockImplementation(() => {})
      renderHook(() => useUmaMidiaPorVez(player))
      player.dispatchEvent(new Event('play'))
      renderInput()

      await gravar(user, microfone)

      expect(pause).toHaveBeenCalled()
    })

    it('troca o enviar pelo microfone só com o rascunho e os anexos vazios', async () => {
      setupAudio()
      const user = setupUser()
      renderInput()

      expect(
        screen.getByRole('button', { name: 'Gravar áudio' }),
      ).toBeInTheDocument()
      expect(
        screen.queryByRole('button', { name: 'Enviar mensagem' }),
      ).not.toBeInTheDocument()

      await user.type(screen.getByRole('textbox'), 'Olá')

      expect(
        screen.queryByRole('button', { name: 'Gravar áudio' }),
      ).not.toBeInTheDocument()
      expect(
        screen.getByRole('button', { name: 'Enviar mensagem' }),
      ).toBeInTheDocument()
    })

    it('não avisa que está gravando antes da permissão nem com a gravação interrompida', async () => {
      const microfone = setupAudio()
      // O aviso de gravação se repete por `setInterval`.
      vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
      const { realtime, whisper } = createRealtimeStub()
      const user = setupUser()
      renderInput({ adapter: { getRealtime: () => realtime } })

      await user.click(screen.getByRole('button', { name: 'Gravar áudio' }))
      expect(whisper).not.toHaveBeenCalledWith('gravando', expect.anything())

      await act(async () => microfone.responderPermissao())
      expect(whisper).toHaveBeenCalledWith('gravando', expect.anything())
      vi.setSystemTime(Date.now() + 3000)
      await act(async () => microfone.track.encerrarPeloSistema())
      expect(screen.getByRole('status')).toHaveTextContent(
        'Gravação interrompida',
      )
      const avisosAteInterromper = whisper.mock.calls.length
      act(() => vi.advanceTimersByTime(3100))

      expect(whisper).toHaveBeenCalledTimes(avisosAteInterromper)
    })

    it('avisa o outro lado enquanto grava, e para de avisar ao cancelar', async () => {
      const microfone = setupAudio()
      // O aviso de gravação se repete por `setInterval`.
      vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
      const { realtime, whisper } = createRealtimeStub()
      const user = setupUser()
      renderInput({ adapter: { getRealtime: () => realtime } })

      await gravar(user, microfone)

      expect(whisper).toHaveBeenCalledWith('gravando', expect.anything())

      await user.click(
        screen.getByRole('button', { name: 'Cancelar gravação' }),
      )
      const avisosAteCancelar = whisper.mock.calls.length
      act(() => vi.advanceTimersByTime(3100))

      expect(whisper).toHaveBeenCalledTimes(avisosAteCancelar)
    })

    it('não mostra o microfone onde o navegador não grava áudio', () => {
      renderInput()

      expect(
        screen.queryByRole('button', { name: 'Gravar áudio' }),
      ).not.toBeInTheDocument()
    })

    it('mostra que aguarda a permissão antes de gravar', async () => {
      const microfone = setupAudio()
      const user = setupUser()
      renderInput()

      await user.click(screen.getByRole('button', { name: 'Gravar áudio' }))

      expect(screen.getByText('Aguardando o microfone...')).toBeInTheDocument()
      expect(
        screen.getByRole('button', { name: 'Enviar áudio' }),
      ).toBeDisabled()

      await act(async () => microfone.responderPermissao())

      expect(screen.getByText('0:00')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Enviar áudio' })).toBeEnabled()
    })

    it('envia o áudio sozinho, com o tipo sem codec', async () => {
      const microfone = setupAudio()
      const user = setupUser()
      renderInput()
      await gravar(user, microfone)

      await user.click(screen.getByRole('button', { name: 'Enviar áudio' }))

      await waitFor(() => expect(sendMensagem).toHaveBeenCalledTimes(1))
      expect(gerarPresignedUrls).toHaveBeenCalledWith(
        expect.anything(),
        mockChamado.id,
        1,
      )
      const arquivo = vi.mocked(uploadArquivoParaSpaces).mock.calls[0][1]
      expect(arquivo.type).toBe('audio/webm')
      expect(sendMensagem).toHaveBeenCalledWith(expect.anything(), {
        chamadoId: mockChamado.id,
        texto: undefined,
        anexos: [{ path: PATH, mime: 'audio/webm', bytes: arquivo.size }],
      })
      expect(microfone.track.stop).toHaveBeenCalled()
      expect(
        await screen.findByRole('button', { name: 'Gravar áudio' }),
      ).toBeInTheDocument()
    })

    it('não apaga o que a pessoa digitou enquanto o áudio subia', async () => {
      const microfone = setupAudio()
      let terminarUpload: () => void = () => {}
      vi.mocked(uploadArquivoParaSpaces).mockReturnValue(
        new Promise((resolve) => {
          terminarUpload = () => resolve(undefined)
        }),
      )
      const user = setupUser()
      renderInput()
      await gravar(user, microfone)
      await user.click(screen.getByRole('button', { name: 'Enviar áudio' }))

      await user.type(await screen.findByRole('textbox'), 'Bom dia')
      await act(async () => terminarUpload())

      await waitFor(() => expect(sendMensagem).toHaveBeenCalledTimes(1))
      expect(screen.getByRole('textbox')).toHaveValue('Bom dia')
    })

    it('mantém o campo, com o foco e o texto, quando o envio do áudio falha', async () => {
      const microfone = setupAudio()
      let falharUpload: () => void = () => {}
      vi.mocked(uploadArquivoParaSpaces).mockReturnValue(
        new Promise((_resolve, reject) => {
          falharUpload = () => reject(new Error('rede'))
        }),
      )
      const user = setupUser()
      renderInput()
      await gravar(user, microfone)
      await user.click(screen.getByRole('button', { name: 'Enviar áudio' }))
      await user.type(await screen.findByRole('textbox'), 'Bom dia')

      await act(async () => falharUpload())

      expect(
        await screen.findByText('Não foi possível enviar o áudio.'),
      ).toBeInTheDocument()
      expect(screen.getByRole('textbox')).toHaveFocus()
      expect(screen.getByRole('textbox')).toHaveValue('Bom dia')
    })

    it('não deixa gravar outro áudio enquanto há um com falha', async () => {
      const microfone = setupAudio()
      vi.mocked(uploadArquivoParaSpaces).mockRejectedValueOnce(
        new Error('rede'),
      )
      const user = setupUser()
      renderInput()
      await gravar(user, microfone)
      await user.click(screen.getByRole('button', { name: 'Enviar áudio' }))
      await screen.findByText('Não foi possível enviar o áudio.')

      expect(
        screen.queryByRole('button', { name: 'Gravar áudio' }),
      ).not.toBeInTheDocument()
    })

    it('não mostra o microfone enquanto o áudio é enviado', async () => {
      const microfone = setupAudio()
      vi.mocked(uploadArquivoParaSpaces).mockReturnValue(new Promise(() => {}))
      const user = setupUser()
      renderInput()
      await gravar(user, microfone)

      await user.click(screen.getByRole('button', { name: 'Enviar áudio' }))

      expect(
        await screen.findByRole('button', { name: 'Enviar mensagem' }),
      ).toBeDisabled()
      expect(
        screen.queryByRole('button', { name: 'Gravar áudio' }),
      ).not.toBeInTheDocument()
    })

    it('diz que é o áudio que está sendo enviado', async () => {
      const microfone = setupAudio()
      vi.mocked(uploadArquivoParaSpaces).mockReturnValue(new Promise(() => {}))
      const user = setupUser()
      renderInput()
      await gravar(user, microfone)

      await user.click(screen.getByRole('button', { name: 'Enviar áudio' }))

      expect(await screen.findByText('Enviando áudio...')).toBeInTheDocument()
    })

    it('não oferece cancelar no envio do áudio', async () => {
      const microfone = setupAudio()
      vi.mocked(uploadArquivoParaSpaces).mockReturnValue(new Promise(() => {}))
      const user = setupUser()
      renderInput()
      await gravar(user, microfone)

      await user.click(screen.getByRole('button', { name: 'Enviar áudio' }))

      await screen.findByText('Enviando áudio...')
      expect(
        screen.queryByRole('button', { name: 'Cancelar envio' }),
      ).not.toBeInTheDocument()
    })

    it('no celular, voltar para a lista para a gravação e a guarda, sem enviar', async () => {
      setMobileViewport()
      const microfone = setupAudio()
      // O relógio da gravação e o aviso de gravação usam `setInterval`.
      vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
      const { realtime, whisper } = createRealtimeStub()
      const user = setupUser()
      const { trocarDeChamado, voltarParaALista } = renderInput({
        adapter: { getRealtime: () => realtime },
      })
      trocarDeChamado(mockChamado.id)
      await gravar(user, microfone)

      voltarParaALista()
      await act(async () => {})

      expect(microfone.track.stop).toHaveBeenCalled()
      expect(screen.getByRole('status')).toHaveTextContent(
        'Gravação interrompida',
      )
      const avisos = whisper.mock.calls.length
      await act(async () => vi.advanceTimersByTime(6 * 60 * 1000))
      expect(sendMensagem).not.toHaveBeenCalled()
      expect(whisper).toHaveBeenCalledTimes(avisos)
    })

    it('devolve o foco ao microfone quando a pessoa cancela pela barra', async () => {
      const microfone = setupAudio()
      const user = setupUser()
      renderInput()
      await gravar(user, microfone)

      await user.click(
        screen.getByRole('button', { name: 'Cancelar gravação' }),
      )

      expect(screen.getByRole('button', { name: 'Gravar áudio' })).toHaveFocus()
    })

    it('devolve o foco ao microfone quando o envio pela barra termina', async () => {
      const microfone = setupAudio()
      let terminarEnvio: () => void = () => {}
      vi.mocked(uploadArquivoParaSpaces).mockReturnValueOnce(
        new Promise((resolve) => {
          terminarEnvio = () => resolve(undefined)
        }),
      )
      const user = setupUser()
      renderInput()
      await gravar(user, microfone)

      await user.click(screen.getByRole('button', { name: 'Enviar áudio' }))
      await act(async () => terminarEnvio())

      expect(
        await screen.findByRole('button', { name: 'Gravar áudio' }),
      ).toHaveFocus()
    })

    it('não tira o foco de onde a pessoa está quando a barra some', async () => {
      const microfone = setupAudio()
      // O limite de tempo é conferido por `setInterval`.
      vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
      const user = setupUser()
      renderInput()
      await gravar(user, microfone)
      const fora = document.createElement('button')
      document.body.append(fora)
      onTestFinished(() => fora.remove())
      fora.focus()

      // No limite de tempo, o áudio sai sozinho e a barra some.
      await act(async () => vi.advanceTimersByTime(5 * 60 * 1000))

      await waitFor(() => expect(sendMensagem).toHaveBeenCalledTimes(1))
      expect(fora).toHaveFocus()
    })

    it('no computador, voltar para a lista não para a gravação', async () => {
      const microfone = setupAudio()
      const user = setupUser()
      const { trocarDeChamado, voltarParaALista } = renderInput()
      trocarDeChamado(mockChamado.id)
      await gravar(user, microfone)

      voltarParaALista()
      await act(async () => {})

      expect(
        screen.getByRole('button', { name: 'Cancelar gravação' }),
      ).toBeInTheDocument()
      expect(microfone.track.stop).not.toHaveBeenCalled()
    })

    it('clicar na área vazia da barra mantém o Escape cancelando', async () => {
      const microfone = setupAudio()
      const user = setupUser()
      renderInput()
      await gravar(user, microfone)

      await user.click(screen.getByRole('status'))
      await user.keyboard('{Escape}')

      expect(microfone.track.stop).toHaveBeenCalled()
    })

    it('não cancela com Escape quando o foco está fora da barra', async () => {
      const microfone = setupAudio()
      const user = setupUser()
      renderInput()
      await gravar(user, microfone)

      act(() => (document.activeElement as HTMLElement | null)?.blur())
      await user.keyboard('{Escape}')

      expect(microfone.track.stop).not.toHaveBeenCalled()
      expect(
        screen.getByRole('button', { name: 'Enviar áudio' }),
      ).toBeInTheDocument()
    })

    it('tira o foco do campo ao gravar, para o teclado do celular fechar', async () => {
      const microfone = setupAudio()
      const user = setupUser()
      renderInput()
      await user.click(screen.getByRole('textbox'))

      await gravar(user, microfone)

      expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
      expect(
        screen.getByRole('button', { name: 'Cancelar gravação' }),
      ).toHaveFocus()
    })

    it.each([
      [
        'no botão',
        async (user: ReturnType<typeof setupUser>) =>
          user.click(screen.getByRole('button', { name: 'Cancelar gravação' })),
      ],
      [
        'com Escape',
        async (user: ReturnType<typeof setupUser>) => user.keyboard('{Escape}'),
      ],
    ])('cancela a gravação %s, sem enviar', async (_, cancelar) => {
      const microfone = setupAudio()
      const user = setupUser()
      renderInput()
      await gravar(user, microfone)

      await cancelar(user)

      expect(microfone.track.stop).toHaveBeenCalled()
      expect(sendMensagem).not.toHaveBeenCalled()
      expect(
        await screen.findByRole('button', { name: 'Gravar áudio' }),
      ).toBeInTheDocument()
    })

    it('cancela e solta o microfone quando o chamado é finalizado gravando', async () => {
      const microfone = setupAudio()
      const user = setupUser()
      const { rerender } = renderInput()
      await gravar(user, microfone)

      useChamadoSelecionadoMock.mockReturnValue({
        chamado: { ...mockChamado, status: 'fechado' },
      })
      rerender()
      await act(async () => {})

      expect(microfone.track.stop).toHaveBeenCalled()
      expect(
        screen.queryByRole('button', { name: 'Enviar áudio' }),
      ).not.toBeInTheDocument()
      expect(screen.getByPlaceholderText('Chamado finalizado')).toBeDisabled()
      expect(sendMensagem).not.toHaveBeenCalled()
    })

    it('guarda o áudio que falhou ao enviar, para tentar de novo ou descartar', async () => {
      const microfone = setupAudio()
      vi.mocked(uploadArquivoParaSpaces).mockRejectedValueOnce(
        new Error('rede'),
      )
      const user = setupUser()
      renderInput()
      await gravar(user, microfone)

      await user.click(screen.getByRole('button', { name: 'Enviar áudio' }))

      expect(
        await screen.findByText('Não foi possível enviar o áudio.'),
      ).toBeInTheDocument()
      const primeiroArquivo = vi.mocked(uploadArquivoParaSpaces).mock
        .calls[0][1]

      await user.click(screen.getByRole('button', { name: 'Tentar de novo' }))

      await waitFor(() => expect(sendMensagem).toHaveBeenCalledTimes(1))
      expect(vi.mocked(uploadArquivoParaSpaces).mock.calls[1][1]).toBe(
        primeiroArquivo,
      )
      expect(
        await screen.findByRole('button', { name: 'Gravar áudio' }),
      ).toBeInTheDocument()
    })

    // A resposta do POST se perde, mas o servidor gravou.
    function perderARespostaDoPost(
      conferencias: 'falha' | 'vazia' | 'nenhuma',
    ) {
      const pagina = (data: MensagemItem[]) => ({
        data,
        meta: { next_cursor: null, has_more: false },
      })
      const gravada: MensagemItem = {
        id: 11,
        tipo: 'usuario',
        texto: null,
        remetente: { id: 1, nome: 'Eu', tipo: 'imobiliaria', is_me: true },
        created_at: '01/05/2026 às 10:00',
        readed_at: null,
      }
      let anexos: MensagemItem['anexos'] = []
      vi.mocked(sendMensagem).mockImplementationOnce(async (_http, body) => {
        anexos = (body.anexos ?? []).map(({ mime, bytes }) => ({
          url: '/anexos/1',
          mime,
          bytes,
        }))
        throw erroDeRede()
      })
      // A primeira leitura é a do último id, antes de gravar.
      vi.mocked(getMensagens).mockResolvedValueOnce(pagina([]))
      if (conferencias === 'falha')
        vi.mocked(getMensagens).mockRejectedValueOnce(erroDeRede())
      if (conferencias === 'vazia')
        vi.mocked(getMensagens).mockResolvedValueOnce(pagina([]))
      vi.mocked(getMensagens).mockImplementation(async () =>
        pagina([{ ...gravada, anexos }]),
      )
    }

    it('sem resposta, dá o áudio como enviado se ele já foi gravado', async () => {
      const microfone = setupAudio()
      perderARespostaDoPost('nenhuma')
      const user = setupUser()
      renderInput()
      await gravar(user, microfone)

      await user.click(screen.getByRole('button', { name: 'Enviar áudio' }))

      expect(
        await screen.findByRole('button', { name: 'Gravar áudio' }),
      ).toBeInTheDocument()
      expect(sendMensagem).toHaveBeenCalledTimes(1)
    })

    it.each(['falha', 'vazia'] as const)(
      'tentar o áudio de novo não duplica o já gravado (conferência %s)',
      async (conferencia) => {
        const microfone = setupAudio()
        perderARespostaDoPost(conferencia)
        const user = setupUser()
        renderInput()
        await gravar(user, microfone)
        await user.click(screen.getByRole('button', { name: 'Enviar áudio' }))

        await user.click(
          await screen.findByRole('button', { name: 'Tentar de novo' }),
        )

        expect(
          await screen.findByRole('button', { name: 'Gravar áudio' }),
        ).toBeInTheDocument()
        expect(sendMensagem).toHaveBeenCalledTimes(1)
        expect(uploadArquivoParaSpaces).toHaveBeenCalledTimes(1)
      },
    )

    it('guarda o áudio que falhou mesmo trocando de chamado e voltando', async () => {
      const microfone = setupAudio()
      vi.mocked(uploadArquivoParaSpaces).mockRejectedValueOnce(
        new Error('rede'),
      )
      const user = setupUser()
      const { remount } = renderInput()
      await gravar(user, microfone)
      await user.click(screen.getByRole('button', { name: 'Enviar áudio' }))
      await screen.findByText('Não foi possível enviar o áudio.')

      // O painel é recriado a cada troca de chamado.
      remount()

      expect(
        screen.getByText('Não foi possível enviar o áudio.'),
      ).toBeInTheDocument()
    })

    it('guarda a gravação em andamento ao trocar de chamado, para enviar ou descartar ao voltar', async () => {
      const microfone = setupAudio()
      const user = setupUser()
      const { remount } = renderInput()
      await gravar(user, microfone)

      // O painel é recriado a cada troca de chamado.
      remount()
      await act(async () => {})

      expect(screen.getByRole('status')).toHaveTextContent(
        'Gravação interrompida',
      )
      expect(
        screen.queryByRole('button', { name: 'Gravar áudio' }),
      ).not.toBeInTheDocument()
      // Voltar ao chamado não tira a pessoa do que ela estava fazendo.
      expect(
        screen.getByRole('button', { name: 'Descartar áudio' }),
      ).not.toHaveFocus()

      await user.click(screen.getByRole('button', { name: 'Enviar áudio' }))

      await waitFor(() => expect(sendMensagem).toHaveBeenCalledTimes(1))
      expect(
        await screen.findByRole('button', { name: 'Gravar áudio' }),
      ).toBeInTheDocument()
    })

    it('guarda a gravação só no chamado em que ela começou', async () => {
      const microfone = setupAudio()
      const user = setupUser()
      const { trocarDeChamado } = renderInput()
      await gravar(user, microfone)

      trocarDeChamado(mockChamado.id + 1)
      await act(async () => {})

      expect(screen.queryByRole('status')).toBeNull()
      expect(
        screen.getByRole('button', { name: 'Gravar áudio' }),
      ).toBeInTheDocument()

      trocarDeChamado(mockChamado.id)

      expect(screen.getByRole('status')).toHaveTextContent(
        'Gravação interrompida',
      )
    })

    it('descarta a gravação guardada ao voltar ao chamado', async () => {
      const microfone = setupAudio()
      const user = setupUser()
      const { remount } = renderInput()
      await gravar(user, microfone)
      remount()
      await act(async () => {})

      await user.click(screen.getByRole('button', { name: 'Descartar áudio' }))

      expect(sendMensagem).not.toHaveBeenCalled()
      expect(
        screen.getByRole('button', { name: 'Gravar áudio' }),
      ).toBeInTheDocument()
    })

    it('não deixa gravar outro áudio enquanto o anterior sobe, nem com o painel recriado', async () => {
      const microfone = setupAudio()
      let falharEnvio: () => void = () => {}
      vi.mocked(uploadArquivoParaSpaces).mockReturnValueOnce(
        new Promise((_resolve, reject) => {
          falharEnvio = () => reject(new Error('rede'))
        }),
      )
      const user = setupUser()
      const { remount } = renderInput()
      await gravar(user, microfone)
      await user.click(screen.getByRole('button', { name: 'Enviar áudio' }))

      // O painel é recriado e esquece o envio; o chamado, não.
      remount()

      expect(
        screen.queryByRole('button', { name: 'Gravar áudio' }),
      ).not.toBeInTheDocument()

      await act(async () => falharEnvio())

      expect(
        await screen.findByRole('button', { name: 'Tentar de novo' }),
      ).toBeInTheDocument()
    })

    it('espera o texto que está subindo para tentar o áudio de novo', async () => {
      const microfone = setupAudio()
      vi.mocked(uploadArquivoParaSpaces).mockRejectedValueOnce(
        new Error('rede'),
      )
      const user = setupUser()
      renderInput()
      await gravar(user, microfone)
      await user.click(screen.getByRole('button', { name: 'Enviar áudio' }))
      await screen.findByText('Não foi possível enviar o áudio.')
      vi.mocked(sendMensagem).mockReturnValue(new Promise(() => {}))

      await user.type(screen.getByRole('textbox'), 'Bom dia{Enter}')

      expect(
        screen.getByRole('button', { name: 'Tentar de novo' }),
      ).toBeDisabled()
    })

    it('descarta o áudio que falhou ao enviar', async () => {
      const microfone = setupAudio()
      vi.mocked(uploadArquivoParaSpaces).mockRejectedValueOnce(
        new Error('rede'),
      )
      const user = setupUser()
      renderInput()
      await gravar(user, microfone)
      await user.click(screen.getByRole('button', { name: 'Enviar áudio' }))
      await screen.findByText('Não foi possível enviar o áudio.')

      await user.click(screen.getByRole('button', { name: 'Descartar áudio' }))

      expect(
        screen.queryByText('Não foi possível enviar o áudio.'),
      ).not.toBeInTheDocument()
      expect(
        screen.getByRole('button', { name: 'Gravar áudio' }),
      ).toBeInTheDocument()
      expect(sendMensagem).not.toHaveBeenCalled()
    })

    it('na gravação interrompida, deixa escolher entre enviar e descartar', async () => {
      const microfone = setupAudio()
      const user = setupUser()
      renderInput()
      await gravar(user, microfone)

      await act(async () => microfone.track.encerrarPeloSistema())

      expect(screen.getByRole('status')).toHaveTextContent(
        'Gravação interrompida',
      )
      expect(sendMensagem).not.toHaveBeenCalled()

      await user.click(screen.getByRole('button', { name: 'Enviar áudio' }))

      await waitFor(() => expect(sendMensagem).toHaveBeenCalledTimes(1))
    })
  })
})
