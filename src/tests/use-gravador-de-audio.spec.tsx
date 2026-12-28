import { act, renderHook } from '@testing-library/react'
import { toast } from 'sonner'
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from 'vitest'

import { instalarMicrofoneFalso } from '../../test/media-recorder-stub'
import {
  DURACAO_MAXIMA_DO_AUDIO_EM_SEGUNDOS,
  useGravadorDeAudio,
} from '../hooks/use-gravador-de-audio'

vi.mock('sonner', () => ({ toast: { error: vi.fn() } }))

function setup(opcoes: Parameters<typeof instalarMicrofoneFalso>[0] = {}) {
  const microfone = instalarMicrofoneFalso(opcoes)
  onTestFinished(microfone.desinstalar)

  const onConcluir = vi.fn()
  const onGuardar = vi.fn()
  const hook = renderHook(() => useGravadorDeAudio({ onConcluir, onGuardar }))

  async function comecarAGravar() {
    act(() => {
      hook.result.current.iniciar()
    })
    await act(async () => microfone.responderPermissao())
  }

  async function concluir() {
    await act(async () => hook.result.current.concluir())
  }

  async function avancar(ms: number) {
    await act(async () => {
      vi.advanceTimersByTime(ms)
    })
  }

  return {
    microfone,
    onConcluir,
    onGuardar,
    hook,
    comecarAGravar,
    concluir,
    avancar,
  }
}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
  vi.mocked(toast.error).mockClear()
})

