---
title: "[M1] Criar estado autoritativo de mídia e endpoints REST de controle no server.js"
labels: ["feat", "backend", "milestone-1"]
milestone: "M1 - Fundação & Motor de Sincronização"
priority: "P0"
---

## Contexto
Para que participantes que entram depois (late joiners) ou reconectam recebam exatamente o vídeo e o tempo corretos, o servidor precisa manter o estado autoritativo de reprodução da sala.

## Escopo
- Criar estado `watchParty` dentro da sala em `app/server.js` (`mode`, `controlMode`, `current`, `playback`, `queue`, `skipVotes`).
- Implementar endpoints REST:
  - `GET /api/rooms/:id/watchparty` (retorna estado + `serverTime`).
  - `POST /api/rooms/:id/watchparty/control` (`play`, `pause`, `seek`, `rate`, `mode`).
  - `GET /api/time` (endpoint leve para calibração de relógio / RTT).
- Usar contador monotônico `seq` e timestamp `updatedAt = Date.now()` para evitar condições de corrida.
- Validar permissões (host vs espectador) e validar payload de entrada.

## Critérios de Aceite
- [ ] Novo usuário que faz `GET /api/rooms/:id/watchparty` recebe posição calculada correta.
- [ ] Ações com `seq` inválido ou permissão negada retornam `403`/`400`.
- [ ] Eventos são logados de forma segura sem vazar dados sensíveis.
