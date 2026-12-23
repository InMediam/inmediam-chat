import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  escolherFormatoDeAudio,
  gravacaoDeAudioDisponivel,
} from '../utils/formato-de-audio'

function simularNavegador({
  suporta = [] as string[],
  temMediaRecorder = true,
  temMicrofone = true,
  seguro = true,
} = {}) {
  vi.stubGlobal(
    'MediaRecorder',
    temMediaRecorder
      ? { isTypeSupported: (tipo: string) => suporta.includes(tipo) }
      : undefined,
  )
  vi.stubGlobal('isSecureContext', seguro)
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: temMicrofone ? { getUserMedia: vi.fn() } : undefined,
  })
}

afterEach(() => {
  vi.unstubAllGlobals()
  Reflect.deleteProperty(navigator, 'mediaDevices')
})

describe('escolherFormatoDeAudio', () => {
  it('prefere AAC em MP4, que toca em todos os navegadores', () => {
    simularNavegador({
      suporta: ['audio/webm;codecs=opus', 'audio/mp4;codecs=mp4a.40.2'],
    })

    expect(escolherFormatoDeAudio()).toEqual({
      mimeGravacao: 'audio/mp4;codecs=mp4a.40.2',
      mimeBase: 'audio/mp4',
      extensao: 'm4a',
    })
  })

  it.each([
    ['audio/mp4', 'audio/mp4', 'm4a'],
    ['audio/webm;codecs=opus', 'audio/webm', 'webm'],
    ['audio/ogg;codecs=opus', 'audio/ogg', 'ogg'],
  ])(
    'usa %s quando é o que o navegador grava, enviando o tipo sem codec',
    (mimeGravacao, mimeBase, extensao) => {
      simularNavegador({ suporta: [mimeGravacao] })

      expect(escolherFormatoDeAudio()).toEqual({
        mimeGravacao,
        mimeBase,
        extensao,
      })
    },
  )

  it('não escolhe nada quando o navegador não grava nenhum formato aceito', () => {
    simularNavegador({ suporta: ['audio/wav'] })

    expect(escolherFormatoDeAudio()).toBeNull()
  })

  it('não escolhe nada sem MediaRecorder', () => {
    simularNavegador({ temMediaRecorder: false })

    expect(escolherFormatoDeAudio()).toBeNull()
  })
})

describe('gravacaoDeAudioDisponivel', () => {
  it('está disponível com HTTPS, microfone e um formato aceito', () => {
    simularNavegador({ suporta: ['audio/webm;codecs=opus'] })

    expect(gravacaoDeAudioDisponivel()).toBe(true)
  })

  it.each([
    ['sem HTTPS', { seguro: false }],
    ['sem acesso a microfone', { temMicrofone: false }],
    ['sem MediaRecorder', { temMediaRecorder: false }],
    ['sem formato aceito', { suporta: ['audio/wav'] }],
  ])('não está disponível %s', (_, opcoes) => {
    simularNavegador({ suporta: ['audio/webm;codecs=opus'], ...opcoes })

    expect(gravacaoDeAudioDisponivel()).toBe(false)
  })
})
