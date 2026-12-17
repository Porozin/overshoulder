---
title: "[M2] Integrar YouTube IFrame Player API (players/youtube.js) com sincronização completa"
labels: ["feat", "frontend", "player", "milestone-2"]
milestone: "M2 - Fontes de Mídia & Fila Compartilhada"
priority: "P0"
---

## Contexto
O YouTube é a principal fonte de vídeos gratuitos para Watch Parties estilo Rave.

## Escopo
- Criar parser robusto de URLs do YouTube (`youtube.com/watch?v=`, `youtu.be/`, `youtube.com/shorts/`, `youtube.com/live/`).
- Implementar `app/public/players/youtube.js` carregando a YouTube IFrame API sob demanda (usando `youtube-nocookie.com` para privacidade).
- Mapear estados do YouTube (`PLAYING`, `PAUSED`, `BUFFERING`, `ENDED`) para o `sync-engine.js`.
- Atualizar a CSP (Content-Security-Policy) para permitir o iframe do YouTube apenas quando necessário.

## Critérios de Aceite
- [ ] Qualquer formato de link do YouTube é reconhecido e carregado corretamente.
- [ ] Play, pause, seek e velocidade sincronizam entre todos os participantes.
- [ ] Ao terminar o vídeo (`ENDED`), o sistema dispara o avanço automático da fila.
