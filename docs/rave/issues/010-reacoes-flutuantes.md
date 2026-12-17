---
title: "[M3] Criar reações flutuantes em tempo real sobre o vídeo (estilo Rave)"
labels: ["feat", "frontend", "ux", "milestone-3"]
milestone: "M3 - Modo Híbrido & Experiência Social"
priority: "P1"
---

## Contexto
Uma marca registrada de apps de Watch Party como o Rave é poder reagir com emojis rápidos que sobem suavemente pela tela sem atrapalhar quem está assistindo.

## Escopo
- Criar `app/public/reactions.js` com barra de atalho rápido (🔥, 😂, ❤️, 😮, 👏, 💀).
- Enviar reações via LiveKit Text Stream (`topic: 'reaction'`) com rate-limit local (máx. 3/s por usuário).
- Renderizar animações CSS leves (`transform` + `opacity`) em camada `pointer-events: none` sobre o vídeo.
- Adicionar opção local *"Ocultar reações"* nas preferências da sala (salva em `localStorage`) e respeitar `prefers-reduced-motion`.

## Critérios de Aceite
- [ ] Clicar em uma reação exibe a animação em tempo real para todos na sala.
- [ ] Spam de cliques é limitado sem travar o navegador.
- [ ] Usuários podem desativar reações localmente sem afetar os outros.
