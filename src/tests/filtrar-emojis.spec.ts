import { describe, expect, it } from 'vitest'

import type { CategoriaEmoji } from '../components/message/emojis'
import { filtrarEmojis } from '../utils/filtrar-emojis'

const categorias: CategoriaEmoji[] = [
  {
    titulo: 'Gestos',
    emojis: [
      { emoji: '👍', nome: 'joinha', palavras: ['ok', 'positivo'] },
      { emoji: '🙏', nome: 'mãos juntas', palavras: ['obrigado'] },
    ],
  },
  {
    titulo: 'Casa',
    emojis: [
      { emoji: '🏠', nome: 'casa', palavras: ['imóvel'] },
      { emoji: '💧', nome: "gota d'água", palavras: ['vazamento'] },
    ],
  },
]

describe('filtrarEmojis', () => {
  it('devolve todas as categorias quando a busca está vazia', () => {
    expect(filtrarEmojis(categorias, '   ')).toBe(categorias)
  })

  it('encontra pelo nome e pelas palavras-chave', () => {
    expect(filtrarEmojis(categorias, 'vazamento')).toEqual([
      { titulo: 'Casa', emojis: [categorias[1].emojis[1]] },
    ])
    expect(filtrarEmojis(categorias, 'joinha')[0].emojis).toEqual([
      categorias[0].emojis[0],
    ])
  })

  it('ignora acentos e maiúsculas, nos dois sentidos', () => {
    expect(filtrarEmojis(categorias, 'MAOS')[0].emojis[0].emoji).toBe('🙏')
    expect(filtrarEmojis(categorias, 'imovel')[0].emojis[0].emoji).toBe('🏠')
    expect(filtrarEmojis(categorias, 'Água')[0].emojis[0].emoji).toBe('💧')
  })

  it('encontra por parte da palavra', () => {
    expect(filtrarEmojis(categorias, 'obri')[0].emojis[0].emoji).toBe('🙏')
  })

  it('tira as categorias sem nenhum resultado', () => {
    expect(filtrarEmojis(categorias, 'casa').map((c) => c.titulo)).toEqual([
      'Casa',
    ])
    expect(filtrarEmojis(categorias, 'xyz')).toEqual([])
  })
})
