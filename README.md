# @inmediam/chat

Tela de chamados (chat) compartilhada entre os fronts da InMediam. O pacote
publica **código-fonte**: quem consome compila com o próprio Vite, como já
acontece com `@inmediam/ui`.

O pacote não conhece o papel de quem acessa. Tudo que muda entre uma instalação
e outra — instância HTTP, identidade, transporte de realtime, textos e o que a
instalação permite fazer — entra por um `ChatAdapter`.

## Instalação

```bash
npm install @inmediam/chat
```

O Tailwind do app precisa varrer o pacote, porque os content globs do
`@inmediam/ui` só listam ele mesmo:

```js
// tailwind.config.js
import tailwindConfig from "@inmediam/ui/tailwind";

const config = tailwindConfig("*");

config.content.push("./node_modules/@inmediam/chat/src/**/*.{ts,tsx}");

module.exports = config;
```

Sem essa linha nenhuma classe da tela é gerada.

O pacote é publicado como código-fonte e usa `Intl.Segmenter`, então o
`tsconfig` do app precisa ter `ES2022` (ou `ES2022.Intl`) no `lib`.

## Uso

```tsx
import { ChamadosChat, ChatProvider, PARTICIPANTE_TIPO } from "@inmediam/chat";

// Acima do router e abaixo do QueryClientProvider: o hook de realtime é
// montado no shell do app, fora da página de chamados.
<ChatProvider adapter={adapter}>
  <RouterProvider router={router} />
</ChatProvider>;

// Na rota
<ChamadosChat
  defaultFilter={CHAMADO_FILTRO.EM_ABERTO}
  containerClassName="h-full"
/>;
```

### O adapter

| Campo                   | Para que serve                                                                                                                |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `api`                   | `AxiosInstance` autenticada do app; toda função de `src/api` recebe ela                                                       |
| `isAuthenticated`       | destrava as queries                                                                                                           |
| `currentUser`           | `{ tipo, nome, avatar }` — o `tipo` decide o lado da bolha                                                                    |
| `realtimeChannel`       | canal privado da conta (`cliente.{id}.chamados`, `user.{id}.chamados`, …)                                                     |
| `getRealtime`           | devolve o transporte, ou `null` quando o app não tem realtime                                                                 |
| `onRealtimeReconnect`   | avisa o pacote para revalidar o que se perdeu offline                                                                         |
| `capabilities`          | esconde ações que a instalação não oferece                                                                                    |
| `fetchLocacoes`         | a lista de imóveis do formulário; o endpoint difere por app                                                                   |
| `destinatariosExternos` | destinatários atendidos fora do chat: com um deles escolhido, o envio entrega o rascunho para o app em vez de criar o chamado |
| `copy`                  | sobrescreve textos (`DEFAULT_CHAT_COPY` tem os padrões)                                                                       |
| `detailsTabs`           | quais abas de detalhe aparecem, e com que rótulo                                                                              |

**`capabilities` é conveniência de UI, não segurança.** Elas escondem um botão;
quem recusa a ação é a policy do backend.

**O "digitando…" e o "gravando áudio…" dependem do canal.** Eles usam os
métodos opcionais `whisper`, `listenForWhisper` e `stopListeningForWhisper` do
canal que o `getRealtime` devolve (o canal privado do Laravel Echo já tem os
três), e o servidor de websocket precisa aceitar eventos de cliente dos membros
do canal. Sem isso, os indicadores não aparecem e o resto da conversa funciona
normalmente.

**Gravar áudio depende da página e da API.** O microfone só aparece em contexto
seguro (HTTPS ou `localhost`) e num navegador que grave em MP4, WebM ou Ogg;
fora disso, os áudios recebidos continuam tocando. Se o app envia o cabeçalho
`Permissions-Policy`, ele precisa liberar `microphone` para a própria origem,
senão o navegador recusa e o pacote mostra o aviso de permissão. A API precisa
aceitar anexos `audio/mp4`, `audio/webm` e `audio/ogg` (o pacote manda o tipo
sem codec) e mensagem só com anexo.

**Enviar vídeo depende da API e do storage.** Só o campo da mensagem aceita
vídeo (MP4, WebM e MOV, até 100 MB); a abertura do chamado continua sem. A API
precisa aceitar anexos `video/mp4`, `video/webm` e `video/quicktime` desse
tamanho nas mensagens, e o storage precisa aceitar o upload direto do
navegador, como nos outros anexos. O vídeo que o navegador não decodifica (como
o `.mov` em HEVC no Chrome) aparece com "Baixar vídeo".

**O upload de qualquer anexo desiste depois de 30 s sem progresso.** O prazo
conta do último progresso, então um arquivo grande numa conexão lenta continua
subindo; a conexão que para de mandar dados vira erro. Se o navegador avisar
que ficou sem internet, o erro aparece na hora. Na mensagem, a bolha que
subia fica com "Tentar de novo" e "Descartar".

## Escopo — o que não entra aqui

O repositório é público. Fica de fora do pacote:

- regra de elegibilidade (quem pode abrir chamado para quem, quais clientes
  aparecem na lista) — decisão do backend; o pacote renderiza o que a API
  devolveu;
- identificadores internos, hosts, buckets, realms, ids de plano;
- comentário que descreva processo interno de negócio.

Antes de cada publicação, revisar o diff com essa régua.

## Desenvolvimento

```bash
npm run tsc
npm run lint
npm run test:run
```

Mudanças publicadas saem de changesets — veja o [CONTRIBUTING.md](CONTRIBUTING.md)
para o fluxo de PR e release.
