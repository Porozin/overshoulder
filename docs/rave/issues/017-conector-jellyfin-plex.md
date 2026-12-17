---
title: "[M5] Implementar Media Bridge: Conector Jellyfin e Plex (Modo Anfitrião + Conta Própria)"
labels: ["feat", "backend", "frontend", "player", "milestone-5"]
milestone: "M5 - App Desktop & Conectores Self-Hosted"
priority: "P0"
---

## Contexto
Permitir assistir filmes e séries de servidores **Jellyfin** e **Plex** diretamente na Watch Party, tanto no modo **Bridge do Anfitrião** (amigos assistem sem conta no servidor de mídia) quanto no modo conta própria.

## Escopo
- Criar módulo profundo `app/connectors/jellyfin.js` (autenticação por API key/token, listagem de bibliotecas/itens, resolução de stream HLS/MP4 e legendas).
- Criar módulo `app/connectors/plex.js` (conexão por token Plex, navegação de bibliotecas e stream direto/HLS).
- Endpoint seguro de proxy de mídia com suporte a `Range` (`206 Partial Content`) no `app/server.js`, validando token da sala LiveKit e sem nunca vazar a API key do Jellyfin/Plex para os clientes.
- Navegador visual de catálogo dentro da sala para escolher filmes/episódios sem sair da Watch Party.

## Critérios de Aceite
- [ ] Anfitrião conecta seu Jellyfin, escolhe um filme no catálogo e todos os convidados assistem sincronizados sem ter conta no Jellyfin.
- [ ] API key / credenciais do Jellyfin nunca aparecem em URLs ou respostas enviadas aos espectadores.
- [ ] Seek (HTTP Range) funciona instantaneamente em vídeos longos.
