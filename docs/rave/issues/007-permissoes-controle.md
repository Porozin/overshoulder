---
title: "[M2] Adicionar modos de permissão de controle (Host-only, Colaborativo e Voto para Pular)"
labels: ["feat", "backend", "frontend", "milestone-2"]
milestone: "M2 - Fontes de Mídia & Fila Compartilhada"
priority: "P1"
---

## Contexto
Dependendo do grupo (amigos próximos vs. sala aberta), o anfitrião precisa decidir se todos podem controlar o vídeo ou apenas ele.

## Escopo
- Adicionar configuração `controlMode` na sala (`host` = somente anfitrião; `everyone` = todos podem dar play/pause/seek e adicionar à fila).
- Implementar mecanismo de **Votação para Pular (`skipVotes`)**: quando > 50% dos participantes presentes votam para pular o vídeo atual, a sala avança automaticamente para o próximo da fila.
- Exibir controles na aba *Pessoas* / *Ajustes da sala* para o anfitrião alternar o modo em tempo real.

## Critérios de Aceite
- [ ] No modo `host`, tentativas de play/pause/seek de espectadores são bloqueadas no servidor (`403`) e os controles ficam em modo somente leitura na UI.
- [ ] No modo `everyone`, qualquer participante controla o vídeo e o nome de quem pausou/pulou aparece em um toast discreto.
- [ ] Votação para pular funciona e reseta ao trocar de vídeo.
