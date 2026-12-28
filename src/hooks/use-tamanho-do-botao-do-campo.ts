import { useIsMobile } from '@inmediam/ui'

/**
 * Tamanho do botão de enviar e dos botões da barra de gravação. É o mesmo nos
 * dois, para a caixa não mudar de altura quando a barra entra no lugar do
 * campo. No celular, 44 px: o mínimo recomendado para toque.
 */
export function useTamanhoDoBotaoDoCampo() {
  return useIsMobile() ? 'h-11 w-11' : 'h-8 w-8'
}
