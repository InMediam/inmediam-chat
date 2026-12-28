---
"@inmediam/chat": minor
---

A conversa do chamado passa a ter vídeo: enviar pelo campo e assistir na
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
