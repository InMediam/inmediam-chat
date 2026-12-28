---
"@inmediam/chat": minor
---

A conversa do chamado passa a ter mensagens de áudio: tocar, gravar e enviar,
e o aviso de "gravando áudio…":

- **Player na mensagem:** o anexo de áudio toca dentro da bolha, num player
  nativo, em vez de aparecer como documento para baixar. A URL assinada só é
  pedida quando o player chega perto da tela. Quando ela expira, o player pede
  outra; se nem a nova tocar, mostra "Não foi possível tocar este áudio." e um
  link para baixar, trocado antes de vencer enquanto o aviso está na tela. Um
  áudio por vez: começar um, ou começar a gravar, pausa o que estava tocando.
- **Gravar e enviar:** com o campo vazio e sem anexos, o botão de enviar vira
  um microfone. A gravação vai até 5 minutos e, no limite, é enviada sozinha.
  Áudio com menos de 1 segundo não é enviado. O áudio vai sozinho na mensagem,
  sem levar nem apagar o que for digitado enquanto ele sobe, e a barra de
  progresso diz "Enviando áudio..." em vez de "Enviando anexos...".
- **Gravação guardada:** uma gravação cortada pelo sistema (ligação, microfone
  desconectado ou silenciado) ou deixada para trás, ao trocar de chamado ou ao
  voltar para a lista no celular, fica guardada como "Gravação interrompida",
  com enviar e descartar. Um envio que falha também fica guardado, com "Tentar
  de novo". O que fica guardado vale enquanto a tela de chamados estiver
  aberta. Finalizar o chamado cancela a gravação em andamento. Enquanto há um
  áudio subindo ou guardado no chamado, o microfone não aparece.
- **"gravando áudio…":** enquanto a pessoa grava, o outro lado vê "gravando
  áudio…" no cabeçalho, no lugar do "digitando…", e o leitor de tela anuncia.
  A bolha sobre o campo mostra um microfone pulsando no lugar dos três
  pontinhos, com a mesma entrada suave e sem tirar do lugar quem lê mensagens
  antigas. O aviso some assim que a gravação termina, inclusive quando ela é
  cancelada. Ele usa eventos próprios, que versões anteriores do pacote
  ignoram.

A mensagem com anexo que chega pelo tempo real agora aparece completa. O evento
não traz os anexos: a mensagem só com anexo (um áudio ou uma imagem sem texto)
entrava como uma bolha vazia, e a com texto e anexo mostrava só o texto, até
recarregar a página. Agora o texto aparece na hora, e os anexos logo em
seguida.

Voltar para a janela depois de um tempo fora não baixa mais de novo as fotos e
os vídeos da conversa. O link dos anexos continua sendo renovado ao abrir a
galeria, quando o player falha e, com a galeria aberta, ao voltar para a
janela.

No celular, o botão de enviar passa a ter 44 px, o mesmo tamanho dos botões da
barra de gravação: a caixa não muda de altura quando a barra entra no lugar do
campo. A bolha só com anexo (imagem, documento ou áudio) deixa de ter um espaço
a mais acima do anexo.

Correção da nota da 0.5.0: a mensagem só com anexo não quebrava a conversa
antes daquela versão. Ela aparecia com um parágrafo vazio acima do anexo.

Nenhum campo novo no `ChatAdapter`. Para gravar, a página precisa estar em
contexto seguro (HTTPS ou `localhost`) e o navegador precisa gravar em MP4,
WebM ou Ogg; fora disso, o microfone não aparece e ouvir continua funcionando.
A API precisa aceitar anexos `audio/mp4`, `audio/webm` e `audio/ogg` (o tipo
vai sem codec) e mensagem só com anexo. Se o app envia o cabeçalho
`Permissions-Policy`, ele precisa liberar `microphone` para a própria origem.
O "gravando áudio…" depende dos mesmos métodos de aviso do canal que o
"digitando…".
