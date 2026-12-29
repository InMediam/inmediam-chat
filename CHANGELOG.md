# @inmediam/chat

## 0.8.0

### Minor Changes

- d63e285: Arquivo de áudio pode ser anexado, e a abertura do chamado aceita os mesmos
  formatos da conversa:

  - **Anexar áudio:** o campo da mensagem aceita MP3, WAV, OGG, M4A, AAC e FLAC,
    até 20 MB, além do áudio gravado na hora. Na conversa ele aparece com o mesmo
    player.
  - **Abrir chamado:** o formulário passa a aceitar esses áudios e também vídeo
    MP4, WebM e MOV, até 100 MB. Antes, só imagem e documento.
  - **Formato não aceito:** o aviso separa os formatos por tipo de arquivo.

  **Antes de atualizar:** a API precisa aceitar `audio/mpeg`, `audio/wav`,
  `audio/ogg`, `audio/mp4`, `audio/aac`, `audio/flac`, `video/mp4`, `video/webm` e
  `video/quicktime` nas mensagens e na abertura do chamado. Nada muda no `ChatAdapter`.

### Patch Changes

- 1804945: "Tentar de novo" não envia o áudio duas vezes. Quando a conexão cai antes de a
  resposta do envio chegar, o chat confere na conversa se a mensagem já foi
  gravada: se foi, ela aparece como enviada; se não, tentar de novo confere outra
  vez antes de gravar e não sobe o arquivo de novo. Vale também para a mensagem só
  de texto, que sai do campo quando já foi gravada, e para a mensagem com anexos.
- e6e0f1c: Os botões de enviar, gravar áudio e enviar áudio não somem mais ao passar o
  mouse. Ficam num amarelo mais forte, igual no tema claro e no escuro, como o
  botão principal do `@inmediam/ui`; antes o fundo ficava quase branco no claro e
  quase preto no escuro.

## 0.7.0

### Minor Changes

