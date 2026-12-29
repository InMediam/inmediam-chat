import { useEffect, useRef } from 'react'

import type { Retomada } from './gravar-sem-duplicar'
import { useChamadosChat } from './use-chamados-chat'
import { useAvisarGravando } from './use-digitando'
import {
  type EstadoDaGravacao,
  useGravadorDeAudio,
} from './use-gravador-de-audio'
import { pausarMidiaTocando } from './use-uma-midia-por-vez'

export type SituacaoDoAudio = Exclude<EstadoDaGravacao, 'ocioso'> | 'falhou'

interface UseAudioDoCampoOptions {
  // Chamado finalizado: não grava, e a gravação em andamento é cancelada.
  bloqueado: boolean
  // O campo saiu da tela sem desmontar (a lista do celular só esconde o
  // painel): a gravação em andamento para e fica guardada, para não seguir
  // gravando sem a pessoa ver nem sair sozinha no limite de tempo.
  escondido: boolean
  // Devolve o que falta para tentar de novo, ou `null` se enviou.
  enviarAudio: (audio: File, retomada?: Retomada) => Promise<Retomada | null>
}

/**
 * O áudio no campo de mensagem: liga a gravação ao envio e guarda a gravação
 * cujo envio falhou, para tentar de novo ou descartar (refazer um áudio longo é
 * pior do que refazer um texto). `situacao` é `null` quando não há áudio em
 * jogo e o campo de texto aparece.
 */
export function useAudioDoCampo({
  bloqueado,
  escondido,
  enviarAudio,
}: UseAudioDoCampoOptions) {
  const {
    selectedId,
    audioComFalha,
    guardarAudioComFalha,
    audioEnviando,
    marcarAudioEnviando,
    gravacaoGuardada,
    guardarGravacao,
  } = useChamadosChat()
  // O chamado em que a gravação começou: é nele que ela fica guardada se a
  // pessoa trocar de chamado no meio.
  const chamadoDaGravacaoRef = useRef<number | null>(null)

  async function enviar(audio: File, retomada?: Retomada) {
    if (selectedId === null) return
    // O chamado fica guardado aqui: se a pessoa trocar de chamado durante o
    // envio, a falha volta para o chamado certo.
    const chamadoId = selectedId
    guardarAudioComFalha(chamadoId, null)
    guardarGravacao(chamadoId, null)
    marcarAudioEnviando(chamadoId, true)
    try {
      const falha = await enviarAudio(audio, retomada)
      if (falha) guardarAudioComFalha(chamadoId, { audio, retomada: falha })
    } finally {
      marcarAudioEnviando(chamadoId, false)
    }
  }

  function guardarAoSair(gravacao: File) {
    const chamadoId = chamadoDaGravacaoRef.current
    if (chamadoId !== null) guardarGravacao(chamadoId, gravacao)
  }

  const gravador = useGravadorDeAudio({
    onConcluir: enviar,
    onGuardar: guardarAoSair,
  })
  useAvisarGravando(selectedId, gravador.estado === 'gravando')
  const { cancelar: cancelarGravacao, interromper: interromperGravacao } =
    gravador

  // Finalizado pela outra tela no meio da gravação: o áudio não vai para um
  // chamado que não aceita mensagens, e o microfone é solto na hora.
  useEffect(
    function cancelarGravacaoAoBloquear() {
      if (bloqueado) cancelarGravacao()
    },
    [bloqueado, cancelarGravacao],
  )

  useEffect(
    function interromperGravacaoAoEsconder() {
      if (escondido) interromperGravacao()
    },
    [escondido, interromperGravacao],
  )

  const situacao = getSituacao()

  function getSituacao(): SituacaoDoAudio | null {
    if (bloqueado) return null
    if (gravador.estado !== 'ocioso') return gravador.estado
    if (audioComFalha) return 'falhou'
    return gravacaoGuardada ? 'interrompida' : null
  }

  // Com o gravador parado, a barra mostra o que ficou guardado no chamado.
  const audioGuardado =
    gravador.estado === 'ocioso'
      ? (audioComFalha?.audio ?? gravacaoGuardada)
      : null

  // O som do alto-falante entraria na gravação.
  function gravar() {
    pausarMidiaTocando()
    chamadoDaGravacaoRef.current = selectedId
    gravador.iniciar()
  }

  function descartar() {
    if (audioGuardado && selectedId !== null) {
      guardarAudioComFalha(selectedId, null)
      guardarGravacao(selectedId, null)
      return
    }
    gravador.cancelar()
  }

  function confirmar() {
    if (audioGuardado) {
      enviar(audioGuardado, audioComFalha?.retomada)
      return
    }
    gravador.concluir()
  }

  return {
    // Um áudio por vez no chamado: enquanto um sobe, ou com um guardado (envio
    // que falhou ou gravação que ficou para trás), até enviar ou descartar.
    // Assim nenhum áudio guardado sobrescreve outro.
    disponivel:
      gravador.disponivel &&
      !bloqueado &&
      !audioComFalha &&
      !gravacaoGuardada &&
      !audioEnviando,
    situacao,
    segundos: gravador.segundos,
    gravar,
    descartar,
    confirmar,
  }
}
