import { describe, expect, it } from 'vitest'

import type { SegmentoTexto } from '../utils/linkify'
import { truncarSegmentos } from '../utils/truncar-segmentos'

function texto(valor: string): SegmentoTexto {
  return { tipo: 'texto', valor }
}

function link(valor: string): SegmentoTexto {
  return { tipo: 'link', valor, href: valor }
}

function linhas(quantidade: number) {
  return Array.from({ length: quantidade }, (_, i) => `linha ${i + 1}`).join(
    '\n',
  )
}

describe('truncarSegmentos', () => {
  it('não corta a mensagem com até 500 caracteres', () => {
    const segmentos = [texto('a'.repeat(500))]

    expect(truncarSegmentos(segmentos)).toEqual({
      segmentos,
      foiCortado: false,
    })
  })

  it('corta no último espaço antes dos 500 caracteres, sem partir palavra', () => {
    const resultado = truncarSegmentos([texto(`${'a'.repeat(495)} bcdefghij`)])

    expect(resultado).toEqual({
      segmentos: [texto('a'.repeat(495))],
      foiCortado: true,
    })
  })

  it('corta em 500 caracteres a palavra gigante sem espaço', () => {
    expect(truncarSegmentos([texto('a'.repeat(600))])).toEqual({
      segmentos: [texto('a'.repeat(500))],
      foiCortado: true,
    })
  })

  it('nunca parte um emoji no corte da palavra gigante', () => {
    // O 250º emoji ocuparia as posições 499 e 500: fica inteiro de fora.
    const resultado = truncarSegmentos([texto('a' + '😀'.repeat(300))])

    expect(resultado.segmentos).toEqual([texto('a' + '😀'.repeat(249))])
  })

  it('nunca parte um emoji composto no corte da palavra gigante', () => {
    // Cada família ocupa 8 posições: 62 cabem inteiras nos 500 caracteres.
    const familia = '👨‍👩‍👧'
    const resultado = truncarSegmentos([texto(familia.repeat(70))])

    expect(resultado.segmentos).toEqual([texto(familia.repeat(62))])
  })

  it('mostra só as 12 primeiras linhas da mensagem curta com muitas linhas', () => {
    expect(truncarSegmentos([texto(linhas(13))])).toEqual({
      segmentos: [texto(linhas(12))],
      foiCortado: true,
    })
  })

  it('não corta a mensagem com exatamente 12 linhas', () => {
    expect(truncarSegmentos([texto(linhas(12))]).foiCortado).toBe(false)
  })

  it('mantém os links que vêm antes do corte', () => {
    const resultado = truncarSegmentos([
      texto('veja '),
      link('https://exemplo.com'),
      texto(` ${'a'.repeat(600)}`),
    ])

    expect(resultado.segmentos.slice(0, 2)).toEqual([
      texto('veja '),
      link('https://exemplo.com'),
    ])
    expect(resultado.foiCortado).toBe(true)
  })

  it('nunca parte um link no meio', () => {
    const enderecoLongo = `https://exemplo.com/${'a'.repeat(600)}`

    expect(truncarSegmentos([link(enderecoLongo), texto(' fim')])).toEqual({
      segmentos: [link(enderecoLongo)],
      foiCortado: true,
    })
  })

  it('mantém inteiro o link longo que vem depois de um texto curto', () => {
    const enderecoLongo = `https://exemplo.com/${'a'.repeat(600)}`

    expect(
      truncarSegmentos([texto('veja '), link(enderecoLongo), texto(' fim')]),
    ).toEqual({
      segmentos: [texto('veja '), link(enderecoLongo)],
      foiCortado: true,
    })
  })

  it('não recua até um espaço distante quando a palavra é gigante', () => {
    expect(truncarSegmentos([texto(`Oi ${'a'.repeat(600)}`)])).toEqual({
      segmentos: [texto(`Oi ${'a'.repeat(497)}`)],
      foiCortado: true,
    })
  })

  it('não marca como cortada a mensagem que é só um link longo', () => {
    const enderecoLongo = `https://exemplo.com/${'a'.repeat(600)}`

    expect(truncarSegmentos([link(enderecoLongo)]).foiCortado).toBe(false)
  })
})
