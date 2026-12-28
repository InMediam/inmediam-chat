import type { RefObject } from 'react'
import { useEffect, useState } from 'react'

// A folga faz o conteúdo começar a carregar um pouco antes de aparecer na
// rolagem, sem esperar o elemento encostar na borda.
const FOLGA = '200px'

/**
 * Fica `true` na primeira vez que o elemento chega perto da área visível e não
 * volta a `false`: serve para adiar o que custa uma requisição (como a URL
 * assinada de um anexo) até alguém poder ver.
 */
export function useEntrouNaTela(ref: RefObject<Element | null>): boolean {
  const [entrou, setEntrou] = useState(false)

  useEffect(() => {
    const elemento = ref.current
    if (!elemento) return

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setEntrou(true)
          observer.disconnect()
        }
      },
      { rootMargin: FOLGA },
    )

    observer.observe(elemento)
    return () => observer.disconnect()
  }, [ref])

  return entrou
}
