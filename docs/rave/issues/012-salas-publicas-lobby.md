---
title: "[M3] Criar diretório opcional de Salas Públicas (Lobby descoberta estilo Rave)"
labels: ["feat", "backend", "frontend", "milestone-3"]
milestone: "M3 - Modo Híbrido & Experiência Social"
priority: "P2"
---

## Contexto
No Rave, além de salas privadas com amigos, existem salas públicas que qualquer pessoa pode descobrir e entrar. No Overshoulder, isso deve ser **opt-in** para preservar a privacidade padrão de servidores pessoais.

## Escopo
- Adicionar configuração no `/admin`: **"Permitir salas públicas listadas"** (desligado por padrão).
- Permitir marcar uma sala `watchparty` como **Pública** ao criá-la (com título e categoria opcional).
- Criar endpoint `GET /api/public-rooms` retornando apenas salas públicas ativas (título, mídia atual, quantidade de participantes, link público).
- Exibir seção *"Salas abertas agora"* na tela inicial quando o recurso estiver ativo.

## Critérios de Aceite
- [ ] Por padrão, nenhuma sala aparece listada publicamente.
- [ ] Salas privadas nunca vazam no endpoint `/api/public-rooms` (coberto por teste em `security.test.js`).
- [ ] Salas públicas encerradas somem da listagem imediatamente.
