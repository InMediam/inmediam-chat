import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { useUmaMidiaPorVez } from '../hooks/use-uma-midia-por-vez'

function criarPlayer() {
  const player = document.createElement('audio')
  const pause = vi.spyOn(player, 'pause').mockImplementation(() => {})
  renderHook(() => useUmaMidiaPorVez(player))
  return { player, pause }
}

describe('useUmaMidiaPorVez', () => {
  it('pausa o áudio que estava tocando quando outro começa', () => {
    const primeiro = criarPlayer()
    const segundo = criarPlayer()

    primeiro.player.dispatchEvent(new Event('play'))
    segundo.player.dispatchEvent(new Event('play'))

    expect(primeiro.pause).toHaveBeenCalled()
    expect(segundo.pause).not.toHaveBeenCalled()
  })
})
