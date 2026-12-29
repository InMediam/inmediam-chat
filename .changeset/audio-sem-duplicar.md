---
"@inmediam/chat": patch
---

"Tentar de novo" não envia o áudio duas vezes. Quando a conexão cai antes de a
resposta do envio chegar, o chat confere na conversa se a mensagem já foi
gravada: se foi, ela aparece como enviada; se não, tentar de novo confere outra
vez antes de gravar e não sobe o arquivo de novo. Vale também para a mensagem só
de texto, que sai do campo quando já foi gravada, e para a mensagem com anexos.
