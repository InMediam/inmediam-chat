import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'

import {
  escolherFormatoDeAudio,
  type FormatoDeAudio,
  gravacaoDeAudioDisponivel,
} from '../utils/formato-de-audio'
import { manterTelaAcesa } from '../utils/manter-tela-acesa'

export const DURACAO_MAXIMA_DO_AUDIO_EM_SEGUNDOS = 5 * 60

// Abaixo disso é toque sem querer, não recado.
const DURACAO_MINIMA_MS = 1000
// Voz com boa qualidade e arquivo pequeno: cerca de 0,5 MB por minuto.
const BITS_POR_SEGUNDO = 64_000
const INTERVALO_DO_RELOGIO_MS = 250
// Depois do erro, quanto esperar pelo `stop` que o navegador deve disparar.
const ESPERA_DO_STOP_APOS_ERRO_MS = 500

export type EstadoDaGravacao =
  | 'ocioso'
  | 'pedindo-permissao'
  | 'gravando'
  // O sistema cortou ou silenciou o microfone (ligação, outro app); o que foi
  // gravado fica guardado até a pessoa escolher enviar ou descartar.
  | 'interrompida'

const MENSAGEM_DE_PERMISSAO =
  'Permita o acesso ao microfone nas configurações do navegador para gravar áudio.'
const MENSAGEM_SEM_MICROFONE = 'Nenhum microfone encontrado.'
const MENSAGEM_MICROFONE_OCUPADO = 'O microfone está em uso por outro app.'
const MENSAGEM_FALHA_AO_GRAVAR = 'Não foi possível gravar o áudio.'

const MENSAGEM_POR_ERRO_DE_MICROFONE = new Map([
  ['NotAllowedError', MENSAGEM_DE_PERMISSAO],
  ['SecurityError', MENSAGEM_DE_PERMISSAO],
  ['NotFoundError', MENSAGEM_SEM_MICROFONE],
  ['OverconstrainedError', MENSAGEM_SEM_MICROFONE],
  ['NotReadableError', MENSAGEM_MICROFONE_OCUPADO],
  ['AbortError', MENSAGEM_MICROFONE_OCUPADO],
])

function mensagemDoErroDeMicrofone(erro: unknown) {
  const nome = erro instanceof DOMException ? erro.name : ''
  return (
    MENSAGEM_POR_ERRO_DE_MICROFONE.get(nome) ??
    'Não foi possível acessar o microfone.'
  )
}

// `null` enquanto grava. Escolhido o destino, o `stop` assíncrono que chega
// depois o respeita, e nada o troca nesse meio-tempo (nem o limite de tempo).
// `interromper` leva a `interrompida`; `guardar` é a saída da tela no meio da
// gravação.
type Destino = 'enviar' | 'descartar' | 'interromper' | 'guardar' | null

interface Sessao {
  stream: MediaStream
  recorder: MediaRecorder
  formato: FormatoDeAudio
  inicio: number
  duracaoMs: number | null
  pedacos: Blob[]
  destino: Destino
  // O gravador deu erro: o que foi gravado chega com o `stop`, se ele vier.
  isComFalha: boolean
  isEncerrada: boolean
  soltarTela: () => void
}

// Depois de um erro o gravador já está parado, e pedir `stop` de novo lança
// erro; o `stop` que o navegador dispara sozinho usa o destino escolhido.
function pararGravador(sessao: Sessao) {
  if (sessao.recorder.state !== 'inactive') sessao.recorder.stop()
}

function pararMicrofone(stream: MediaStream) {
  stream.getTracks().forEach((track) => track.stop())
}

// Microfone e tela acesa saem juntos, em todo caminho de saída. Chamar de novo
// não faz nada.
function soltarRecursos(sessao: Sessao) {
  pararMicrofone(sessao.stream)
  sessao.soltarTela()
}

function mensagemDaGravacaoCurta(sessao: Sessao) {
  if (sessao.destino === 'enviar') return 'Áudio muito curto.'
  if (sessao.isComFalha) return MENSAGEM_FALHA_AO_GRAVAR
  return 'A gravação foi interrompida.'
}

function montarArquivo(sessao: Sessao) {
  const { formato } = sessao
  return new File(sessao.pedacos, `audio-${Date.now()}.${formato.extensao}`, {
    type: formato.mimeBase,
  })
}

interface UseGravadorDeAudioOptions {
  onConcluir: (arquivo: File) => void
  // Ao desmontar com uma gravação em andamento ou interrompida: recebe o que
  // foi gravado, para guardar até a pessoa escolher enviar ou descartar.
  onGuardar: (arquivo: File) => void
}

