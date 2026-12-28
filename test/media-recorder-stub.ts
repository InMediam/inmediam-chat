import { vi } from 'vitest'

/**
 * Track do microfone. `encerrarPeloSistema` imita uma ligação ou outro app
 * pegando o microfone: a track termina sem ninguém chamar `stop`.
 * `silenciarPeloSistema` imita o iPhone numa ligação: a track só fica muda, e
 * o gravador continua gravando silêncio.
 */
export class TrackFalsa extends EventTarget {
  readonly kind = 'audio'
  readonly stop = vi.fn()

  encerrarPeloSistema() {
    this.dispatchEvent(new Event('ended'))
  }

  silenciarPeloSistema() {
    this.dispatchEvent(new Event('mute'))
  }
}

/**
 * Como o real: o `stop` é assíncrono (o último pedaço de áudio e o evento
 * `stop` chegam depois), chamar `stop` com a gravação parada lança
 * `InvalidStateError`, e a track encerrada pelo sistema também para a gravação.
 */
export class MediaRecorderFalso extends EventTarget {
  static suportados: string[] = []
  static ultimo: MediaRecorderFalso | null = null
  // Imita o navegador recusando a gravação mesmo com o microfone liberado.
  static falharAoComecar = false
  // Imita um navegador que não para a gravação quando a track termina.
  static paraComATrack = true

  static isTypeSupported(tipo: string) {
    return MediaRecorderFalso.suportados.includes(tipo)
  }

  state: RecordingState = 'inactive'
  readonly options: MediaRecorderOptions | undefined

  constructor(
    stream: { getTracks: () => TrackFalsa[] },
    options?: MediaRecorderOptions,
  ) {
    super()
    this.options = options
    MediaRecorderFalso.ultimo = this
    stream.getTracks().forEach((track) =>
      track.addEventListener('ended', () => {
        if (MediaRecorderFalso.paraComATrack && this.state !== 'inactive') {
          this.stop()
        }
      }),
    )
  }

  start() {
    if (MediaRecorderFalso.falharAoComecar) {
      throw new DOMException('Não foi possível gravar.', 'NotSupportedError')
    }
    this.state = 'recording'
  }

  stop() {
    if (this.state === 'inactive') {
      throw new DOMException('O gravador já está parado.', 'InvalidStateError')
    }
    this.state = 'inactive'
    this.entregarOQueGravou()
  }

  private entregarOQueGravou() {
    queueMicrotask(() => {
      const evento = new Event('dataavailable') as Event & { data: Blob }
      evento.data = new Blob(['audio'], { type: this.options?.mimeType })
      this.dispatchEvent(evento)
      this.dispatchEvent(new Event('stop'))
    })
  }

  // Como manda a especificação: depois do erro, o navegador ainda entrega o
  // que foi gravado e dispara o `stop`.
  falhar() {
    this.state = 'inactive'
    this.dispatchEvent(new Event('error'))
    this.entregarOQueGravou()
  }

  // Fora da especificação: o erro chega e o `stop` nunca vem.
  falharSemParar() {
    this.state = 'inactive'
    this.dispatchEvent(new Event('error'))
  }
}

interface MicrofoneFalsoOptions {
  suportados?: string[]
  erro?: string
  comWakeLock?: boolean
  falharAoComecar?: boolean
  gravadorParaComATrack?: boolean
}

export function instalarMicrofoneFalso({
  suportados = ['audio/webm;codecs=opus'],
  erro,
  comWakeLock = true,
  falharAoComecar = false,
  gravadorParaComATrack = true,
}: MicrofoneFalsoOptions = {}) {
  const track = new TrackFalsa()
  const liberarTela = vi.fn().mockResolvedValue(undefined)
  const pedirTelaAcesa = vi.fn().mockResolvedValue({ release: liberarTela })

  let permitir: () => void = () => {}
  const getUserMedia = vi.fn(
    () =>
      new Promise((resolve, reject) => {
        permitir = () =>
          erro
            ? reject(new DOMException('', erro))
            : resolve({ getTracks: () => [track] })
      }),
  )

  MediaRecorderFalso.suportados = suportados
  MediaRecorderFalso.ultimo = null
  MediaRecorderFalso.falharAoComecar = falharAoComecar
  MediaRecorderFalso.paraComATrack = gravadorParaComATrack
  vi.stubGlobal('MediaRecorder', MediaRecorderFalso)
  vi.stubGlobal('isSecureContext', true)
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia },
  })
  Object.defineProperty(navigator, 'wakeLock', {
    configurable: true,
    value: comWakeLock ? { request: pedirTelaAcesa } : undefined,
  })

  function desinstalar() {
    vi.unstubAllGlobals()
    Reflect.deleteProperty(navigator, 'mediaDevices')
    Reflect.deleteProperty(navigator, 'wakeLock')
  }

  return {
    track,
    getUserMedia,
    pedirTelaAcesa,
    liberarTela,
    // A pessoa responde ao pedido de permissão do navegador.
    responderPermissao: () => permitir(),
    gravador: () => MediaRecorderFalso.ultimo,
    desinstalar,
  }
}
