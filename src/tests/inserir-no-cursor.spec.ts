import { describe, expect, it } from 'vitest'

import { inserirNoCursor } from '../utils/inserir-no-cursor'

describe('inserirNoCursor', () => {
  it('insere no fim quando o cursor está no fim', () => {
    expect(
      inserirNoCursor({ texto: 'Olá', inicio: 3, fim: 3, inserir: '👍' }),
    ).toEqual({ texto: 'Olá👍', cursor: 5 })
  })

  it('insere no meio, onde está o cursor', () => {
    expect(
      inserirNoCursor({ texto: 'Olá mundo', inicio: 4, fim: 4, inserir: '😊' }),
    ).toEqual({ texto: 'Olá 😊mundo', cursor: 6 })
  })

  it('substitui o trecho selecionado', () => {
    expect(
      inserirNoCursor({ texto: 'Olá mundo', inicio: 4, fim: 9, inserir: '🏠' }),
    ).toEqual({ texto: 'Olá 🏠', cursor: 6 })
  })

  it('posiciona o cursor depois de emojis com vários caracteres', () => {
    const coracao = '❤️'
    const joinhaComTom = '👍🏽'

    expect(
      inserirNoCursor({ texto: '', inicio: 0, fim: 0, inserir: coracao })
        .cursor,
    ).toBe(coracao.length)
    expect(
      inserirNoCursor({ texto: '', inicio: 0, fim: 0, inserir: joinhaComTom })
        .cursor,
    ).toBe(joinhaComTom.length)
  })
})
