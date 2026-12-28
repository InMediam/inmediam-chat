import { describe, expect, it } from 'vitest'

import { ANEXO_TIPO, getAnexoTipo } from '../entities/tipo-anexo'

describe('getAnexoTipo', () => {
  it.each([
    ['image/png', ANEXO_TIPO.IMAGEM],
    ['image/jpeg', ANEXO_TIPO.IMAGEM],
    ['video/mp4', ANEXO_TIPO.VIDEO],
    ['video/quicktime', ANEXO_TIPO.VIDEO],
    ['audio/mp4', ANEXO_TIPO.AUDIO],
    ['audio/webm', ANEXO_TIPO.AUDIO],
    ['application/pdf', ANEXO_TIPO.DOCUMENTO],
    [
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      ANEXO_TIPO.DOCUMENTO,
    ],
  ])('classifica %s como %s', (mime, tipo) => {
    expect(getAnexoTipo(mime)).toBe(tipo)
  })

  it('ignora o codec que alguns navegadores acrescentam ao tipo', () => {
    expect(getAnexoTipo('audio/webm;codecs=opus')).toBe(ANEXO_TIPO.AUDIO)
  })

  it('trata tipo vazio ou desconhecido como documento', () => {
    expect(getAnexoTipo('')).toBe(ANEXO_TIPO.DOCUMENTO)
    expect(getAnexoTipo('imagem/png')).toBe(ANEXO_TIPO.DOCUMENTO)
    expect(getAnexoTipo('constructor/x')).toBe(ANEXO_TIPO.DOCUMENTO)
  })

  it('exige a barra: só a família, sem subtipo, é documento', () => {
    expect(getAnexoTipo('image')).toBe(ANEXO_TIPO.DOCUMENTO)
    expect(getAnexoTipo('audio')).toBe(ANEXO_TIPO.DOCUMENTO)
    expect(getAnexoTipo('/png')).toBe(ANEXO_TIPO.DOCUMENTO)
  })
})
