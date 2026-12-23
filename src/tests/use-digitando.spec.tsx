import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'

import { createChatAdapterStub } from '../../test/chat-adapter-stub'
import { createRealtimeStub } from '../../test/realtime-stub'
import { ChatProvider } from '../adapter/chat-provider'
import { MENSAGEM_TIPO } from '../entities/enum'
import type { MensagemItem } from '../entities/interface'
import { PARTICIPANTE_TIPO } from '../entities/tipo-participante'
import { appendMensagemToCache } from '../hooks/use-chamado-cache'
import { chamadoMensagensQueryKey } from '../hooks/use-chamado-mensagens'
import { useChamadoMensagensRealtime } from '../hooks/use-chamado-mensagens-realtime'
import {
  useAtividadeDoOutroLado,
  useAvisarDigitando,
  useAvisarGravando,
} from '../hooks/use-digitando'

const CHAMADO_ID = 7
const AVISO_DO_OUTRO_LADO = { tipo: PARTICIPANTE_TIPO.LOCATARIO, id: 3 }

function mensagemDoOutroLado(id: number): MensagemItem {
  return {
    id,
    tipo: MENSAGEM_TIPO.USUARIO,
    texto: 'Bom dia',
    remetente: {
      id: 3,
      nome: 'Locatário',
      tipo: PARTICIPANTE_TIPO.LOCATARIO,
      is_me: false,
    },
    created_at: '17/12/2026 às 10:00',
    readed_at: null,
  }
}

function setup({ comAvisos = true } = {}) {
  const stub = createRealtimeStub({ comAvisos })
  const queryClient = new QueryClient()
  queryClient.setQueryData(chamadoMensagensQueryKey(CHAMADO_ID), {
    pages: [
      {
        data: [mensagemDoOutroLado(1)],
        meta: { next_cursor: null, has_more: false },
      },
    ],
    pageParams: [null],
  })
  const adapter = createChatAdapterStub({ getRealtime: () => stub.realtime })

  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <ChatProvider adapter={adapter}>{children}</ChatProvider>
    </QueryClientProvider>
  )

  return { ...stub, queryClient, wrapper }
}

describe('useAvisarDigitando', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('manda um aviso só para várias teclas em menos de 3 s, e outro depois disso', () => {
    const { whisper, wrapper } = setup()
    const { result } = renderHook(() => useAvisarDigitando(CHAMADO_ID), {
      wrapper,
    })

    result.current()
    vi.advanceTimersByTime(2900)
    result.current()

    expect(whisper).toHaveBeenCalledTimes(1)
    expect(whisper).toHaveBeenCalledWith('digitando', {
      tipo: PARTICIPANTE_TIPO.IMOBILIARIA,
      id: 1,
    })

    vi.advanceTimersByTime(100)
    result.current()

    expect(whisper).toHaveBeenCalledTimes(2)
  })
})

describe('useAvisarGravando', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('avisa ao começar a gravar, de novo a cada 3 s e quando para', () => {
    const { whisper, wrapper } = setup()
    const { rerender } = renderHook(
      ({ gravando }) => useAvisarGravando(CHAMADO_ID, gravando),
      { wrapper, initialProps: { gravando: false } },
    )
    expect(whisper).not.toHaveBeenCalled()

    rerender({ gravando: true })
    expect(whisper).toHaveBeenCalledTimes(1)
    expect(whisper).toHaveBeenCalledWith('gravando', {
      tipo: PARTICIPANTE_TIPO.IMOBILIARIA,
      id: 1,
    })

    act(() => vi.advanceTimersByTime(3000))
    expect(whisper).toHaveBeenCalledTimes(2)

    rerender({ gravando: false })
    expect(whisper).toHaveBeenLastCalledWith('parou-de-gravar', {
      tipo: PARTICIPANTE_TIPO.IMOBILIARIA,
      id: 1,
    })
    act(() => vi.advanceTimersByTime(9000))
    expect(whisper).toHaveBeenCalledTimes(3)
  })

  it('avisa que parou antes de a conversa sair do canal, ao trocar de chamado', () => {
    const { whisper, realtime, wrapper } = setup()
    // Como na tela: a conversa entra no canal antes do campo, que grava.
    const { unmount } = renderHook(
      () => {
        useChamadoMensagensRealtime(CHAMADO_ID)
        useAvisarGravando(CHAMADO_ID, true)
      },
      { wrapper },
    )

    unmount()

    const ordem = whisper.mock.invocationCallOrder
    const parou = ordem[ordem.length - 1]
    const saiu = vi.mocked(realtime.leave).mock.invocationCallOrder[0]
    expect(whisper).toHaveBeenLastCalledWith('parou-de-gravar', {
      tipo: PARTICIPANTE_TIPO.IMOBILIARIA,
      id: 1,
    })
    expect(parou).toBeLessThan(saiu)
  })

  it('não avisa sem chamado aberto', () => {
    const { whisper, wrapper } = setup()
    renderHook(() => useAvisarGravando(null, true), { wrapper })

    act(() => vi.advanceTimersByTime(6000))

    expect(whisper).not.toHaveBeenCalled()
  })
})