- cfcb8f5: A conversa do chamado passa a ter vídeo: enviar pelo campo e assistir na
  conversa. O envio de anexos ganha tempo limite e "Cancelar":

  - **Enviar vídeo:** o campo da mensagem aceita MP4, WebM e MOV (o do iPhone)
    até 100 MB; os outros tipos continuam com 20 MB, e o vídeo conta no limite de
    4 anexos. Os avisos separam os limites: foto ou documento grande diz "Máximo:
    20MB", e vídeo grande tem aviso próprio com "Máximo: 100MB". A prévia mostra o
    primeiro quadro do vídeo com um selo de vídeo no canto. A abertura do chamado
    continua sem vídeo.
  - **Na conversa:** o vídeo aparece como miniatura com o primeiro quadro e um
    ▶, e a URL assinada só é pedida quando a miniatura chega perto da tela.
    Sozinho na mensagem, ele aparece grande, como a foto sozinha (veja abaixo). Ao
    clicar, a galeria mostra o mesmo spinner da imagem enquanto a URL não chega e
    começa a tocar o vídeo. Para quem pede menos movimento no sistema, ou se o
    navegador não deixar tocar sozinho, ele abre parado, com os controles. Com o
    foco no player, as setas avançam e voltam o vídeo em vez de trocar de anexo,
    e trocar de anexo ou fechar a galeria para o vídeo.
  - **Quando não toca:** a URL expirada é renovada e o vídeo retoma do mesmo
    ponto. Se nem a nova tocar, ou se o navegador tocar só o som (como o `.mov` em
    HEVC no Chrome), a galeria mostra "Não foi possível tocar este vídeo." com
    "Baixar vídeo", no lugar do Download do cabeçalho; o link é trocado antes de
    vencer enquanto o aviso está na tela. Na miniatura e na prévia, esse vídeo
    fica com o ícone e a extensão, como um documento.
  - **Uma mídia por vez:** tocar um vídeo pausa o áudio da conversa, e começar a
    gravar pausa o vídeo.
  - **Envio parado:** o upload de qualquer anexo desiste depois de 30 s sem
    progresso e mostra "O envio parou. Confira a conexão e tente de novo.". O
    prazo conta do último progresso, então um envio lento continua; com o
    último byte enviado, a resposta do storage tem até 2 min. Quando um
    arquivo falha, os outros param de subir, na mensagem e na abertura do
    chamado. A conexão que cai durante o envio, ou que já estava fora ao enviar,
    mostra "Sem conexão. Confira a internet e tente de novo." na hora, sem esperar
    os 30 s.
  - **Mensagem com anexos sobe na conversa:** ao enviar, a mensagem aparece na
    hora no fim da conversa, como bolha de quem envia, com o texto, as prévias e
    um anel de progresso por cima. O campo esvazia e fica livre: dá para mandar
    mensagens só de texto enquanto os anexos sobem (elas chegam antes da mensagem
    com os anexos), e anexar de novo espera a bolha ser enviada ou descartada. O ×
    no anel cancela o envio sem mostrar erro; depois do upload não dá mais para
    cancelar, porque a mensagem pode já ter sido gravada. Cancelada ou com falha,
    a bolha fica com "Não enviada", "Tentar de novo" e "Descartar". Tentar de novo
    depois de uma falha ao gravar não sobe os arquivos outra vez, e a gravação sem
    resposta confere se a mensagem já está na conversa antes de dar como falha; se
    nem a conferência responder, tentar de novo confere outra vez antes de gravar.
    A bolha some assim que a mensagem dela chega pelo tempo real, sem aparecer
    duas vezes. O envio segue mesmo se a pessoa abrir outro chamado e voltar. Sair
    da tela de chamados cancela o upload em andamento. O envio de áudio continua
    no campo e não tem cancelar: ele é pequeno, e um envio parado já vira falha
    com "Tentar de novo".
  - **Anexos na conversa:** as imagens, os vídeos e os documentos da mensagem
    aparecem lado a lado, até 4, no lugar da primeira miniatura com o "+N". A
    mensagem antiga com mais de 4 mostra o "+N" escurecido sobre a quarta. A foto
    ou o vídeo sozinho na mensagem aparece grande, em 4:3: parte de 240 px e
    ocupa a largura da bolha, que um nome longo no cabeçalho deixa mais larga. A
    bolha de quem recebe passa a ter a largura do conteúdo, como a de quem envia,
    em vez de esticar até o limite.
  - **Também nos outros anexos:** no celular, o × de remover anexo do campo fica
    sempre à vista (antes só aparecia com o mouse em cima) e as setas da galeria
    cabem na tela; no computador, o × aparece também com o foco do teclado. O
    carregando da imagem na galeria ganha nome para o leitor de tela e fica parado
    para quem pede menos movimento. Quem passa de 4 anexos vê a regra: "São
    permitidos até 4 anexos por mensagem. Ficaram só os 4 primeiros.". O arquivo
    vazio (0 bytes) não entra no campo e é avisado: "Arquivo(s) vazio(s): x.
    Escolha outro arquivo.".

  Nenhum campo novo no `ChatAdapter` e nenhuma dependência nova. A API precisa
  aceitar anexos `video/mp4`, `video/webm` e `video/quicktime` de até 100 MB nas
  mensagens, e o storage precisa aceitar o upload desses arquivos direto do
  navegador, como já acontece com os outros anexos.

## 0.6.0

### Minor Changes

- 064b5e4: A conversa do chamado passa a ter mensagens de áudio: tocar, gravar e enviar,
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

## 0.5.0

### Minor Changes

- f51d24e: A conversa do chamado ganha links clicáveis, "Ler mais", seletor de emojis e o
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

## 0.4.1

### Patch Changes

- b8b922e: O fundo de prédios da conversa não dá mais zoom nem pisca ao enviar uma mensagem. Ele passa a cobrir também o campo de envio e fica no tamanho original (1600 × 560 px, ancorado no rodapé e cortando as laterais em conversas mais estreitas), em vez de crescer com a altura da conversa. Só em conversas com mais de 1600 px de largura ele cresce, para continuar cobrindo a largura toda.

## 0.4.0

### Minor Changes

- 83b1ceb: A conversa do chamado ganha um fundo no estilo do WhatsApp: uma silhueta de prédios ancorada no rodapé, sobre o `bg-secondary`, com cores próprias para o tema claro e para o escuro (janelas acesas em amarelo). O fundo fica parado enquanto as mensagens rolam. No tema claro, os balões e o skeleton do balão recebido passam a ser brancos (`bg-primary`) para se destacar do fundo; no escuro continuam `bg-tertiary`.

### Patch Changes

- d5c2fdb: O `useChamadosRealtime` passa a recarregar o detalhe do chamado quando chega uma mensagem de sistema (finalizado ou reaberto). Antes, se o chamado era finalizado enquanto o usuário estava em outra conversa, ao abri-lo ele aparecia com o status antigo e o envio liberado até o cache vencer.

