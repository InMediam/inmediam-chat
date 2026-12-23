import { describe, expect, it } from 'vitest'

import { splitTextoEmSegmentos } from '../utils/linkify'

describe('splitTextoEmSegmentos', () => {
  it('devolve um segmento de texto quando não há link', () => {
    expect(splitTextoEmSegmentos('Olá, tudo bem?')).toEqual([
      { tipo: 'texto', valor: 'Olá, tudo bem?' },
    ])
  })

  it('separa um link https no meio do texto', () => {
    expect(
      splitTextoEmSegmentos('veja https://exemplo.com/a?b=1 agora'),
    ).toEqual([
      { tipo: 'texto', valor: 'veja ' },
      {
        tipo: 'link',
        valor: 'https://exemplo.com/a?b=1',
        href: 'https://exemplo.com/a?b=1',
      },
      { tipo: 'texto', valor: ' agora' },
    ])
  })

  it('completa com https o link que começa com www.', () => {
    expect(splitTextoEmSegmentos('www.exemplo.com.br')).toEqual([
      {
        tipo: 'link',
        valor: 'www.exemplo.com.br',
        href: 'https://www.exemplo.com.br',
      },
    ])
  })

  it('separa vários links na mesma mensagem', () => {
    const segmentos = splitTextoEmSegmentos('http://a.com e https://b.com.br/x')

    expect(segmentos.filter((s) => s.tipo === 'link')).toEqual([
      { tipo: 'link', valor: 'http://a.com', href: 'http://a.com' },
      { tipo: 'link', valor: 'https://b.com.br/x', href: 'https://b.com.br/x' },
    ])
  })

  it('deixa a pontuação do fim da frase fora do link', () => {
    expect(splitTextoEmSegmentos('acesse https://exemplo.com.')).toEqual([
      { tipo: 'texto', valor: 'acesse ' },
      {
        tipo: 'link',
        valor: 'https://exemplo.com',
        href: 'https://exemplo.com',
      },
      { tipo: 'texto', valor: '.' },
    ])
    expect(splitTextoEmSegmentos('https://exemplo.com, ok')[0]).toEqual({
      tipo: 'link',
      valor: 'https://exemplo.com',
      href: 'https://exemplo.com',
    })
  })

  it('deixa fora do link o parêntese que fecha a frase', () => {
    expect(splitTextoEmSegmentos('(veja https://x.com)')).toEqual([
      { tipo: 'texto', valor: '(veja ' },
      { tipo: 'link', valor: 'https://x.com', href: 'https://x.com' },
      { tipo: 'texto', valor: ')' },
    ])
  })

  it('mantém no link o parêntese que faz parte da URL', () => {
    expect(
      splitTextoEmSegmentos('https://pt.wikipedia.org/wiki/Java_(linguagem)'),
    ).toEqual([
      {
        tipo: 'link',
        valor: 'https://pt.wikipedia.org/wiki/Java_(linguagem)',
        href: 'https://pt.wikipedia.org/wiki/Java_(linguagem)',
      },
    ])
  })

  it('tira do link a pontuação e os parênteses sem par misturados no fim', () => {
    expect(splitTextoEmSegmentos('(ver https://x.com/a_(b)).).')).toEqual([
      { tipo: 'texto', valor: '(ver ' },
      {
        tipo: 'link',
        valor: 'https://x.com/a_(b)',
        href: 'https://x.com/a_(b)',
      },
      { tipo: 'texto', valor: ').).' },
    ])
  })

  it('deixa fora do link as aspas, o apóstrofo e os colchetes que o envolvem', () => {
    const link = { tipo: 'link', valor: 'https://a.com', href: 'https://a.com' }

    expect(splitTextoEmSegmentos('“https://a.com”')).toEqual([
      { tipo: 'texto', valor: '“' },
      link,
      { tipo: 'texto', valor: '”' },
    ])
    expect(splitTextoEmSegmentos("'https://a.com'")[1]).toEqual(link)
    expect(splitTextoEmSegmentos('[https://a.com]')[1]).toEqual(link)
  })

  it('mantém no link os colchetes e o apóstrofo que fazem parte da URL', () => {
    expect(splitTextoEmSegmentos("https://a.com/x[1]/o'brien")).toEqual([
      {
        tipo: 'link',
        valor: "https://a.com/x[1]/o'brien",
        href: "https://a.com/x[1]/o'brien",
      },
    ])
  })

  it('deixa fora do link as reticências e o emoji colado no fim', () => {
    expect(splitTextoEmSegmentos('veja https://a.com…')[1]).toEqual({
      tipo: 'link',
      valor: 'https://a.com',
      href: 'https://a.com',
    })
    expect(splitTextoEmSegmentos('veja https://a.com👍')).toEqual([
      { tipo: 'texto', valor: 'veja ' },
      { tipo: 'link', valor: 'https://a.com', href: 'https://a.com' },
      { tipo: 'texto', valor: '👍' },
    ])
  })

  it.each(['🇧🇷', '1️⃣'])(
    'deixa fora do link o emoji %s colado no fim',
    (emoji) => {
      expect(splitTextoEmSegmentos(`https://a.com.br${emoji}`)).toEqual([
        { tipo: 'link', valor: 'https://a.com.br', href: 'https://a.com.br' },
        { tipo: 'texto', valor: emoji },
      ])
    },
  )

  it.each([
    'awww.legal',
    'ftp://www.foo.com',
    'eu@www.foo.com',
    'a.www.foo.com',
  ])('não reconhece www. no meio de %s', (texto) => {
    expect(splitTextoEmSegmentos(texto)).toEqual([
      { tipo: 'texto', valor: texto },
    ])
  })

  it.each(['(', '...', '-', ':'])(
    'reconhece www. logo depois de "%s"',
    (antes) => {
      expect(splitTextoEmSegmentos(`${antes}www.foo.com`)).toEqual([
        { tipo: 'texto', valor: antes },
        { tipo: 'link', valor: 'www.foo.com', href: 'https://www.foo.com' },
      ])
    },
  )

  it('mantém como texto o que não é http nem https', () => {
    expect(splitTextoEmSegmentos('javascript:alert(1)')).toEqual([
      { tipo: 'texto', valor: 'javascript:alert(1)' },
    ])
    expect(splitTextoEmSegmentos('data:text/html,oi')).toEqual([
      { tipo: 'texto', valor: 'data:text/html,oi' },
    ])
  })

  it('mantém como texto o endereço sem domínio', () => {
    expect(splitTextoEmSegmentos('https://.')).toEqual([
      { tipo: 'texto', valor: 'https://.' },
    ])
  })

  it('preserva as quebras de linha', () => {
    expect(splitTextoEmSegmentos('linha 1\nhttps://x.com\nlinha 3')).toEqual([
      { tipo: 'texto', valor: 'linha 1\n' },
      { tipo: 'link', valor: 'https://x.com', href: 'https://x.com' },
      { tipo: 'texto', valor: '\nlinha 3' },
    ])
  })

  it('reconhece o link escrito em maiúsculas', () => {
    expect(splitTextoEmSegmentos('HTTPS://EXEMPLO.COM')).toEqual([
      {
        tipo: 'link',
        valor: 'HTTPS://EXEMPLO.COM',
        href: 'HTTPS://EXEMPLO.COM',
      },
    ])
  })
})
