---
title: "[M2] Implementar fila compartilhada (Queue) com auto-avanço e reordenação"
labels: ["feat", "backend", "frontend", "milestone-2"]
milestone: "M2 - Fontes de Mídia & Fila Compartilhada"
priority: "P1"
---

## Contexto
No Rave, os participantes podem montar uma sequência de vídeos ou músicas para tocar continuamente sem interrupções.

## Escopo
- Endpoints em `app/server.js`:
  - `POST /api/rooms/:id/watchparty/queue` (adicionar item com limite máximo configurável, padrão 50).
  - `DELETE /api/rooms/:id/watchparty/queue/:itemId` (remover item).
  - `POST /api/rooms/:id/watchparty/queue/reorder` (mover item para cima/baixo).
  - `POST /api/rooms/:id/watchparty/next` (avançar para o próximo item).
- Painel lateral **"Fila"** em `room.html` ao lado de *Chat* e *Pessoas*.
- Auto-avanço coordenado quando o vídeo atual chega ao fim.

## Critérios de Aceite
- [ ] Usuários autorizados conseguem adicionar múltiplos links à fila.
- [ ] A fila sincroniza em tempo real para todos na sala.
- [ ] Quando um vídeo termina, o próximo inicia automaticamente para todos sem precisar de clique manual.
