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

  it('com vídeo, aceita vídeo até 100 MB e mantém os 20 MB dos outros tipos', () => {
    const { result } = renderHook(() =>
      useChamadoAnexos({ aceitarVideo: true }),
    )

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
    const { result } = renderHook(() =>
      useChamadoAnexos({ aceitarVideo: true }),
    )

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

  it('separa os tipos de vídeo na lista do que é aceito', () => {
    const erro = vi.spyOn(toast, 'error')
    const { result } = renderHook(() =>
      useChamadoAnexos({ aceitarVideo: true }),
    )

    act(() => result.current.addFiles([arquivo('planilha.csv', 'text/csv')]))

    expect(erro).toHaveBeenCalledWith(
      'Tipo não suportado: planilha.csv. Use PNG, JPG, PDF, DOC ou DOCX, ou vídeo MP4, WEBM ou MOV.',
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
    const { result } = renderHook(() =>
      useChamadoAnexos({ aceitarVideo: true }),
    )

    act(() => result.current.addFiles([arquivo('visita.mp4', 'video/mp4')]))

    expect(result.current.previews[0].previewUrl).toBe('blob:previa')
  })

  it('sem vídeo, recusa o vídeo, como na abertura do chamado', () => {
    const { result } = renderHook(() => useChamadoAnexos())

    act(() => result.current.addFiles([arquivo('visita.mp4', 'video/mp4')]))

    expect(result.current.previews).toEqual([])
  })
})
