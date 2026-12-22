import { act } from '@testing-library/react'
import { vi } from 'vitest'

import type {
  ChatRealtime,
  ChatRealtimeChannel,
} from '../src/adapter/chat-adapter'

type Ouvinte = (payload: unknown) => void

/**
 * Canal com os avisos entre navegadores (`whisper`). Sem `comAvisos`, imita
 * um app cujo transporte não oferece esses métodos opcionais.
 */
export function createRealtimeStub({ comAvisos = true } = {}) {
  const ouvintes = new Map<string, Ouvinte>()
  const whisper = vi.fn()
  const stopListeningForWhisper = vi.fn((evento: string, ouvinte?: unknown) => {
    if (ouvintes.get(evento) === ouvinte) ouvintes.delete(evento)
  })

  const channel: ChatRealtimeChannel = {
    listen: vi.fn(),
    stopListening: vi.fn(),
    ...(comAvisos && {
      whisper,
      listenForWhisper: (evento, ouvinte) =>
        ouvintes.set(evento, ouvinte as unknown as Ouvinte),
      stopListeningForWhisper,
    }),
  }

  const realtime: ChatRealtime = {
    private: vi.fn(() => channel),
    leave: vi.fn(),
  }

  const receberAviso = (evento: string, payload: unknown) =>
    act(() => ouvintes.get(evento)?.(payload))

  return { realtime, whisper, stopListeningForWhisper, receberAviso }
}