## 0.3.0

### Minor Changes

- e8708dd: Novo campo opcional `destinatariosExternos` no `ChatAdapter`, para
  destinatários atendidos fora do chat (por exemplo, por WhatsApp).

  Com um desses destinatários escolhido no formulário de abrir chamado:

  - o campo de anexos dá lugar ao `notice` configurado, já que os anexos não
    seguem para o outro canal;
  - o botão de envio passa a mostrar o `submitLabel`;
  - o envio não cria o chamado: chama `onSubmit` com um `ChamadoDraft`
    (`categoria`, `assunto`, `locacaoId` e `descricao`) e fecha o formulário.

  Os demais destinatários seguem criando o chamado como antes. Quem não informa o
  campo não precisa mudar nada. Os tipos `ChamadoDraft` e `DestinatarioExterno`
  passam a ser exportados.

## 0.2.2

### Patch Changes

- 06e31c4: Ajustes de layout na tela de chamados:

  - O menu de ações do chamado só mostra o separador abaixo de "Detalhes do
    chamado" quando há uma ação de finalizar ou reabrir logo abaixo.
  - A lista de chamados não desenha mais uma linha abaixo do último item nem
    abaixo do estado vazio.
  - No mobile a lista passa a ocupar a altura da tela e rolar por dentro: antes,
    com mais chamados do que cabiam na tela, o fim da lista era cortado e a
    paginação infinita não carregava a página seguinte.
  - O skeleton do endereço no cabeçalho do chamado acompanha a largura
    disponível e não passa mais por cima do badge de status no mobile.

- df59895: No mobile (largura abaixo de 768px, o breakpoint do `useIsMobile` do
  `@inmediam/ui`), os modais de abrir chamado, detalhes do chamado, finalizar e
  reabrir passam a abrir como `Drawer` em vez de `Dialog`. No desktop nada muda.

  Antes, o diálogo de detalhes tinha largura fixa de `30rem` e vazava da tela em
  celulares, e o formulário de abrir chamado ficava espremido junto do teclado.
  No drawer o conteúdo rola por dentro e os botões ocupam a largura toda.

  Não há mudança de API: o app só precisa atualizar a versão.

## 0.2.1

### Patch Changes

- 55a6ae9: Desabilita o campo de mensagem quando o chamado está finalizado: texto, envio,
  emoji e anexo ficam bloqueados, o placeholder vira "Chamado finalizado" e um
  tooltip (no hover ou no foco pelo teclado) explica que o chamado não aceita
  novas mensagens, sugerindo reabrir quando o app tem `capabilities.reopenChamado`.

  O status do chamado aberto na tela passa a ser recarregado quando chega uma
  mensagem de sistema pelo realtime (finalizar/reabrir do outro lado) e quando o
  envio é recusado com 403. O app não precisa mudar nada.

## 0.2.0

### Minor Changes

- f66117e: Passa a exigir React 19 e `@inmediam/ui` 8, e alinha os peers às versões que os
  apps usam na migração para o React 19.

  Os peers mudaram, então o app precisa subir junto (o `npm install` recusa a
  combinação antiga):

  | Peer                 | Antes      | Agora                |
  | -------------------- | ---------- | -------------------- |
  | `react`, `react-dom` | `^18.3.1`  | `^19.0.0`            |
  | `@inmediam/ui`       | `^7.0.0`   | `^8.0.0`             |
  | `framer-motion`      | `^12.34.0` | `^14.0.0`            |
  | `sonner`             | `^1.7.4`   | `^2.0.0`             |
  | `date-fns`           | `^3.6.0`   | `^3.6.0 \|\| ^4.0.0` |

  O `sonner` precisa ser o mesmo do `@inmediam/ui`: o `Toaster` vem do ui 8
  (sonner 2), e os `toast()` do chat só aparecem se os dois usarem a mesma cópia.

  `engines.node` passa para `>=22.12`.

## 0.1.1

### Patch Changes

- 6abbd78: Importa `zod` pelo named export em `search-schema.ts`. O default export só
  existe nos tipos a partir do `zod@3.25`, e o pacote publica source: um app que
  declare `^3.22.4` e resolva uma versão anterior quebrava no próprio `tsc`.

## 0.1.0

### Minor Changes

- Primeira versão publicada: a tela de chamados (`ChamadosChat`) e o
  `ChatProvider`, extraídos do `inmediam_front`. Tudo que varia entre
  instalações entra pelo `ChatAdapter`.
