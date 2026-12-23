import type { SegmentoTexto } from './linkify'

const LIMITE_CARACTERES_MENSAGEM = 500
const LIMITE_QUEBRAS_MENSAGEM = 12
const RECUO_MAXIMO_ATE_ESPACO = 50

interface TextoTruncado {
  segmentos: SegmentoTexto[]
  foiCortado: boolean
}

function posicaoDaQuebra(texto: string, numero: number) {
  let posicao = -1
  for (let encontradas = 0; encontradas < numero; encontradas++) {
    posicao = texto.indexOf('\n', posicao + 1)
    if (posicao === -1) return -1
  }
  return posicao
}

function fimDoLinkEm(segmentos: SegmentoTexto[], posicao: number) {
  let inicio = 0
  for (const segmento of segmentos) {
    const fim = inicio + segmento.valor.length
    if (posicao < fim) {
      return segmento.tipo === 'link' && posicao > inicio ? fim : -1
    }
    inicio = fim
  }
  return -1
}

// Sem limite no recuo, uma palavra gigante depois de "Oi " deixaria só "Oi".
function espacoPertoDe(texto: string, limite: number) {
  const minimo = limite - RECUO_MAXIMO_ATE_ESPACO
  for (let posicao = limite; posicao >= minimo; posicao--) {
    if (/\s/.test(texto[posicao])) return posicao
  }
  return -1
}

// Um emoji pode ocupar várias posições do texto (👍🏽 ocupa 4; uma família,
// 8): o corte recua até o começo do último caractere inteiro que cabe.
function inicioDoCaractereAte(texto: string, limite: number) {
  let inicio = 0
  for (const { index } of new Intl.Segmenter().segment(texto)) {
    if (index > limite) break
    inicio = index
  }
  return inicio
}

function calcularCorte(segmentos: SegmentoTexto[], texto: string) {
  const quebra = posicaoDaQuebra(texto, LIMITE_QUEBRAS_MENSAGEM)
  if (quebra !== -1 && quebra <= LIMITE_CARACTERES_MENSAGEM) return quebra
  if (texto.length <= LIMITE_CARACTERES_MENSAGEM) return null

  const fimDoLink = fimDoLinkEm(segmentos, LIMITE_CARACTERES_MENSAGEM)
  if (fimDoLink !== -1) return fimDoLink

  const espaco = espacoPertoDe(texto, LIMITE_CARACTERES_MENSAGEM)
  if (espaco !== -1) return espaco

  return inicioDoCaractereAte(texto, LIMITE_CARACTERES_MENSAGEM)
}

// Encurta a mensagem longa: corta num espaço ou numa quebra de linha e, se o
// corte cair dentro de um link, mantém o link inteiro.
export function truncarSegmentos(segmentos: SegmentoTexto[]): TextoTruncado {
  const textoCompleto = segmentos.map((segmento) => segmento.valor).join('')
  const corte = calcularCorte(segmentos, textoCompleto)
  if (corte === null) return { segmentos, foiCortado: false }

  const visiveis: SegmentoTexto[] = []
  let tamanhoVisivel = 0

  for (const segmento of segmentos) {
    const fim = tamanhoVisivel + segmento.valor.length
    if (fim <= corte || segmento.tipo === 'link') {
      visiveis.push(segmento)
      tamanhoVisivel = fim
    } else {
      const valor = segmento.valor.slice(0, corte - tamanhoVisivel)
      visiveis.push({ tipo: 'texto', valor })
      tamanhoVisivel += valor.length
    }
    if (tamanhoVisivel >= corte) break
  }

  const foiCortado = tamanhoVisivel < textoCompleto.length
  return foiCortado
    ? { segmentos: visiveis, foiCortado }
    : { segmentos, foiCortado }
}
