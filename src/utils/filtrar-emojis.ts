import type { CategoriaEmoji, EmojiItem } from '../components/message/emojis'

function normalizar(texto: string) {
  return texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
}

function combina(item: EmojiItem, busca: string) {
  return [item.nome, ...(item.palavras ?? [])].some((termo) =>
    normalizar(termo).includes(busca),
  )
}

// Busca por nome ou palavra-chave, sem diferenciar acentos nem maiúsculas.
export function filtrarEmojis(categorias: CategoriaEmoji[], busca: string) {
  const termo = normalizar(busca.trim())
  if (!termo) return categorias

  return categorias
    .map((categoria) => ({
      titulo: categoria.titulo,
      emojis: categoria.emojis.filter((item) => combina(item, termo)),
    }))
    .filter((categoria) => categoria.emojis.length > 0)
}
