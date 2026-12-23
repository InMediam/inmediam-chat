import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, onTestFinished, vi } from 'vitest'

import { useMidiaDoAnexo } from '../hooks/use-midia-do-anexo'
import {
  pausarMidiaTocando,
  useUmaMidiaPorVez,
} from '../hooks/use-uma-midia-por-vez'

const URL_INICIAL = 'https://storage.test/audio.webm?assinatura=1'
const URL_RENOVADA = 'https://storage.test/audio.webm?assinatura=2'

function definirDuracao(audio: HTMLAudioElement, duracao: number) {
  Object.defineProperty(audio, 'duration', {
    configurable: true,
    get: () => duracao,
  })
}

function disparar(audio: HTMLAudioElement, evento: string) {
  act(() => {
    audio.dispatchEvent(new Event(evento))
  })
}

function setup({
  renovarUrl = vi.fn().mockResolvedValue(URL_RENOVADA),
}: { renovarUrl?: () => Promise<string | undefined> } = {}) {
  const audio = document.createElement('audio')

  const hook = renderHook(
    ({ url }: { url: string | undefined }) =>
      useMidiaDoAnexo({ midia: audio, url, renovarUrl }),
    { initialProps: { url: URL_INICIAL } },
  )

  // O componente põe o src devolvido no <audio>; aqui isso é feito à mão. Com
  // um src novo, o navegador recomeça do zero, o que o happy-dom não faz.
  function sincronizarSrc() {
    const src = hook.result.current.src
    if (!src || src === audio.getAttribute('src')) return

    audio.setAttribute('src', src)
    audio.currentTime = 0
  }
  sincronizarSrc()

  async function falharCarregamento() {
    act(() => {
      audio.dispatchEvent(new Event('error'))
    })
    await act(async () => {})
    sincronizarSrc()
  }

  return { audio, hook, renovarUrl, falharCarregamento }
}

