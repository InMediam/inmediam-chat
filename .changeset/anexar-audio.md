---
"@inmediam/chat": minor
---

Arquivo de áudio pode ser anexado, e a abertura do chamado aceita os mesmos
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
