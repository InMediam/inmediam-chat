import { useEffect } from 'react'

// Só os players do chat: um áudio da página que usa o pacote não é pausado.
let midiaTocando: HTMLMediaElement | null = null

/**
 * Pausa a mídia da conversa que estiver tocando. Ela deixa de ser a da vez:
 * se estava esperando uma URL nova para voltar a tocar, não volta.
 */
export function pausarMidiaTocando() {
  midiaTocando?.pause()
  midiaTocando = null
}

/** Se a mídia ainda é a da vez: nenhuma outra, nem a gravação, começou depois. */
export function isMidiaDaVez(midia: HTMLMediaElement) {
  return midiaTocando === midia
}

/** Uma mídia por vez na conversa: começar uma pausa a que estava tocando. */
export function useUmaMidiaPorVez(midia: HTMLMediaElement | null) {
  useEffect(() => {
    if (!midia) return

    const handlePlay = () => {
      if (midiaTocando && midiaTocando !== midia) midiaTocando.pause()
      midiaTocando = midia
    }

    midia.addEventListener('play', handlePlay)
    return () => {
      midia.removeEventListener('play', handlePlay)
      if (midiaTocando === midia) midiaTocando = null
    }
  }, [midia])
}
