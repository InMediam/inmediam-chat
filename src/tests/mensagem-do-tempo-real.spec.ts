import { type InfiniteData, QueryClient } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { ChatHttp } from '../api/chat-http'
import { getMensagens, type GetMensagensResponse } from '../api/get-mensagens'
import { MENSAGEM_TIPO } from '../entities/enum'
import type { MensagemItem } from '../entities/interface'
import { PARTICIPANTE_TIPO } from '../entities/tipo-participante'
import { receberMensagemDoTempoReal } from '../hooks/receber-mensagem-do-tempo-real'
import { chamadoMensagensQueryKey } from '../hooks/use-chamado-mensagens'

vi.mock('../api/get-mensagens', () => ({ getMensagens: vi.fn() }))

const CHAMADO_ID = 7
const ANEXO = { url: '/anexos/9', mime: 'audio/mp4', bytes: 2048 }
const http = { client: {}, basePath: '' } as ChatHttp

function mensagem(overrides: Partial<MensagemItem> = {}): MensagemItem {
  return {
    id: 2,
    tipo: MENSAGEM_TIPO.USUARIO,
    texto: 'Bom dia',
    remetente: {
      id: 3,
      nome: 'Locatário',
      tipo: PARTICIPANTE_TIPO.LOCATARIO,
      is_me: false,
    },
    created_at: '22/12/2026 às 10:00',
    readed_at: null,
    ...overrides,
  }
}

function paginaMaisRecente(data: MensagemItem[]): GetMensagensResponse {
  return { data, meta: { next_cursor: null, has_more: false } }
}

function setup() {
  const queryClient = new QueryClient()
  queryClient.setQueryData<InfiniteData<GetMensagensResponse>>(
    chamadoMensagensQueryKey(CHAMADO_ID),
    { pages: [paginaMaisRecente([mensagem({ id: 1 })])], pageParams: [null] },
  )
  const invalidateQueries = vi.spyOn(queryClient, 'invalidateQueries')

  function idsNoCache() {
    return queryClient
      .getQueryData<InfiniteData<GetMensagensResponse>>(
        chamadoMensagensQueryKey(CHAMADO_ID),
      )
      ?.pages.flatMap((page) => page.data.map((item) => item.id))
  }

  function receber(item: MensagemItem) {
    return receberMensagemDoTempoReal({
      queryClient,
      http,
      chamadoId: CHAMADO_ID,
      mensagem: item,
    })
  }

  return { queryClient, invalidateQueries, idsNoCache, receber }
}

beforeEach(() => {
  vi.mocked(getMensagens).mockReset()
})

