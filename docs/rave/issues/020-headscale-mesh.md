---
title: "[M5] Embutir Headscale (juanfont/headscale) com convites, solicitações e aprovação para PC/Celular"
labels: ["feat", "backend", "frontend", "mesh", "milestone-5"]
milestone: "M5 - App Desktop & Conectores Self-Hosted"
priority: "P0"
---

## Contexto
Permitir hospedar o servidor no próprio PC (Linux/Windows) e dar acesso seguro a amigos fora da rede local (Android, iOS, Windows, Linux, macOS) usando [juanfont/headscale](https://github.com/juanfont/headscale) embutido com fluxo de solicitação, envio de links e aprovação.

## Escopo
- Adicionar `docker-compose.headscale.yml` e `deploy/headscale/config.yaml`.
- Implementar módulo `app/headscale.js` (compatível com Headscale 0.25+, resolução automática de ID de usuário, `preauthkey`, solicitação/aprovação/recusa/poll).
- Criar página pública `/mesh` (`mesh.html` + `mesh.js`) e aba **Rede Mesh** no `/admin`.
- Documentar em `docs/rave/ADR-002-headscale-mesh.md`.

## Critérios de Aceite
- [x] Convidado solicita acesso em `/mesh` e recebe automaticamente chave e instruções para seu dispositivo após aprovação no `/admin`.
- [x] Anfitrião pode gerar chaves diretas e listar dispositivos conectados.
- [x] Testes automatizados cobrem todo o fluxo em `app/test/headscale.test.js`.
