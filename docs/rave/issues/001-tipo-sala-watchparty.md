---
title: "[M1] Adicionar tipo de sala watchparty (Assistir juntos) no backend e UI"
labels: ["feat", "backend", "frontend", "milestone-1"]
milestone: "M1 - Fundação & Motor de Sincronização"
priority: "P0"
---

## Contexto
Atualmente o Overshoulder suporta dois tipos de sala em `app/server.js`: `together` ("Jogando juntos") e `live` ("Live"). Para suportar sessões estilo Rave, precisamos de um terceiro tipo de sala dedicado: `watchparty` ("Assistir juntos").

## Escopo
- Adicionar `'watchparty'` em `ROOM_TYPES` no `app/server.js`.
- Permitir selecionar **"Assistir juntos"** ao criar uma sala rápida (`app/public/index.html`, `home.js`) e em salas fixas (`/admin`).
- Inicializar a estrutura `watchParty` na sala em memória (`liveRooms`) e suportar persistência da configuração em salas fixas.
- Atualizar `app/public/i18n.js` e `app/i18n-server.js` com os textos em `pt-BR` e `en`.

## Critérios de Aceite
- [ ] É possível criar uma sala `watchparty` pela tela inicial e pelo `/admin`.
- [ ] A sala abre normalmente com chat e voz habilitados (como em `together`).
- [ ] Todos os testes existentes em `app/test/rooms.test.js` e `app/test/i18n.test.js` continuam passando.