describe('receberMensagemDoTempoReal', () => {
  it('põe no cache a mensagem com texto que já chega com a lista de anexos, sem buscar nada', async () => {
    const { idsNoCache, receber } = setup()

    await receber(mensagem({ anexos: [] }))

    expect(idsNoCache()).toEqual([1, 2])
    expect(getMensagens).not.toHaveBeenCalled()
  })

  it('mostra o texto na hora e completa com os anexos que o evento não traz', async () => {
    let responder: (pagina: GetMensagensResponse) => void = () => {}
    vi.mocked(getMensagens).mockReturnValue(
      new Promise((resolve) => (responder = resolve)),
    )
    const { queryClient, idsNoCache, receber } = setup()

    const recebendo = receber(mensagem())
    expect(idsNoCache()).toEqual([1, 2])

    responder(
      paginaMaisRecente([mensagem({ id: 1 }), mensagem({ anexos: [ANEXO] })]),
    )
    await recebendo

    const noCache = queryClient
      .getQueryData<InfiniteData<GetMensagensResponse>>(
        chamadoMensagensQueryKey(CHAMADO_ID),
      )
      ?.pages[0].data.find((item) => item.id === 2)
    expect(noCache?.anexos).toEqual([ANEXO])
  })

  it('põe no cache a mensagem de sistema sem buscar nada', async () => {
    const { idsNoCache, receber } = setup()

    await receber(mensagem({ tipo: MENSAGEM_TIPO.SISTEMA }))

    expect(idsNoCache()).toEqual([1, 2])
    expect(getMensagens).not.toHaveBeenCalled()
  })

  it('põe no cache a mensagem que já chega com os anexos', async () => {
    const { idsNoCache, receber } = setup()

    await receber(mensagem({ texto: null, anexos: [ANEXO] }))

    expect(idsNoCache()).toEqual([1, 2])
    expect(getMensagens).not.toHaveBeenCalled()
  })

  it.each([
    ['sem anexos', undefined],
    ['com a lista de anexos vazia', []],
  ])(
    'busca a página mais recente quando chega sem texto e %s, e põe a mensagem completa',
    async (_, anexos) => {
      const completa = mensagem({ texto: null, anexos: [ANEXO] })
      vi.mocked(getMensagens).mockResolvedValue(
        paginaMaisRecente([mensagem({ id: 1 }), completa]),
      )
      const { queryClient, idsNoCache, receber } = setup()

      await receber(mensagem({ texto: null, anexos }))

      expect(getMensagens).toHaveBeenCalledWith(http, {
        chamadoId: CHAMADO_ID,
      })
      expect(idsNoCache()).toEqual([1, 2])
      const noCache = queryClient
        .getQueryData<InfiniteData<GetMensagensResponse>>(
          chamadoMensagensQueryKey(CHAMADO_ID),
        )
        ?.pages[0].data.find((item) => item.id === 2)
      expect(noCache?.anexos).toEqual([ANEXO])
    },
  )

  it('busca uma vez só a mensagem que chega pelos dois canais ao mesmo tempo', async () => {
    vi.mocked(getMensagens).mockResolvedValue(
      paginaMaisRecente([
        mensagem({ id: 1 }),
        mensagem({ texto: null, anexos: [ANEXO] }),
      ]),
    )
    const { receber } = setup()

    await Promise.all([
      receber(mensagem({ texto: null })),
      receber(mensagem({ texto: null })),
    ])

    expect(getMensagens).toHaveBeenCalledTimes(1)
  })

  it('mantém a ordem quando o segundo áudio chega antes do primeiro', async () => {
    const primeiro = mensagem({ id: 2, texto: null, anexos: [ANEXO] })
    const segundo = mensagem({ id: 3, texto: null, anexos: [ANEXO] })
    vi.mocked(getMensagens).mockResolvedValue(
      paginaMaisRecente([mensagem({ id: 1 }), primeiro, segundo]),
    )
    const { idsNoCache, receber } = setup()

    await receber(mensagem({ id: 3, texto: null }))
    await receber(mensagem({ id: 2, texto: null }))

    expect(idsNoCache()).toEqual([1, 2, 3])
  })

  it('não busca a mensagem que já está no cache, como a que esta tela enviou', async () => {
    const { idsNoCache, receber } = setup()

    await receber(mensagem({ id: 1, texto: null }))

    expect(idsNoCache()).toEqual([1])
    expect(getMensagens).not.toHaveBeenCalled()
  })

  it('busca a mensagem só com anexo que chega enquanto a conversa abre pela primeira vez', async () => {
    const queryClient = new QueryClient()
    let terminarBusca: (
      pagina: InfiniteData<GetMensagensResponse>,
    ) => void = () => {}
    const busca = queryClient.fetchQuery({
      queryKey: chamadoMensagensQueryKey(CHAMADO_ID),
      queryFn: () =>
        new Promise<InfiniteData<GetMensagensResponse>>((resolve) => {
          terminarBusca = resolve
        }),
    })
    const completa = mensagem({ texto: null, anexos: [ANEXO] })
    vi.mocked(getMensagens).mockResolvedValue(
      paginaMaisRecente([mensagem({ id: 1 }), completa]),
    )

    await receberMensagemDoTempoReal({
      queryClient,
      http,
      chamadoId: CHAMADO_ID,
      mensagem: mensagem({ texto: null }),
    })
    // A resposta da primeira carga foi montada antes da mensagem existir.
    terminarBusca({
      pages: [paginaMaisRecente([mensagem({ id: 1 })])],
      pageParams: [null],
    })
    await busca
    await vi.waitFor(() => expect(getMensagens).toHaveBeenCalled())

    await vi.waitFor(() =>
      expect(
        queryClient
          .getQueryData<InfiniteData<GetMensagensResponse>>(
            chamadoMensagensQueryKey(CHAMADO_ID),
          )
          ?.pages[0].data.map((item) => item.id),
      ).toEqual([1, 2]),
    )
  })

  it('para de esperar a primeira carga quando a conversa sai do cache no meio dela', async () => {
    const queryClient = new QueryClient()
    const queryCache = queryClient.getQueryCache()
    const pararDeOuvir = vi.fn()
    const subscribe = queryCache.subscribe.bind(queryCache)
    vi.spyOn(queryCache, 'subscribe').mockImplementation((ouvinte) => {
      const desfazer = subscribe(ouvinte)
      return () => {
        pararDeOuvir()
        desfazer()
      }
    })
    queryClient
      .fetchQuery({
        queryKey: chamadoMensagensQueryKey(CHAMADO_ID),
        queryFn: () =>
          new Promise<InfiniteData<GetMensagensResponse>>(() => {}),
      })
      .catch(() => {})

    await receberMensagemDoTempoReal({
      queryClient,
      http,
      chamadoId: CHAMADO_ID,
      mensagem: mensagem({ texto: null }),
    })
    queryClient.removeQueries({
      queryKey: chamadoMensagensQueryKey(CHAMADO_ID),
    })

    expect(pararDeOuvir).toHaveBeenCalled()
    expect(getMensagens).not.toHaveBeenCalled()
  })

  it('não busca nada quando a conversa do chamado não está carregada', async () => {
    const queryClient = new QueryClient()

    await receberMensagemDoTempoReal({
      queryClient,
      http,
      chamadoId: CHAMADO_ID,
      mensagem: mensagem({ texto: null }),
    })

    expect(getMensagens).not.toHaveBeenCalled()
  })

  it.each([
    ['a busca falha', () => Promise.reject(new Error('rede'))],
    [
      'a mensagem não está na página mais recente',
      () => Promise.resolve(paginaMaisRecente([mensagem({ id: 1 })])),
    ],
  ])('recarrega a conversa quando %s', async (_, resposta) => {
    vi.mocked(getMensagens).mockImplementation(resposta)
    const { invalidateQueries, receber } = setup()

    await receber(mensagem({ texto: null }))

    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: chamadoMensagensQueryKey(CHAMADO_ID),
    })
  })
})