describe('useGravadorDeAudio', () => {
  it('está disponível quando o navegador grava num formato aceito', () => {
    const { hook } = setup()

    expect(hook.result.current.disponivel).toBe(true)
  })

  it('pede a permissão e só começa a contar o tempo depois dela', async () => {
    const { microfone, hook, avancar } = setup()

    act(() => {
      hook.result.current.iniciar()
    })
    expect(hook.result.current.estado).toBe('pedindo-permissao')
    await avancar(5000)
    expect(hook.result.current.segundos).toBe(0)

    await act(async () => microfone.responderPermissao())
    expect(hook.result.current.estado).toBe('gravando')
    await avancar(3000)
    expect(hook.result.current.segundos).toBe(3)
  })

  it('grava no formato escolhido, a 64 kbps, e mantém a tela acesa', async () => {
    const { microfone, comecarAGravar } = setup()

    await comecarAGravar()

    expect(microfone.getUserMedia).toHaveBeenCalledWith({ audio: true })
    expect(microfone.gravador()?.options).toEqual({
      mimeType: 'audio/webm;codecs=opus',
      audioBitsPerSecond: 64_000,
    })
    expect(microfone.pedirTelaAcesa).toHaveBeenCalledWith('screen')
  })

  it('ao concluir, entrega o arquivo com o tipo sem codec e solta microfone e tela', async () => {
    const { microfone, onConcluir, hook, comecarAGravar, concluir, avancar } =
      setup()
    await comecarAGravar()
    await avancar(2000)

    await concluir()

    expect(onConcluir).toHaveBeenCalledTimes(1)
    const arquivo: File = onConcluir.mock.calls[0][0]
    expect(arquivo.type).toBe('audio/webm')
    expect(arquivo.name).toMatch(/^audio-\d+\.webm$/)
    expect(microfone.track.stop).toHaveBeenCalled()
    expect(microfone.liberarTela).toHaveBeenCalled()
    expect(hook.result.current.estado).toBe('ocioso')
  })

  it('ao cancelar, descarta a gravação e solta o microfone', async () => {
    const { microfone, onConcluir, hook, comecarAGravar, avancar } = setup()
    await comecarAGravar()
    await avancar(2000)

    await act(async () => hook.result.current.cancelar())

    expect(onConcluir).not.toHaveBeenCalled()
    expect(microfone.track.stop).toHaveBeenCalled()
    expect(microfone.liberarTela).toHaveBeenCalled()
    expect(hook.result.current.estado).toBe('ocioso')
  })

  it('descarta e avisa a gravação com menos de 1 segundo', async () => {
    const { microfone, onConcluir, comecarAGravar, concluir, avancar } = setup()
    await comecarAGravar()
    await avancar(500)

    await concluir()

    expect(onConcluir).not.toHaveBeenCalled()
    expect(toast.error).toHaveBeenCalledWith('Áudio muito curto.')
    expect(microfone.track.stop).toHaveBeenCalled()
  })

  it('para e entrega sozinho ao chegar no limite de duração', async () => {
    const { onConcluir, comecarAGravar, avancar } = setup()
    await comecarAGravar()

    await avancar(DURACAO_MAXIMA_DO_AUDIO_EM_SEGUNDOS * 1000)

    expect(onConcluir).toHaveBeenCalledTimes(1)
  })

  it.each([
    [
      'NotAllowedError',
      'Permita o acesso ao microfone nas configurações do navegador para gravar áudio.',
    ],
    ['NotFoundError', 'Nenhum microfone encontrado.'],
    ['NotReadableError', 'O microfone está em uso por outro app.'],
    ['TypeError', 'Não foi possível acessar o microfone.'],
  ])('avisa quando o microfone falha com %s', async (erro, mensagem) => {
    const { microfone, hook, comecarAGravar } = setup({ erro })

    await comecarAGravar()

    expect(toast.error).toHaveBeenCalledWith(mensagem)
    expect(microfone.gravador()).toBeNull()
    expect(hook.result.current.estado).toBe('ocioso')
  })

  it('cancelar enquanto pede a permissão não grava e solta o microfone que chegar', async () => {
    const { microfone, hook } = setup()

    act(() => {
      hook.result.current.iniciar()
    })
    act(() => hook.result.current.cancelar())
    await act(async () => microfone.responderPermissao())

    expect(microfone.gravador()).toBeNull()
    expect(microfone.track.stop).toHaveBeenCalled()
    expect(hook.result.current.estado).toBe('ocioso')
  })

  describe('interrompida pelo sistema (ligação, outro app)', () => {
    it('guarda o que foi gravado, solta o microfone e espera a escolha', async () => {
      const { microfone, onConcluir, hook, comecarAGravar, avancar } = setup()
      await comecarAGravar()
      await avancar(3000)

      await act(async () => microfone.track.encerrarPeloSistema())

      expect(hook.result.current.estado).toBe('interrompida')
      expect(onConcluir).not.toHaveBeenCalled()
      expect(microfone.track.stop).toHaveBeenCalled()
      expect(microfone.liberarTela).toHaveBeenCalled()
    })

    it('envia o que foi guardado ao concluir', async () => {
      const { microfone, onConcluir, hook, comecarAGravar, concluir, avancar } =
        setup()
      await comecarAGravar()
      await avancar(3000)
      await act(async () => microfone.track.encerrarPeloSistema())

      await concluir()

      expect(onConcluir).toHaveBeenCalledTimes(1)
      expect(hook.result.current.estado).toBe('ocioso')
    })

    it('descarta o que foi guardado ao cancelar', async () => {
      const { microfone, onConcluir, hook, comecarAGravar, avancar } = setup()
      await comecarAGravar()
      await avancar(3000)
      await act(async () => microfone.track.encerrarPeloSistema())

      await act(async () => hook.result.current.cancelar())

      expect(onConcluir).not.toHaveBeenCalled()
      expect(hook.result.current.estado).toBe('ocioso')
    })

    it('para e guarda quando o sistema só silencia o microfone, como o iPhone numa ligação', async () => {
      const { microfone, onConcluir, hook, comecarAGravar, avancar } = setup()
      await comecarAGravar()
      await avancar(3000)

      await act(async () => microfone.track.silenciarPeloSistema())

      expect(hook.result.current.estado).toBe('interrompida')
      expect(onConcluir).not.toHaveBeenCalled()
      expect(microfone.track.stop).toHaveBeenCalled()
    })

    it('para e guarda quando o microfone termina e o gravador não para sozinho', async () => {
      const { microfone, hook, comecarAGravar, avancar } = setup({
        gravadorParaComATrack: false,
      })
      await comecarAGravar()
      await avancar(3000)

      await act(async () => microfone.track.encerrarPeloSistema())

      expect(hook.result.current.estado).toBe('interrompida')
    })

    it('com menos de 1 segundo, descarta e avisa', async () => {
      const { microfone, hook, comecarAGravar, avancar } = setup()
      await comecarAGravar()
      await avancar(500)

      await act(async () => microfone.track.encerrarPeloSistema())

      expect(hook.result.current.estado).toBe('ocioso')
      expect(toast.error).toHaveBeenCalledWith('A gravação foi interrompida.')
    })
  })

  it('ignora o segundo toque em gravar e em enviar', async () => {
    const { microfone, onConcluir, hook, comecarAGravar, avancar } = setup()
    act(() => {
      hook.result.current.iniciar()
    })
    await comecarAGravar()
    await avancar(2000)

    await act(async () => {
      hook.result.current.concluir()
      hook.result.current.concluir()
    })

    expect(microfone.getUserMedia).toHaveBeenCalledTimes(1)
    expect(onConcluir).toHaveBeenCalledTimes(1)
  })

  describe('interromper', () => {
    it('para e guarda o que foi gravado, sem enviar', async () => {
      const { microfone, onConcluir, hook, comecarAGravar, avancar } = setup()
      await comecarAGravar()
      await avancar(3000)

      await act(async () => hook.result.current.interromper())

      expect(hook.result.current.estado).toBe('interrompida')
      expect(onConcluir).not.toHaveBeenCalled()
      expect(microfone.track.stop).toHaveBeenCalled()
    })

    it.each([
      ['interrompida pela tela', 'interromper'],
      ['com o microfone silenciado', 'mute'],
    ])(
      '%s, o limite de tempo que vence antes do fim não envia',
      async (_, como) => {
        const { microfone, onConcluir, hook, comecarAGravar, avancar } = setup()
        await comecarAGravar()
        await avancar(3000)

        // O `stop` só chega depois: o limite pode vencer nesse meio-tempo.
        act(() => {
          if (como === 'mute') microfone.track.silenciarPeloSistema()
          else hook.result.current.interromper()
          hook.result.current.concluir()
        })
        await act(async () => {})

        expect(onConcluir).not.toHaveBeenCalled()
        expect(hook.result.current.estado).toBe('interrompida')
      },
    )

    it('enquanto pede a permissão, desiste do pedido e solta o microfone que chegar', async () => {
      const { microfone, hook } = setup()
      act(() => {
        hook.result.current.iniciar()
      })

      act(() => hook.result.current.interromper())
      await act(async () => microfone.responderPermissao())

      expect(hook.result.current.estado).toBe('ocioso')
      expect(microfone.track.stop).toHaveBeenCalled()
    })
  })

  describe('ao desmontar', () => {
    it('gravando, para, solta microfone e tela e entrega o que gravou para guardar', async () => {
      const {
        microfone,
        onConcluir,
        onGuardar,
        hook,
        comecarAGravar,
        avancar,
      } = setup()
      await comecarAGravar()
      await avancar(2000)

      hook.unmount()
      await act(async () => {})

      expect(microfone.track.stop).toHaveBeenCalled()
      expect(microfone.liberarTela).toHaveBeenCalled()
      expect(onConcluir).not.toHaveBeenCalled()
      expect(onGuardar).toHaveBeenCalledWith(expect.any(File))
    })

    it('com a gravação interrompida, entrega o que foi guardado', async () => {
      const { microfone, onGuardar, hook, comecarAGravar, avancar } = setup()
      await comecarAGravar()
      await avancar(3000)
      await act(async () => microfone.track.encerrarPeloSistema())

      hook.unmount()

      expect(onGuardar).toHaveBeenCalledTimes(1)
    })

    it('com menos de 1 segundo gravado, descarta sem avisar', async () => {
      const { onGuardar, hook, comecarAGravar, avancar } = setup()
      await comecarAGravar()
      await avancar(500)

      hook.unmount()
      await act(async () => {})

      expect(onGuardar).not.toHaveBeenCalled()
      expect(toast.error).not.toHaveBeenCalled()
    })

    it('com o envio ainda esperando o fim da gravação, guarda em vez de enviar', async () => {
      const { onConcluir, onGuardar, hook, comecarAGravar, avancar } = setup()
      await comecarAGravar()
      await avancar(2000)

      act(() => {
        hook.result.current.concluir()
        hook.unmount()
      })
      await act(async () => {})

      expect(onConcluir).not.toHaveBeenCalled()
      expect(onGuardar).toHaveBeenCalledTimes(1)
    })

    it('sem gravação, não entrega nada', () => {
      const { onGuardar, hook } = setup()

      hook.unmount()

      expect(onGuardar).not.toHaveBeenCalled()
    })
  })

  it('grava normalmente onde não há como manter a tela acesa', async () => {
    const { onConcluir, comecarAGravar, concluir, avancar } = setup({
      comWakeLock: false,
    })
    await comecarAGravar()
    await avancar(2000)

    await concluir()

    expect(onConcluir).toHaveBeenCalledTimes(1)
  })

  it('avisa e solta o microfone quando o navegador não deixa começar a gravar', async () => {
    const { microfone, hook, comecarAGravar } = setup({
      falharAoComecar: true,
    })

    await comecarAGravar()

    expect(toast.error).toHaveBeenCalledWith('Não foi possível gravar o áudio.')
    expect(microfone.track.stop).toHaveBeenCalled()
    expect(microfone.pedirTelaAcesa).not.toHaveBeenCalled()
    expect(hook.result.current.estado).toBe('ocioso')
  })

  it('guarda o que foi gravado quando o gravador falha no meio, para enviar ou descartar', async () => {
    const { microfone, onConcluir, hook, comecarAGravar, avancar } = setup()
    await comecarAGravar()
    await avancar(3000)

    await act(async () => microfone.gravador()?.falhar())

    expect(hook.result.current.estado).toBe('interrompida')
    expect(microfone.track.stop).toHaveBeenCalled()
    expect(microfone.liberarTela).toHaveBeenCalled()
    expect(onConcluir).not.toHaveBeenCalled()
  })

  it('solta o microfone assim que o gravador falha, sem esperar o resto', async () => {
    const { microfone, comecarAGravar, avancar } = setup()
    await comecarAGravar()
    await avancar(3000)

    act(() => microfone.gravador()?.falhar())

    expect(microfone.track.stop).toHaveBeenCalled()
    await act(async () => {})
  })

  it('envia o que foi gravado quando a pessoa toca em enviar logo depois do erro', async () => {
    const { microfone, onConcluir, hook, comecarAGravar, avancar } = setup()
    await comecarAGravar()
    await avancar(3000)

    await act(async () => {
      microfone.gravador()?.falhar()
      hook.result.current.concluir()
    })
    // O prazo de espera do `stop` passa sem enviar de novo.
    await avancar(1000)

    expect(onConcluir).toHaveBeenCalledTimes(1)
  })

  it('sai da gravação quando o gravador falha e o navegador não dispara o stop', async () => {
    const { microfone, hook, comecarAGravar, avancar } = setup()
    await comecarAGravar()
    await avancar(3000)

    act(() => microfone.gravador()?.falharSemParar())
    await avancar(1000)

    expect(toast.error).toHaveBeenCalledWith('Não foi possível gravar o áudio.')
    expect(hook.result.current.estado).toBe('ocioso')
  })

  it('avisa e solta o microfone quando o gravador falha logo no começo', async () => {
    const { microfone, onConcluir, hook, comecarAGravar } = setup()
    await comecarAGravar()

    await act(async () => microfone.gravador()?.falhar())

    expect(toast.error).toHaveBeenCalledWith('Não foi possível gravar o áudio.')
    expect(microfone.track.stop).toHaveBeenCalled()
    expect(onConcluir).not.toHaveBeenCalled()
    expect(hook.result.current.estado).toBe('ocioso')
  })
})
