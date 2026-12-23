---
"@inmediam/chat": minor
---

A conversa do chamado passa a ter mensagens de áudio: tocar, gravar e enviar,
e o aviso de "gravando áudio…":

- **Player na mensagem:** o anexo de áudio toca dentro da bolha, num player
  nativo, em vez de aparecer como documento para baixar. A URL assinada só é
  pedida quando o player chega perto da tela. Quando ela expira, o player pede
  outra; se nem a nova tocar, mostra "Não foi possível tocar este áudio." e um
  link para baixar.
- **Gravar e enviar:** com o campo vazio e sem anexos, o botão de enviar vira
  um microfone. A gravação vai até 5 minutos e sai sozinha no limite. Áudio com
  menos de 1 segundo não é enviado. O áudio vai sozinho na mensagem, sem levar
  nem apagar o que for digitado enquanto ele sobe.
- **Nenhuma gravação se perde sem a pessoa escolher:** uma gravação cortada
  pelo sistema (ligação, microfone desconectado ou silenciado), deixada para
  trás ao trocar de chamado ou ao voltar para a lista no celular fica guardada
  como "Gravação interrompida", com enviar e descartar. Um envio que falha
  também fica guardado, com "Tentar de novo". Enquanto há um áudio subindo ou
  guardado no chamado, o microfone não aparece.
- **"gravando áudio…":** enquanto a pessoa grava, o outro lado vê "gravando
  áudio…" no cabeçalho, no lugar do "digitando…", e o leitor de tela anuncia.
  O aviso usa um evento próprio, que versões anteriores do pacote ignoram.

A mensagem só com anexo (um áudio ou uma imagem sem texto) que chega pelo
tempo real agora aparece completa na hora. O evento não traz os anexos, e ela
entrava como uma bolha vazia até recarregar a página.

Nenhum campo novo no `ChatAdapter`. Para gravar, a página precisa estar em
contexto seguro (HTTPS ou `localhost`) e o navegador precisa gravar em MP4,
WebM ou Ogg; fora disso, o microfone não aparece e ouvir continua funcionando.
A API precisa aceitar anexos `audio/mp4`, `audio/webm` e `audio/ogg` (o tipo
vai sem codec) e mensagem só com anexo. O "gravando áudio…" depende dos mesmos
métodos de aviso do canal que o "digitando…".
