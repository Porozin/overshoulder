---
title: "[M3] Implementar modo híbrido: alternância fluida entre Player Sincronizado e Compartilhamento de Tela"
labels: ["feat", "frontend", "webrtc", "milestone-3"]
milestone: "M3 - Modo Híbrido & Experiência Social"
priority: "P0"
---

## Contexto
O grande diferencial do nosso fork em relação ao Rave tradicional é permitir assistir tanto sem screen share (player sincronizado) quanto **com screen share** (para Netflix, Disney+, Max, jogos e apps locais), tudo dentro da mesma sala.

## Escopo
- Adicionar alternância de `mode: 'player' | 'screen'` no estado `watchParty`.
- Botão rápido na barra da sala: **"Transmitir tela (Netflix / App / Jogo)"**.
- Ao iniciar compartilhamento de tela:
  - Pausar automaticamente o player sincronizado para todos (evitando áudio duplo).
  - Trocar o palco principal para o stream WebRTC do LiveKit (mantendo E2EE).
- Ao parar o compartilhamento de tela:
  - Permitir voltar ao modo `player` exatamente do ponto onde o vídeo parou.
- Manter microfone e chat ininterruptos durante a troca.

## Critérios de Aceite
- [ ] A troca entre Player Sincronizado e Screen Share ocorre em menos de 1 segundo sem desconectar ninguém da sala.
- [ ] Não há sobreposição de áudio entre o vídeo sincronizado e a tela compartilhada.
- [ ] Ao encerrar a tela, todos voltam ao player sincronizado na posição salva.
