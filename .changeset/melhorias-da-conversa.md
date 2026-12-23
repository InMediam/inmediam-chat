---
"@inmediam/chat": minor
---

A conversa do chamado ganha links clicáveis, "Ler mais", seletor de emojis e o
aviso de "digitando…":

- **Links clicáveis:** endereços com `http://`, `https://` ou `www.` no texto
  da mensagem viram links que abrem em nova aba (`www.` ganha `https://`). Só
  `http` e `https` são aceitos. A pontuação do fim da frase, as aspas, os
  parênteses e colchetes sem par, as reticências e o emoji colado no fim ficam
  fora do link.
- **"Ler mais":** mensagens com mais de 500 caracteres ou 12 linhas aparecem
  cortadas, sem partir palavra, link ou emoji, com um botão que mostra o texto
  inteiro e leva o foco para ele.
- **Seletor de emojis** no campo de envio, com busca por nome sem diferenciar
  acentos. O emoji entra onde está o cursor, ou no fim do rascunho se o campo
  ainda não recebeu foco. O seletor fecha ao enviar e quando o chamado é
  finalizado. No celular, ele não abre o teclado.
- **"digitando…":** o cabeçalho troca o tipo do participante por
  "digitando…" enquanto o outro lado escreve, e anuncia isso para leitores de
  tela. O aviso vai de navegador para navegador pelo canal privado do chamado,
  no máximo um a cada 3 s, e some 5 s depois do último aviso ou quando chega
  uma mensagem do outro lado. O mesmo aviso aparece em cima do campo de envio,
  com a foto do participante e três pontinhos animados.
- **Campo de envio:** clicar em qualquer ponto da caixa branca, e não só na
  linha do texto, põe o cursor no campo.

O `ChatRealtimeChannel` ganha os métodos opcionais `whisper`,
`listenForWhisper` e `stopListeningForWhisper`, os mesmos do canal privado do
Laravel Echo. Sem eles, ou com o servidor de websocket recusando os eventos de
cliente, o "digitando…" não aparece e o resto da conversa segue igual.

`MensagemItem.texto` passa a ser `string | null`, que é o que a API devolve
para a mensagem enviada só com anexo. Essa mensagem antes quebrava a conversa;
agora aparece só com o anexo.

O pacote passa a usar `Intl.Segmenter`: o `tsconfig` do app precisa ter
`ES2022` (ou `ES2022.Intl`) no `lib`.
