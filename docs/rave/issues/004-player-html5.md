---
title: "[M1] Criar adaptador de Player HTML5 (MP4/WebM) e interface base de players"
labels: ["feat", "frontend", "player", "milestone-1"]
milestone: "M1 - Fundação & Motor de Sincronização"
priority: "P0"
---

## Contexto
Antes de integrar APIs externas (YouTube, Vimeo), precisamos da interface comum de players (`app/public/players/base.js`) e do adaptador HTML5 (`app/public/players/html5.js`) para vídeos diretos `.mp4` e `.webm`.

## Escopo
- Definir contrato padrão em `app/public/players/base.js` (`load`, `play`, `pause`, `seek`, `setRate`, `setVolume`, `getCurrentTime`, `getDuration`, `isPaused`, `destroy`).
- Implementar `app/public/players/html5.js` usando `<video>` nativo.
- Criar UI básica da barra de URL e controles do palco em `app/public/watchparty.js` e `room.html`.
- Tratar bloqueio de autoplay dos navegadores exibindo botão claro *"Clique para sincronizar e ativar som"*.

## Critérios de Aceite
- [ ] Colar uma URL direta `.mp4` ou `.webm` carrega e sincroniza o vídeo para todos na sala.
- [ ] Controles de play/pause, barra de progresso, volume e tela cheia funcionam no desktop e mobile.
- [ ] Autoplay bloqueado pelo navegador é resolvido com 1 clique e ressincroniza imediatamente.