describe('useAtividadeDoOutroLado', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('liga com o aviso do outro lado e desliga 5 s depois do último aviso', () => {
    const { receberAviso, wrapper } = setup()
    const { result } = renderHook(() => useAtividadeDoOutroLado(CHAMADO_ID), {
      wrapper,
    })

    expect(result.current).toBeNull()

    receberAviso('digitando', AVISO_DO_OUTRO_LADO)
    expect(result.current).toBe('digitando')

    act(() => vi.advanceTimersByTime(4000))
    receberAviso('digitando', AVISO_DO_OUTRO_LADO)
    act(() => vi.advanceTimersByTime(4000))
    expect(result.current).toBe('digitando')

    act(() => vi.advanceTimersByTime(1000))
    expect(result.current).toBeNull()
  })

  it('diz que o outro lado está gravando, e o aviso mais recente vale', () => {
    const { receberAviso, wrapper } = setup()
    const { result } = renderHook(() => useAtividadeDoOutroLado(CHAMADO_ID), {
      wrapper,
    })

    receberAviso('gravando', AVISO_DO_OUTRO_LADO)
    expect(result.current).toBe('gravando')

    receberAviso('digitando', AVISO_DO_OUTRO_LADO)
    expect(result.current).toBe('digitando')

    act(() => vi.advanceTimersByTime(5000))
    expect(result.current).toBeNull()
  })

  it('desliga o "gravando" na hora em que o outro lado para de gravar', () => {
    const { receberAviso, wrapper } = setup()
    const { result } = renderHook(() => useAtividadeDoOutroLado(CHAMADO_ID), {
      wrapper,
    })

    receberAviso('gravando', AVISO_DO_OUTRO_LADO)
    receberAviso('parou-de-gravar', AVISO_DO_OUTRO_LADO)

    expect(result.current).toBeNull()
  })

  it('o fim da gravação não apaga o "digitando…" de outra pessoa', () => {
    const { receberAviso, wrapper } = setup()
    const { result } = renderHook(() => useAtividadeDoOutroLado(CHAMADO_ID), {
      wrapper,
    })

    receberAviso('digitando', AVISO_DO_OUTRO_LADO)
    receberAviso('parou-de-gravar', {
      tipo: PARTICIPANTE_TIPO.LOCATARIO,
      id: 4,
    })

    expect(result.current).toBe('digitando')
  })

  it('desliga o "gravando" quando chega o áudio do outro lado', () => {
    const { receberAviso, queryClient, wrapper } = setup()
    const { result } = renderHook(() => useAtividadeDoOutroLado(CHAMADO_ID), {
      wrapper,
    })

    receberAviso('gravando', AVISO_DO_OUTRO_LADO)
    act(() =>
      appendMensagemToCache(queryClient, CHAMADO_ID, mensagemDoOutroLado(2)),
    )
    act(() => vi.advanceTimersByTime(1))

    expect(result.current).toBeNull()
  })

  it('ignora o aviso de gravação que vem do próprio usuário', () => {
    const { receberAviso, wrapper } = setup()
    const { result } = renderHook(() => useAtividadeDoOutroLado(CHAMADO_ID), {
      wrapper,
    })

    receberAviso('gravando', { tipo: PARTICIPANTE_TIPO.IMOBILIARIA, id: 1 })

    expect(result.current).toBeNull()
  })

  it('ignora o aviso que vem do próprio usuário', () => {
    const { receberAviso, wrapper } = setup()
    const { result } = renderHook(() => useAtividadeDoOutroLado(CHAMADO_ID), {
      wrapper,
    })

    receberAviso('digitando', { tipo: PARTICIPANTE_TIPO.IMOBILIARIA, id: 1 })

    expect(result.current).toBeNull()
  })

  it('desliga na hora quando chega uma mensagem do outro lado', () => {
    const { receberAviso, queryClient, wrapper } = setup()
    const { result } = renderHook(() => useAtividadeDoOutroLado(CHAMADO_ID), {
      wrapper,
    })

    receberAviso('digitando', AVISO_DO_OUTRO_LADO)
    act(() =>
      appendMensagemToCache(queryClient, CHAMADO_ID, mensagemDoOutroLado(2)),
    )
    // O React Query avisa os componentes no tick seguinte.
    act(() => vi.advanceTimersByTime(1))

    expect(result.current).toBeNull()
  })

  it('continua ligado quando chega uma mensagem minha', () => {
    const { receberAviso, queryClient, wrapper } = setup()
    const { result } = renderHook(() => useAtividadeDoOutroLado(CHAMADO_ID), {
      wrapper,
    })

    receberAviso('digitando', AVISO_DO_OUTRO_LADO)
    act(() =>
      appendMensagemToCache(queryClient, CHAMADO_ID, {
        ...mensagemDoOutroLado(2),
        remetente: {
          id: 1,
          nome: 'Imobiliária Teste',
          tipo: PARTICIPANTE_TIPO.IMOBILIARIA,
          is_me: true,
        },
      }),
    )
    // O React Query avisa os componentes no tick seguinte.
    act(() => vi.advanceTimersByTime(1))

    expect(result.current).toBe('digitando')
  })

  it('ao sair do chamado, desliga só o próprio ouvinte e não sai do canal', () => {
    const { realtime, stopListeningForWhisper, wrapper } = setup()
    const { unmount } = renderHook(() => useAtividadeDoOutroLado(CHAMADO_ID), {
      wrapper,
    })

    unmount()

    expect(stopListeningForWhisper).toHaveBeenCalledWith(
      'digitando',
      expect.any(Function),
    )
    expect(stopListeningForWhisper).toHaveBeenCalledWith(
      'gravando',
      expect.any(Function),
    )
    expect(realtime.leave).not.toHaveBeenCalled()
  })

  it('sem os métodos de aviso no canal, não mostra nem quebra ao avisar', () => {
    const { wrapper } = setup({ comAvisos: false })
    const { result } = renderHook(
      () => ({
        avisar: useAvisarDigitando(CHAMADO_ID),
        atividade: useAtividadeDoOutroLado(CHAMADO_ID),
      }),
      { wrapper },
    )

    expect(() => result.current.avisar()).not.toThrow()
    expect(result.current.atividade).toBeNull()
  })
})
