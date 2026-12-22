export type SegmentoTexto =
  | { tipo: 'texto'; valor: string }
  | { tipo: 'link'; valor: string; href: string }

// Aspas curvas, « » e emoji nunca aparecem crus num endereço: encerram o link.
// Sem isso, “https://a.com” e "https://a.com👍" levariam a outro domínio.
const CANDIDATO_A_LINK =
  /(?:https?:\/\/|www\.)[^\s<>"“”‘’«»\p{Extended_Pictographic}]+/giu
const PONTUACAO_FINAL = new Set(['.', ',', ';', ':', '!', '?', "'", '…'])
const ABERTURA_DE = new Map([
  [')', '('],
  [']', '['],
])
const PROTOCOLOS_PERMITIDOS = ['http:', 'https:']

function contar(texto: string, caractere: string) {
  return texto.split(caractere).length - 1
}

// A pontuação que encerra a frase e o ")" ou "]" sem par não fazem parte do
// endereço. Os pares são contados uma vez só: recontar a cada caractere
// removido deixaria uma mensagem cheia de ")" lenta a ponto de travar a
// digitação.
function removerPontuacaoFinal(candidato: string) {
  const fechamentosSemPar = new Map(
    [...ABERTURA_DE].map(([fecha, abre]) => [
      fecha,
      contar(candidato, fecha) - contar(candidato, abre),
    ]),
  )
  let fim = candidato.length

  while (fim > 0) {
    const ultimo = candidato[fim - 1]
    const semPar = fechamentosSemPar.get(ultimo) ?? 0
    if (PONTUACAO_FINAL.has(ultimo)) {
      fim--
    } else if (semPar > 0) {
      fim--
      fechamentosSemPar.set(ultimo, semPar - 1)
    } else {
      break
    }
  }

  return candidato.slice(0, fim)
}

function montarHref(link: string) {
  const href = /^www\./i.test(link) ? `https://${link}` : link
  try {
    return PROTOCOLOS_PERMITIDOS.includes(new URL(href).protocol) ? href : null
  } catch {
    return null
  }
}

export function splitTextoEmSegmentos(texto: string): SegmentoTexto[] {
  const segmentos: SegmentoTexto[] = []
  let inicio = 0

  for (const match of texto.matchAll(CANDIDATO_A_LINK)) {
    const link = removerPontuacaoFinal(match[0])
    const href = montarHref(link)
    if (!href) continue

    if (match.index > inicio) {
      segmentos.push({ tipo: 'texto', valor: texto.slice(inicio, match.index) })
    }
    segmentos.push({ tipo: 'link', valor: link, href })
    inicio = match.index + link.length
  }

  if (inicio < texto.length) {
    segmentos.push({ tipo: 'texto', valor: texto.slice(inicio) })
  }

  return segmentos
}
