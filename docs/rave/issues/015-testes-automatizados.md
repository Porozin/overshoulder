---
title: "[M4] Criar suíte de testes automatizados (API, segurança e Playwright multi-usuário)"
labels: ["test", "ci", "milestone-4"]
milestone: "M4 - Mobile PWA, Segurança & Qualidade"
priority: "P0"
---

## Contexto
Seguindo o padrão de engenharia do Overshoulder (`CLAUDE.md`), todo recurso novo deve vir acompanhado de testes automatizados que provem seu funcionamento e segurança.

## Escopo
- Criar `app/test/watchparty.test.js`:
  - Criação de sala `watchparty`, controle de playback, fila, reordenação, `skipVotes` e permissões `host` vs `everyone`.
- Expandir `app/test/security.test.js`:
  - URLs maliciosas (`javascript:`, `data:`), espectador tentando controlar sala `host-only`, rate-limit, salas privadas fora de `/api/public-rooms`.
- Expandir testes Playwright (`app/test/browser.test.js` ou `app/test/watchparty-browser.test.js`):
  - Abrir 2 navegadores na mesma sala `watchparty` reproduzindo `app/test/fixtures/fragmented.mp4`.
  - Verificar que `play`, `pause` e `seek` no anfitrião sincronizam o espectador com drift `< 0.5s`.
  - Verificar que um 3º navegador entrando no meio da reprodução já inicia sincronizado.

## Critérios de Aceite
- [ ] `./scripts/test.sh` executa toda a suíte (incluindo os novos testes de Watch Party) e sai com código `0` e `fail 0`.