describe('receberMensagemDoTempoReal com uma busca em andamento', () => {
  it('põe a mensagem de volta quando a busca de mensagens antigas termina depois dela', async () => {
    const { queryClient, idsNoCache, receber } = setup()
    let terminarBusca: (
      pagina: InfiniteData<GetMensagensResponse>,
    ) => void = () => {}
    const busca = queryClient.fetchQuery({
      queryKey: chamadoMensagensQueryKey(CHAMADO_ID),
      queryFn: () =>
        new Promise<InfiniteData<GetMensagensResponse>>((resolve) => {
          terminarBusca = resolve
        }),
    })

    await receber(mensagem())
    terminarBusca({
      pages: [paginaMaisRecente([mensagem({ id: 1 })]), paginaMaisRecente([])],
      pageParams: [null, 1],
    })
    await busca

    expect(idsNoCache()).toEqual([1, 2])
  })

  it('não perde os anexos quando a busca de mensagens antigas termina depois da mensagem completa', async () => {
    vi.mocked(getMensagens).mockResolvedValue(
      paginaMaisRecente([mensagem({ id: 1 }), mensagem({ anexos: [ANEXO] })]),
    )
    const { queryClient, receber } = setup()
    let terminarBusca: (
      pagina: InfiniteData<GetMensagensResponse>,
    ) => void = () => {}
    const busca = queryClient.fetchQuery({
      queryKey: chamadoMensagensQueryKey(CHAMADO_ID),
      queryFn: () =>
        new Promise<InfiniteData<GetMensagensResponse>>((resolve) => {
          terminarBusca = resolve
        }),
    })

    await receber(mensagem())
    terminarBusca({
      pages: [paginaMaisRecente([mensagem({ id: 1 })]), paginaMaisRecente([])],
      pageParams: [null, 1],
    })
    await busca

    const noCache = queryClient
      .getQueryData<InfiniteData<GetMensagensResponse>>(
        chamadoMensagensQueryKey(CHAMADO_ID),
      )
      ?.pages[0].data.find((item) => item.id === 2)
    expect(noCache?.anexos).toEqual([ANEXO])
  })

  it('a versão só com o texto não troca a completa que outra busca trouxe', async () => {
    vi.mocked(getMensagens).mockRejectedValue(new Error('rede'))
    const { queryClient, invalidateQueries, receber } = setup()
    invalidateQueries.mockResolvedValue()
    let terminarBusca: (
      pagina: InfiniteData<GetMensagensResponse>,
    ) => void = () => {}
    const busca = queryClient.fetchQuery({
      queryKey: chamadoMensagensQueryKey(CHAMADO_ID),
      queryFn: () =>
        new Promise<InfiniteData<GetMensagensResponse>>((resolve) => {
          terminarBusca = resolve
        }),
    })

    await receber(mensagem())
    terminarBusca({
      pages: [
        paginaMaisRecente([mensagem({ id: 1 }), mensagem({ anexos: [ANEXO] })]),
      ],
      pageParams: [null],
    })
    await busca

    const noCache = queryClient
      .getQueryData<InfiniteData<GetMensagensResponse>>(
        chamadoMensagensQueryKey(CHAMADO_ID),
      )
      ?.pages[0].data.find((item) => item.id === 2)
    expect(noCache?.anexos).toEqual([ANEXO])
  })

  it('busca de novo a mensagem que não veio na busca que já estava em andamento', async () => {
    vi.mocked(getMensagens)
      .mockResolvedValueOnce(
        paginaMaisRecente([mensagem({ id: 1 }), mensagem({ texto: null })]),
      )
      .mockResolvedValueOnce(
        paginaMaisRecente([
          mensagem({ id: 1 }),
          mensagem({ texto: null }),
          mensagem({ id: 3, texto: null, anexos: [ANEXO] }),
        ]),
      )
    const { invalidateQueries, idsNoCache, receber } = setup()

    await Promise.all([
      receber(mensagem({ texto: null })),
      receber(mensagem({ id: 3, texto: null })),
    ])

    expect(idsNoCache()).toEqual([1, 2, 3])
    expect(invalidateQueries).not.toHaveBeenCalled()
  })
})
