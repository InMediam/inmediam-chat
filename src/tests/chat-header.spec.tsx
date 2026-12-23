import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

import { createChatAdapterStub } from '../../test/chat-adapter-stub'
import { createRealtimeStub } from '../../test/realtime-stub'
import { setupUser } from '../../test/user-event'
import type { ChatAdapter } from '../adapter/chat-adapter'
import { ChatProvider } from '../adapter/chat-provider'
import { ChatHeader } from '../components/chat-header'
import { ChamadosChatProvider } from '../contexts/chamados-chat-context'
import type { Chamado } from '../entities/interface'
import { PARTICIPANTE_TIPO } from '../entities/tipo-participante'
import { mockChamado } from './fixtures'

const { useChamadoSelecionadoMock } = vi.hoisted(() => ({
  useChamadoSelecionadoMock: vi.fn(),
}))

vi.mock('../hooks/use-chamado-selecionado', () => ({
  useChamadoSelecionado: useChamadoSelecionadoMock,
}))

function renderHeader(chamado: Chamado, adapter: Partial<ChatAdapter> = {}) {
  useChamadoSelecionadoMock.mockReturnValue({ chamado })

  return render(
    <QueryClientProvider client={new QueryClient()}>
      <ChatProvider adapter={createChatAdapterStub(adapter)}>
        <MemoryRouter initialEntries={['/chamados']}>
          <ChamadosChatProvider>
            <ChatHeader />
          </ChamadosChatProvider>
        </MemoryRouter>
      </ChatProvider>
    </QueryClientProvider>,
  )
}

describe('ChatHeader', () => {
  beforeEach(() => {
    useChamadoSelecionadoMock.mockReset()
  })

  it('renderiza o nome e o tipo do participante', () => {
    renderHeader(mockChamado)

    expect(
      screen.getAllByText(mockChamado.participante!.nome),
    ).not.toHaveLength(0)
    expect(screen.getAllByText('Locatário(a)')).not.toHaveLength(0)
  })

  it('mostra "digitando…" no lugar do tipo enquanto o outro lado escreve', () => {
    const { realtime, receberAviso } = createRealtimeStub()
    renderHeader(mockChamado, { getRealtime: () => realtime })

    receberAviso('digitando', { tipo: PARTICIPANTE_TIPO.LOCATARIO, id: 3 })

    expect(screen.getByText('digitando…')).toBeInTheDocument()
    expect(screen.queryByText('Locatário(a)')).not.toBeInTheDocument()
    expect(
      screen.getByText(`${mockChamado.participante!.nome} está digitando`),
    ).toBeInTheDocument()
  })

  it('mostra "gravando áudio…" enquanto o outro lado grava', () => {
    const { realtime, receberAviso } = createRealtimeStub()
    renderHeader(mockChamado, { getRealtime: () => realtime })

    receberAviso('gravando', { tipo: PARTICIPANTE_TIPO.LOCATARIO, id: 3 })

    expect(screen.getByText('gravando áudio…')).toBeInTheDocument()
    expect(screen.queryByText('Locatário(a)')).not.toBeInTheDocument()
    expect(
      screen.getByText(
        `${mockChamado.participante!.nome} está gravando um áudio`,
      ),
    ).toBeInTheDocument()
  })

  it('anuncia "o outro lado" quando o chamado não tem participante', () => {
    const { realtime, receberAviso } = createRealtimeStub()
    renderHeader(
      { ...mockChamado, participante: null },
      { getRealtime: () => realtime },
    )

    receberAviso('digitando', { tipo: PARTICIPANTE_TIPO.LOCATARIO, id: 3 })

    expect(screen.getByText('O outro lado está digitando')).toBeInTheDocument()
  })

  it('renderiza Proprietário(a) para participante proprietario', () => {
    renderHeader({
      ...mockChamado,
      participante: { ...mockChamado.participante!, tipo: 'proprietario' },
    })

    expect(screen.getAllByText('Proprietário(a)')).not.toHaveLength(0)
    expect(screen.queryByText('Locatário(a)')).not.toBeInTheDocument()
  })

  it('oferece finalizar enquanto o chamado não está fechado', async () => {
    const user = setupUser()
    renderHeader(mockChamado)

    await user.click(
      screen.getByRole('button', { name: 'Mais ações do chamado' }),
    )

    expect(screen.getByText('Finalizar chamado')).toBeInTheDocument()
    expect(screen.queryByText('Reabrir chamado')).not.toBeInTheDocument()
  })

  it('oferece reabrir quando o chamado está fechado', async () => {
    const user = setupUser()
    renderHeader({ ...mockChamado, status: 'fechado' })

    await user.click(
      screen.getByRole('button', { name: 'Mais ações do chamado' }),
    )

    expect(screen.getByText('Reabrir chamado')).toBeInTheDocument()
    expect(screen.queryByText('Finalizar chamado')).not.toBeInTheDocument()
  })

  it('separa detalhes das ações de status quando há uma abaixo', async () => {
    const user = setupUser()
    renderHeader(mockChamado)

    await user.click(
      screen.getByRole('button', { name: 'Mais ações do chamado' }),
    )

    expect(
      screen.getByRole('menu').querySelector('[data-orientation="horizontal"]'),
    ).toBeInTheDocument()
  })

  it('não mostra o separador quando detalhes é a única ação', async () => {
    const user = setupUser()
    renderHeader(mockChamado, {
      capabilities: {
        createChamado: true,
        selectDestinatario: true,
        finalizeChamado: false,
        reopenChamado: false,
      },
    })

    await user.click(
      screen.getByRole('button', { name: 'Mais ações do chamado' }),
    )

    expect(screen.getByText('Detalhes do chamado')).toBeInTheDocument()
    expect(
      screen.getByRole('menu').querySelector('[data-orientation="horizontal"]'),
    ).not.toBeInTheDocument()
  })

  it('renderiza o botão de voltar para a lista', () => {
    renderHeader(mockChamado)

    expect(
      screen.getByRole('button', { name: 'Voltar para lista de chamados' }),
    ).toBeInTheDocument()
  })
})
