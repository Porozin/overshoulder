---
title: "[M1] Implementar motor de sincronização (sync-engine.js) com calibração de relógio e correção de drift"
labels: ["feat", "frontend", "sync", "milestone-1"]
milestone: "M1 - Fundação & Motor de Sincronização"
priority: "P0"
---

## Contexto
Diferenças de relógio entre dispositivos e latência de rede causam dessincronização. Precisamos de um motor de sincronização dedicado em `app/public/sync-engine.js` integrado aos LiveKit Text Streams (`topic: 'watchparty'`).

## Escopo
- Calibração inicial de `clockOffset` via 3 pings leves contra `/api/time` (mediana de RTT).
- Broadcast instantâneo de mudanças de estado via `room.localParticipant.sendText(..., { topic: 'watchparty' })` e escuta via `registerTextStreamHandler('watchparty', ...)`.
- Algoritmo de correção de drift a cada 2 segundos:
  - `< 0.25s`: zona morta (sem ajuste).
  - `0.25s – 1.2s`: ajuste suave de `playbackRate` (`0.95x` ou `1.05x`).
  - `>= 1.2s`: `seek` direto para a posição esperada.
- Trava anti-eco (`isApplyingRemoteSync`) para impedir loops infinitos de eventos entre clientes.

## Critérios de Aceite
- [ ] Dois clientes mantêm erro médio `< 300ms` durante reprodução contínua.
- [ ] Pausar, dar play ou arrastar a barra em um cliente reflete no outro em `< 500ms`.
- [ ] Não há loop de eventos nem "engasgos" repetitivos de seek.
