import type { AxiosProgressEvent, AxiosRequestConfig } from 'axios'
import axios from 'axios'

import {
  EnvioParadoError,
  SemConexaoError,
  uploadArquivoParaSpaces,
} from '../api/upload-para-spaces'

vi.mock('axios', () => ({ default: { put: vi.fn() } }))

// Um envio que nunca termina sozinho: só o progresso e o cancelamento mexem nele.
function envioPendurado() {
  let config: AxiosRequestConfig = {}
  vi.mocked(axios.put).mockImplementation(
    (_url, _arquivo, recebida?: AxiosRequestConfig) => {
      config = recebida ?? {}
      return new Promise((_resolve, reject) => {
        ;(config.signal as AbortSignal).addEventListener('abort', () =>
          reject(new Error('cancelado')),
        )
      })
    },
  )
  return {
    progredir: () =>
      config.onUploadProgress?.({ loaded: 1, total: 10 } as AxiosProgressEvent),
    terminarDeMandar: () =>
      config.onUploadProgress?.({
        loaded: 10,
        total: 10,
      } as AxiosProgressEvent),
  }
}

describe('uploadArquivoParaSpaces', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('desiste do envio que passa 30 s sem progresso, contando do último progresso', async () => {
    const envio = envioPendurado()
    const resultado = uploadArquivoParaSpaces(
      'https://storage.test/put',
      new File(['x'], 'video.mp4', { type: 'video/mp4' }),
    )
    let terminou = false
    resultado.catch(() => {}).finally(() => (terminou = true))

    await vi.advanceTimersByTimeAsync(20_000)
    envio.progredir()
    await vi.advanceTimersByTimeAsync(20_000)
    expect(terminou).toBe(false)

    await vi.advanceTimersByTimeAsync(10_000)
    await expect(resultado).rejects.toBeInstanceOf(EnvioParadoError)
  })

  it('depois do último byte, espera a resposta do storage por até 2 min', async () => {
    const envio = envioPendurado()
    const resultado = uploadArquivoParaSpaces(
      'https://storage.test/put',
      new File(['x'], 'video.mp4', { type: 'video/mp4' }),
    )
    let terminou = false
    resultado.catch(() => {}).finally(() => (terminou = true))

    envio.terminarDeMandar()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(terminou).toBe(false)

    await vi.advanceTimersByTimeAsync(60_000)
    await expect(resultado).rejects.toBeInstanceOf(EnvioParadoError)
  })

  it('interrompe na hora quando a conexão cai', async () => {
    envioPendurado()
    const resultado = uploadArquivoParaSpaces(
      'https://storage.test/put',
      new File(['x'], 'video.mp4', { type: 'video/mp4' }),
    )

    window.dispatchEvent(new Event('offline'))

    await expect(resultado).rejects.toBeInstanceOf(SemConexaoError)
  })
})
