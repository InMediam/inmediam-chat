interface InserirNoCursorParams {
  texto: string
  inicio: number
  fim: number
  inserir: string
}

// `inicio` e `fim` são o `selectionStart` e o `selectionEnd` do campo: iguais
// quando há só o cursor, diferentes quando há um trecho selecionado.
export function inserirNoCursor({
  texto,
  inicio,
  fim,
  inserir,
}: InserirNoCursorParams) {
  return {
    texto: texto.slice(0, inicio) + inserir + texto.slice(fim),
    cursor: inicio + inserir.length,
  }
}
