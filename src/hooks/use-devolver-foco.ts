import { type RefObject, useEffect, useRef } from 'react'

interface UseDevolverFocoOptions {
  // Se o elemento que leva o foco está na tela (como a barra de gravação).
  aberto: boolean
  alvoRef: RefObject<HTMLElement | null>
  // O alvo desabilitado não recebe foco: a devolução espera por ele.
  alvoHabilitado: boolean
}

/**
 * Quando um elemento com o foco some da tela, o foco cai no começo da página.
 * Este hook o devolve ao alvo assim que ele estiver habilitado. Se a pessoa
 * levar o foco para outro lugar antes disso, ele fica lá.
 */
export function useDevolverFoco({
  aberto,
  alvoRef,
  alvoHabilitado,
}: UseDevolverFocoOptions) {
  const abertoAntesRef = useRef(aberto)
  const devolverRef = useRef(false)

  useEffect(() => {
    if (abertoAntesRef.current && !aberto) devolverRef.current = true
    abertoAntesRef.current = aberto
    if (!devolverRef.current) return

    if (document.activeElement !== document.body) {
      devolverRef.current = false
    } else if (alvoHabilitado && alvoRef.current) {
      alvoRef.current.focus()
      devolverRef.current = false
    }
  }, [aberto, alvoHabilitado, alvoRef])
}