/**
 * Grava áudio do microfone com a API nativa (`MediaRecorder`). Não sabe nada de
 * chat: entrega o `File` pronto em `onConcluir`, já com o tipo que a API
 * aceita. Não descarta uma gravação sem a pessoa escolher: ao desmontar,
 * entrega o que foi gravado em `onGuardar`, e guardar é com quem usa o hook.
 */
export function useGravadorDeAudio({
  onConcluir,
  onGuardar,
}: UseGravadorDeAudioOptions) {
  const [disponivel] = useState(gravacaoDeAudioDisponivel)
  const [estado, setEstado] = useState<EstadoDaGravacao>('ocioso')
  const [segundos, setSegundos] = useState(0)

  const estadoRef = useRef<EstadoDaGravacao>('ocioso')
  const sessaoRef = useRef<Sessao | null>(null)
  const arquivoGuardadoRef = useRef<File | null>(null)
  // Cada pedido de permissão ganha um número; cancelar, interromper ou
  // desmontar invalida o pedido em andamento, e o microfone que chegar depois é
  // solto na hora.
  const pedidoRef = useRef(0)
  const onConcluirRef = useRef(onConcluir)
  const onGuardarRef = useRef(onGuardar)

  useEffect(() => {
    onConcluirRef.current = onConcluir
    onGuardarRef.current = onGuardar
  })

  const mudarEstado = useCallback((novo: EstadoDaGravacao) => {
    estadoRef.current = novo
    setEstado(novo)
  }, [])

  const concluir = useCallback(() => {
    if (estadoRef.current === 'interrompida') {
      const arquivo = arquivoGuardadoRef.current
      arquivoGuardadoRef.current = null
      mudarEstado('ocioso')
      if (arquivo) onConcluirRef.current(arquivo)
      return
    }

    const sessao = sessaoRef.current
    if (!sessao || sessao.destino !== null) return

    sessao.destino = 'enviar'
    sessao.duracaoMs = Date.now() - sessao.inicio
    pararGravador(sessao)
  }, [mudarEstado])

  // O microfone que chegar depois de desistir é solto na hora (ver `iniciar`).
  const desistirDoPedido = useCallback(() => {
    pedidoRef.current += 1
    mudarEstado('ocioso')
  }, [mudarEstado])

  const cancelar = useCallback(() => {
    if (estadoRef.current === 'pedindo-permissao') {
      desistirDoPedido()
      return
    }

    if (estadoRef.current === 'interrompida') {
      arquivoGuardadoRef.current = null
      mudarEstado('ocioso')
      return
    }

    const sessao = sessaoRef.current
    if (!sessao || sessao.destino !== null) return

    sessao.destino = 'descartar'
    pararGravador(sessao)
  }, [mudarEstado, desistirDoPedido])

  // Para sem enviar nem descartar: como numa interrupção pelo sistema, o que
  // foi gravado fica em `interrompida`, à espera da escolha da pessoa.
  const interromper = useCallback(() => {
    if (estadoRef.current === 'pedindo-permissao') {
      desistirDoPedido()
      return
    }

    const sessao = sessaoRef.current
    if (!sessao || sessao.destino !== null) return

    sessao.destino = 'interromper'
    pararGravador(sessao)
  }, [desistirDoPedido])

  // O navegador liberou o microfone mas recusou gravar (formato, hardware).
  const falharAoGravar = useCallback(
    (stream: MediaStream) => {
      pararMicrofone(stream)
      toast.error(MENSAGEM_FALHA_AO_GRAVAR)
      mudarEstado('ocioso')
    },
    [mudarEstado],
  )

  const iniciar = useCallback(async () => {
    if (estadoRef.current !== 'ocioso') return

    const formato = escolherFormatoDeAudio()
    if (!formato) return

    mudarEstado('pedindo-permissao')
    pedidoRef.current += 1
    const pedido = pedidoRef.current

    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch (erro) {
      if (pedido !== pedidoRef.current) return
      toast.error(mensagemDoErroDeMicrofone(erro))
      mudarEstado('ocioso')
      return
    }

    if (pedido !== pedidoRef.current) {
      pararMicrofone(stream)
      return
    }

    let recorder: MediaRecorder
    try {
      recorder = new MediaRecorder(stream, {
        mimeType: formato.mimeGravacao,
        audioBitsPerSecond: BITS_POR_SEGUNDO,
      })
    } catch {
      falharAoGravar(stream)
      return
    }

    const sessao: Sessao = {
      stream,
      recorder,
      formato,
      inicio: Date.now(),
      duracaoMs: null,
      pedacos: [],
      destino: null,
      isComFalha: false,
      isEncerrada: false,
      soltarTela: () => {},
    }
    sessaoRef.current = sessao

    const encerrar = () => {
      soltarRecursos(sessao)
      if (sessaoRef.current === sessao) sessaoRef.current = null
    }

    const handleStop = () => {
      if (sessao.isEncerrada) return
      sessao.isEncerrada = true
      encerrar()
      if (sessao.destino === 'descartar') {
        mudarEstado('ocioso')
        return
      }

      const duracaoMs = sessao.duracaoMs ?? Date.now() - sessao.inicio
      // A tela já saiu: não há estado para mudar nem quem leia um aviso.
      if (sessao.destino === 'guardar') {
        if (duracaoMs >= DURACAO_MINIMA_MS && sessao.pedacos.length > 0) {
          onGuardarRef.current(montarArquivo(sessao))
        }
        return
      }

      // Sem nenhum pedaço, o gravador falhou antes de entregar o áudio.
      if (sessao.pedacos.length === 0) {
        toast.error(MENSAGEM_FALHA_AO_GRAVAR)
        mudarEstado('ocioso')
        return
      }

      if (duracaoMs < DURACAO_MINIMA_MS) {
        toast.error(mensagemDaGravacaoCurta(sessao))
        mudarEstado('ocioso')
        return
      }

      const arquivo = montarArquivo(sessao)
      if (sessao.destino === 'enviar') {
        mudarEstado('ocioso')
        onConcluirRef.current(arquivo)
        return
      }

      arquivoGuardadoRef.current = arquivo
      mudarEstado('interrompida')
    }

    // O microfone é solto na hora; o que foi gravado chega com o `stop` e,
    // como numa interrupção pelo sistema, fica guardado para enviar ou
    // descartar. Se o `stop` não vier, a sessão termina assim mesmo, para a
    // barra não ficar presa em "gravando".
    const handleError = () => {
      sessao.isComFalha = true
      soltarRecursos(sessao)
      window.setTimeout(handleStop, ESPERA_DO_STOP_APOS_ERRO_MS)
    }

    recorder.addEventListener('dataavailable', (event) => {
      if (event.data.size > 0) sessao.pedacos.push(event.data)
    })
    recorder.addEventListener('stop', handleStop)
    recorder.addEventListener('error', handleError)

    // O destino `interromper` leva a `interrompida`. O `ended` costuma parar o
    // gravador sozinho, mas não em todo navegador; o `mute` (o iPhone numa
    // ligação) nunca para, e o gravador seguiria gravando silêncio.
    const handleMicrofoneCortado = () => {
      if (sessao.destino !== null) return
      sessao.destino = 'interromper'
      pararGravador(sessao)
    }
    stream.getTracks().forEach((track) => {
      track.addEventListener('ended', handleMicrofoneCortado)
      track.addEventListener('mute', handleMicrofoneCortado)
    })

    try {
      recorder.start()
    } catch {
      sessaoRef.current = null
      falharAoGravar(stream)
      return
    }

    sessao.soltarTela = manterTelaAcesa()
    setSegundos(0)
    mudarEstado('gravando')
  }, [mudarEstado, falharAoGravar])

  useEffect(
    function contarTempoEPararNoLimite() {
      if (estado !== 'gravando') return

      const relogio = window.setInterval(() => {
        const sessao = sessaoRef.current
        if (!sessao) return

        const decorridoMs = Date.now() - sessao.inicio
        setSegundos(Math.floor(decorridoMs / 1000))
        if (decorridoMs >= DURACAO_MAXIMA_DO_AUDIO_EM_SEGUNDOS * 1000) {
          concluir()
        }
      }, INTERVALO_DO_RELOGIO_MS)

      return () => window.clearInterval(relogio)
    },
    [estado, concluir],
  )

  useEffect(
    () =>
      function guardarAoDesmontar() {
        pedidoRef.current += 1

        const arquivo = arquivoGuardadoRef.current
        if (estadoRef.current === 'interrompida' && arquivo) {
          onGuardarRef.current(arquivo)
          return
        }

        const sessao = sessaoRef.current
        if (!sessao) return

        // Até um `enviar` que ainda espera o `stop` vira `guardar`: o envio não
        // sai de uma tela que já fechou, e a pessoa decide ao voltar.
        if (sessao.destino !== 'descartar') sessao.destino = 'guardar'
        pararGravador(sessao)
        soltarRecursos(sessao)
      },
    [],
  )

  return {
    disponivel,
    estado,
    segundos,
    iniciar,
    concluir,
    cancelar,
    interromper,
  }
}
