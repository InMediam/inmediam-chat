import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'

import { createChatAdapterStub } from '../../test/chat-adapter-stub'
import { setupUser } from '../../test/user-event'
import { ChatProvider } from '../adapter/chat-provider'
import { ChatMessage } from '../components/chat-message'
import type { MensagemView } from '../entities/interface'

const baseOwnerMessage: MensagemView = {
  id: '1',
  tipo: 'usuario',
  author: 'Você',
  isMe: true,
  body: 'Olá, como posso ajudar?',
  time: '10:00',
  read: false,
  anexos: [],
}

describe('ChatMessage read receipts', () => {
  it('shows single check (Enviada) when own message is not read', () => {
    render(<ChatMessage message={baseOwnerMessage} participante={null} />)

    expect(screen.getByLabelText('Enviada')).toBeInTheDocument()
    expect(screen.queryByLabelText('Lida')).not.toBeInTheDocument()
  })

  it('shows double check (Lida) when own message is read', () => {
    render(
      <ChatMessage
        message={{ ...baseOwnerMessage, read: true }}
        participante={null}
      />,
    )

    expect(screen.getByLabelText('Lida')).toBeInTheDocument()
    expect(screen.queryByLabelText('Enviada')).not.toBeInTheDocument()
  })

  it('does not show receipts on incoming messages', () => {
    render(
      <ChatMessage
        message={{ ...baseOwnerMessage, isMe: false, read: true }}
        participante={{ id: 1, nome: 'Marina', tipo: 'locatario', foto: null }}
      />,
    )

    expect(screen.queryByLabelText('Lida')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Enviada')).not.toBeInTheDocument()
  })
})

describe('ChatMessage links', () => {
  it('mostra o link da mensagem clicável, abrindo em nova aba', () => {
    render(
      <ChatMessage
        message={{ ...baseOwnerMessage, body: 'veja https://exemplo.com.' }}
        participante={null}
      />,
    )

    const link = screen.getByRole('link', { name: 'https://exemplo.com' })
    expect(link).toHaveAttribute('href', 'https://exemplo.com')
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  })
})

describe('ChatMessage ler mais', () => {
  const mensagemLonga = `${'palavra '.repeat(70)}fim`

  it('não mostra o botão na mensagem curta', () => {
    render(<ChatMessage message={baseOwnerMessage} participante={null} />)

    expect(
      screen.queryByRole('button', { name: 'Ler mais' }),
    ).not.toBeInTheDocument()
  })

  it('corta a mensagem longa e mostra o texto inteiro ao clicar em Ler mais', async () => {
    const user = setupUser()
    render(
      <ChatMessage
        message={{ ...baseOwnerMessage, body: mensagemLonga }}
        participante={null}
      />,
    )
    expect(screen.queryByText(/fim$/)).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Ler mais' }))

    expect(screen.getByText(/fim$/)).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Ler mais' }),
    ).not.toBeInTheDocument()
  })
  it('leva o foco para o texto ao abrir pelo teclado, sem perder o lugar', async () => {
    const user = setupUser()
    render(
      <ChatMessage
        message={{ ...baseOwnerMessage, body: mensagemLonga }}
        participante={null}
      />,
    )

    screen.getByRole('button', { name: 'Ler mais' }).focus()
    await user.keyboard('{Enter}')

    expect(screen.getByText(/fim$/)).toHaveFocus()
  })
})

describe('ChatMessage só com anexo', () => {
  it('mostra a mensagem sem texto, só com o anexo, dos dois lados', () => {
    const soAnexo: MensagemView = {
      ...baseOwnerMessage,
      body: null,
      anexos: [{ url: '/anexos/1', mime: 'application/pdf', bytes: 1024 }],
    }

    render(
      <QueryClientProvider client={new QueryClient()}>
        <ChatProvider adapter={createChatAdapterStub()}>
          <ChatMessage message={soAnexo} participante={null} />
          <ChatMessage
            message={{ ...soAnexo, id: '2', isMe: false }}
            participante={null}
          />
        </ChatProvider>
      </QueryClientProvider>,
    )

    expect(
      screen.getAllByRole('button', { name: /Visualizar arquivo/ }),
    ).toHaveLength(2)
  })
})
