import { act, renderHook } from '@testing-library/react'
import { toast } from 'sonner'

import { useChamadoAnexos } from '../hooks/use-chamado-anexos'

const MB = 1024 * 1024

function arquivo(nome: string, tipo: string, bytes = 1) {
  const file = new File(['x'], nome, { type: tipo })
  Object.defineProperty(file, 'size', { value: bytes })
  return file
}

describe('useChamadoAnexos', () => {
  beforeEach(() => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:previa')
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
  })
  afterEach(() => vi.restoreAllMocks())

  it('aceita vídeo até 100 MB e mantém os 20 MB dos outros tipos', () => {
    const { result } = renderHook(() => useChamadoAnexos())

    act(() =>
      result.current.addFiles([
        arquivo('visita.mp4', 'video/mp4', 100 * MB),
        arquivo('grande.mov', 'video/quicktime', 100 * MB + 1),
        arquivo('foto.png', 'image/png', 20 * MB + 1),
      ]),
    )

    expect(result.current.previews.map((p) => p.file.name)).toEqual([
      'visita.mp4',
    ])
  })

  it('avisa o limite da foto e o do vídeo em separado', () => {
    const erro = vi.spyOn(toast, 'error')
    const { result } = renderHook(() => useChamadoAnexos())

    act(() =>
      result.current.addFiles([
        arquivo('foto.png', 'image/png', 20 * MB + 1),
        arquivo('visita.mp4', 'video/mp4', 100 * MB + 1),
      ]),
    )

    expect(erro.mock.calls).toEqual([
      ['Arquivo(s) muito grande(s): foto.png. Máximo: 20MB.'],
      ['Vídeo(s) muito grande(s): visita.mp4. Máximo: 100MB.'],
    ])
  })

  it('diz os formatos aceitos quando o tipo não serve', () => {
    const erro = vi.spyOn(toast, 'error')
    const { result } = renderHook(() => useChamadoAnexos())

    act(() => result.current.addFiles([arquivo('planilha.csv', 'text/csv')]))

    expect(erro).toHaveBeenCalledWith(
      'Tipo não suportado: planilha.csv. Use imagem (PNG, JPG), documento (PDF, DOC, DOCX), áudio (MP3, WAV, OGG, M4A, AAC, FLAC) ou vídeo (MP4, WEBM, MOV).',
    )
  })

  it('não cria prévia para o que passa do limite de anexos', () => {
    const { result } = renderHook(() => useChamadoAnexos())

    act(() =>
      result.current.addFiles(
        ['a', 'b', 'c', 'd', 'e'].map((nome) =>
          arquivo(`${nome}.png`, 'image/png'),
        ),
      ),
    )

    expect(URL.createObjectURL).toHaveBeenCalledTimes(4)
  })

  it('recusa o arquivo vazio', () => {
    const erro = vi.spyOn(toast, 'error')
    const { result } = renderHook(() => useChamadoAnexos())

    act(() => result.current.addFiles([arquivo('vazio.png', 'image/png', 0)]))

    expect(result.current.previews).toEqual([])
    expect(erro).toHaveBeenCalledWith(
      'Arquivo(s) vazio(s): vazio.png. Escolha outro arquivo.',
    )
  })

  it('explica o limite de anexos por mensagem', () => {
    const aviso = vi.spyOn(toast, 'warning')
    const { result } = renderHook(() => useChamadoAnexos())

    act(() =>
      result.current.addFiles(
        ['a', 'b', 'c', 'd', 'e'].map((nome) =>
          arquivo(`${nome}.png`, 'image/png'),
        ),
      ),
    )

    expect(aviso).toHaveBeenCalledWith(
      'São permitidos até 4 anexos por mensagem. Ficaram só os 4 primeiros.',
    )
  })

  it('cria a prévia local do vídeo', () => {
    const { result } = renderHook(() => useChamadoAnexos())

    act(() => result.current.addFiles([arquivo('visita.mp4', 'video/mp4')]))

    expect(result.current.previews[0].previewUrl).toBe('blob:previa')
  })

  // O mesmo arquivo chega com nomes de tipo diferentes conforme o navegador, e
  // a API só conhece um deles.
  it.each([
    ['nota.mp3', 'audio/mpeg', 'audio/mpeg'],
    ['nota.ogg', 'audio/ogg', 'audio/ogg'],
    ['nota.m4a', 'audio/x-m4a', 'audio/mp4'],
    ['nota.wav', 'audio/x-wav', 'audio/wav'],
    ['nota.aac', 'audio/vnd.dlna.adts', 'audio/aac'],
    ['nota.flac', 'audio/x-flac', 'audio/flac'],
  ])('aceita o áudio %s (%s) como %s', (nome, tipo, esperado) => {
    const { result } = renderHook(() => useChamadoAnexos())

    act(() => result.current.addFiles([arquivo(nome, tipo)]))

    const [previa] = result.current.previews
    expect([previa.file.name, previa.file.type]).toEqual([nome, esperado])
  })

  it('recusa o áudio acima de 20 MB', () => {
    const { result } = renderHook(() => useChamadoAnexos())

    act(() =>
      result.current.addFiles([arquivo('nota.mp3', 'audio/mpeg', 20 * MB + 1)]),
    )

    expect(result.current.previews).toEqual([])
  })
})
