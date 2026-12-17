---
title: "[M4] Hardening de segurança (validação de URLs, CSP, rate-limit) e tradução pt-BR/en"
labels: ["security", "i18n", "milestone-4"]
milestone: "M4 - Mobile PWA, Segurança & Qualidade"
priority: "P0"
---

## Contexto
Aceitar URLs enviadas por usuários e sincronizar estado em tempo real abre superfície de ataque (XSS, SSRF, DoS na fila/sync). Além disso, o Overshoulder exige 100% de paridade entre `pt-BR` e `en`.

## Escopo
- Criar validador centralizado de URLs de mídia no servidor:
  - Permitir apenas `https:` (e `http:` em `localhost`/LAN quando `TLS=local`).
  - Rejeitar `javascript:`, `data:`, `blob:`, `file:` e credenciais embutidas na URL.
  - Limitar tamanho de URLs e títulos, renderizando sempre via `textContent`.
- Aplicar rate limiting nos endpoints `/api/rooms/:id/watchparty/*`.
- Revisar cabeçalhos CSP no `server.js` e Caddyfile.
- Adicionar todas as strings novas em `app/public/i18n.js` e `app/i18n-server.js`.

## Critérios de Aceite
- [ ] Tentativas de injeção XSS via título/URL ou bypass de permissão falham com `400`/`403`.
- [ ] `app/test/i18n.test.js` passa sem nenhuma string sem tradução ou acento vazando em inglês.
- [ ] Varredura `./scripts/scan.sh` (Trivy) e `gitleaks` passam sem falhas.