describe('useMidiaDoAnexo', () => {
  it('ainda sem URL, não define o src', () => {
    const { result } = renderHook(() =>
      useMidiaDoAnexo({
        midia: document.createElement('audio'),
        url: undefined,
        renovarUrl: vi.fn(),
      }),
    )

    expect(result.current.src).toBeUndefined()
  })

  it('segura a URL que está tocando quando outra chega em segundo plano', () => {
    const { hook } = setup()

    hook.rerender({ url: URL_RENOVADA })

    expect(hook.result.current.src).toBe(URL_INICIAL)
  })

  it('força o cálculo da duração Infinity só quando a pessoa toca', () => {
    const { audio } = setup()
    const play = vi.spyOn(audio, 'play').mockResolvedValue()

    definirDuracao(audio, Infinity)
    disparar(audio, 'loadedmetadata')
    // Pular para o fim baixaria o arquivo inteiro de cada áudio na tela.
    expect(audio.currentTime).toBe(0)

    disparar(audio, 'play')
    expect(audio.currentTime).toBe(Number.MAX_SAFE_INTEGER)

    definirDuracao(audio, 12)
    disparar(audio, 'durationchange')
    expect(audio.currentTime).toBe(0)
    expect(play).toHaveBeenCalled()
  })

  it('não força o cálculo quando o navegador já achou a duração', () => {
    const { audio } = setup()
    definirDuracao(audio, Infinity)
    disparar(audio, 'loadedmetadata')

    definirDuracao(audio, 12)
    disparar(audio, 'durationchange')
    disparar(audio, 'play')

    expect(audio.currentTime).toBe(0)
  })

  it('não toca de novo o áudio pausado enquanto a duração era corrigida', () => {
    const { audio } = setup()
    const play = vi.spyOn(audio, 'play').mockResolvedValue()
    definirDuracao(audio, Infinity)
    disparar(audio, 'loadedmetadata')
    disparar(audio, 'play')

    // Pausado pela pessoa, ou por outro áudio que começou a tocar.
    disparar(audio, 'pause')
    definirDuracao(audio, 12)
    disparar(audio, 'durationchange')

    expect(play).not.toHaveBeenCalled()
  })

  it('volta a tocar depois da pausa que o salto até o fim causa', () => {
    const { audio } = setup()
    const play = vi.spyOn(audio, 'play').mockResolvedValue()
    definirDuracao(audio, Infinity)
    disparar(audio, 'loadedmetadata')
    disparar(audio, 'play')

    Object.defineProperty(audio, 'ended', { configurable: true, value: true })
    disparar(audio, 'pause')
    definirDuracao(audio, 12)
    disparar(audio, 'durationchange')

    expect(play).toHaveBeenCalled()
  })

  it('corrige na hora quando os metadados chegam com o áudio já tocando', () => {
    const { audio } = setup()
    Object.defineProperty(audio, 'paused', { configurable: true, value: false })

    definirDuracao(audio, Infinity)
    disparar(audio, 'loadedmetadata')

    expect(audio.currentTime).toBe(Number.MAX_SAFE_INTEGER)
  })

  it('não mexe na posição quando a duração já vem certa', () => {
    const { audio } = setup()

    definirDuracao(audio, 12)
    disparar(audio, 'loadedmetadata')

    expect(audio.currentTime).toBe(0)
  })

  it('renova a URL que expirou e retoma do mesmo ponto, tocando', async () => {
    const { audio, hook, renovarUrl, falharCarregamento } = setup()
    definirDuracao(audio, 60)
    disparar(audio, 'loadedmetadata')
    await audio.play()
    audio.currentTime = 42
    const play = vi.spyOn(audio, 'play')

    await falharCarregamento()

    expect(renovarUrl).toHaveBeenCalledTimes(1)
    expect(hook.result.current.src).toBe(URL_RENOVADA)

    disparar(audio, 'loadedmetadata')
    expect(audio.currentTime).toBe(42)
    expect(play).toHaveBeenCalled()
    expect(hook.result.current.falhou).toBe(false)
  })

  describe('com a URL renovada no meio da reprodução', () => {
    async function renovarTocando() {
      const contexto = setup()
      definirDuracao(contexto.audio, 60)
      disparar(contexto.audio, 'loadedmetadata')
      Object.defineProperty(contexto.audio, 'paused', {
        configurable: true,
        value: false,
      })
      disparar(contexto.audio, 'play')
      await contexto.falharCarregamento()
      const play = vi.spyOn(contexto.audio, 'play').mockResolvedValue()
      return { ...contexto, play }
    }

    it('não volta a tocar se outro áudio começou durante a renovação', async () => {
      const { audio, play } = await renovarTocando()
      const outro = document.createElement('audio')
      vi.spyOn(outro, 'pause').mockImplementation(() => {})
      renderHook(() => useUmaMidiaPorVez(outro))

      disparar(outro, 'play')
      disparar(audio, 'loadedmetadata')

      expect(play).not.toHaveBeenCalled()
    })

    it('não volta a tocar se a gravação começou durante a renovação', async () => {
      const { audio, play } = await renovarTocando()

      act(() => pausarMidiaTocando())
      disparar(audio, 'loadedmetadata')

      expect(play).not.toHaveBeenCalled()
    })
  })

  it('retoma do mesmo ponto sem tocar quando estava pausado', async () => {
    const { audio, falharCarregamento } = setup()
    definirDuracao(audio, 60)
    disparar(audio, 'loadedmetadata')
    audio.currentTime = 15
    const play = vi.spyOn(audio, 'play')

    await falharCarregamento()
    disparar(audio, 'loadedmetadata')

    expect(audio.currentTime).toBe(15)
    expect(play).not.toHaveBeenCalled()
  })

  it('retoma do começo quando a URL expira no meio da correção da duração', async () => {
    const { audio, falharCarregamento } = setup()
    const play = vi.spyOn(audio, 'play').mockResolvedValue()
    definirDuracao(audio, Infinity)
    disparar(audio, 'loadedmetadata')
    disparar(audio, 'play')

    await falharCarregamento()
    definirDuracao(audio, 12)
    disparar(audio, 'loadedmetadata')

    expect(audio.currentTime).toBe(0)
    expect(play).toHaveBeenCalled()
  })

  it('desiste quando a URL renovada também falha, sem tentar de novo', async () => {
    const { hook, renovarUrl, falharCarregamento } = setup()

    await falharCarregamento()
    await falharCarregamento()

    expect(renovarUrl).toHaveBeenCalledTimes(1)
    expect(hook.result.current.falhou).toBe(true)
    // A URL renovada é nova: dá para baixar, mesmo sem o navegador tocar.
    expect(hook.result.current.urlParaBaixar).toBe(URL_RENOVADA)
  })

  it('corrige a duração Infinity da URL renovada voltando à posição de antes', async () => {
    const { audio, falharCarregamento } = setup()
    definirDuracao(audio, 60)
    disparar(audio, 'loadedmetadata')
    audio.currentTime = 42

    await falharCarregamento()
    definirDuracao(audio, Infinity)
    disparar(audio, 'loadedmetadata')
    definirDuracao(audio, 60)
    disparar(audio, 'durationchange')

    expect(audio.currentTime).toBe(42)
  })

  it('escuta o player que só aparece depois da primeira renderização', async () => {
    const renovarUrl = vi.fn().mockResolvedValue(URL_RENOVADA)
    const audio = document.createElement('audio')
    const hook = renderHook(
      ({ elemento }: { elemento: HTMLAudioElement | null }) =>
        useMidiaDoAnexo({ midia: elemento, url: URL_INICIAL, renovarUrl }),
      { initialProps: { elemento: null as HTMLAudioElement | null } },
    )

    hook.rerender({ elemento: audio })
    act(() => {
      audio.dispatchEvent(new Event('error'))
    })
    await act(async () => {})

    expect(renovarUrl).toHaveBeenCalledTimes(1)
  })

  it('volta a renovar quando a URL expira de novo, minutos depois', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    onTestFinished(() => {
      vi.useRealTimers()
    })
    const renovarUrl = vi
      .fn()
      .mockResolvedValueOnce(URL_RENOVADA)
      .mockResolvedValueOnce('https://storage.test/audio.webm?assinatura=3')
    const { audio, hook, falharCarregamento } = setup({ renovarUrl })
    definirDuracao(audio, 60)

    await falharCarregamento()
    disparar(audio, 'loadedmetadata')
    vi.setSystemTime(Date.now() + 9 * 60 * 1000)
    await falharCarregamento()

    expect(renovarUrl).toHaveBeenCalledTimes(2)
    expect(hook.result.current.falhou).toBe(false)
  })

  it('desiste quando o erro volta logo depois de carregar, sem renovar sem parar', async () => {
    const { audio, hook, renovarUrl, falharCarregamento } = setup()
    definirDuracao(audio, 60)

    await falharCarregamento()
    disparar(audio, 'loadedmetadata')
    await falharCarregamento()

    expect(renovarUrl).toHaveBeenCalledTimes(1)
    expect(hook.result.current.falhou).toBe(true)
  })

  it.each([
    ['devolve a mesma URL', () => Promise.resolve(URL_INICIAL)],
    ['não devolve URL', () => Promise.resolve(undefined)],
    ['falha', () => Promise.reject(new Error('rede'))],
  ])('desiste quando a renovação %s', async (_, renovacao) => {
    const { hook, falharCarregamento } = setup({
      renovarUrl: vi.fn(renovacao),
    })

    await falharCarregamento()

    expect(hook.result.current.falhou).toBe(true)
    // A URL que sobrou é a que acabou de falhar: não oferece baixar.
    expect(hook.result.current.urlParaBaixar).toBeUndefined()
  })
})
