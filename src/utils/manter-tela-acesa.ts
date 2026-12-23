/**
 * Pede para a tela não apagar (no celular, a tela apagando corta a gravação) e
 * devolve a função que solta o pedido. Onde não há suporte, ou o pedido é
 * recusado, segue sem: não é erro. Soltar antes de o pedido ser atendido
 * também funciona.
 */
export function manterTelaAcesa(): () => void {
  let soltou = false
  let telaAcesa: WakeLockSentinel | null = null

  navigator.wakeLock
    ?.request('screen')
    .then((sentinela) => {
      if (soltou) sentinela.release().catch(() => {})
      else telaAcesa = sentinela
    })
    .catch(() => {})

  return () => {
    soltou = true
    telaAcesa?.release().catch(() => {})
    telaAcesa = null
  }
}
