import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { useEntrouNaTela } from '../hooks/use-entrou-na-tela'

class IntersectionObserverFalso {
  static ultimo: IntersectionObserverFalso | null = null

  readonly disconnect = vi.fn()
  readonly observe = vi.fn()
  readonly options: IntersectionObserverInit | undefined

  constructor(
    private readonly callback: IntersectionObserverCallback,
    options?: IntersectionObserverInit,
  ) {
    this.options = options
    IntersectionObserverFalso.ultimo = this
  }

  entrar() {
    this.avisar(true)
  }

  continuarFora() {
    this.avisar(false)
  }

  private avisar(isIntersecting: boolean) {
    this.callback(
      [{ isIntersecting } as IntersectionObserverEntry],
      this as unknown as IntersectionObserver,
    )
  }
}

function setup() {
  vi.stubGlobal('IntersectionObserver', IntersectionObserverFalso)
  const elemento = document.createElement('div')
  const ref = { current: elemento }
  const hook = renderHook(() => useEntrouNaTela(ref))
  const observer = IntersectionObserverFalso.ultimo
  if (!observer) throw new Error('IntersectionObserver não foi criado')

  return { hook, observer, elemento }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('useEntrouNaTela', () => {
  it('começa fora da tela e observa o elemento com folga de 200px', () => {
    const { hook, observer, elemento } = setup()

    expect(hook.result.current).toBe(false)
    expect(observer.observe).toHaveBeenCalledWith(elemento)
    expect(observer.options).toEqual({ rootMargin: '200px' })
  })

  it('fica verdadeiro ao entrar na tela, para de observar e não volta atrás', () => {
    const { hook, observer } = setup()

    act(() => observer.entrar())
    expect(hook.result.current).toBe(true)
    expect(observer.disconnect).toHaveBeenCalled()

    act(() => observer.continuarFora())
    expect(hook.result.current).toBe(true)
  })

  it('ignora o aviso de que o elemento ainda está fora da tela', () => {
    const { hook, observer } = setup()

    act(() => observer.continuarFora())

    expect(hook.result.current).toBe(false)
    expect(observer.disconnect).not.toHaveBeenCalled()
  })

  it('para de observar ao desmontar', () => {
    const { hook, observer } = setup()

    hook.unmount()

    expect(observer.disconnect).toHaveBeenCalled()
  })
})
