---
title: "[M5] Criar App Desktop (Electron) com navegador interno estilo Rave e sync universal de vídeo"
labels: ["feat", "desktop", "sync", "milestone-5"]
milestone: "M5 - App Desktop & Conectores Self-Hosted"
priority: "P0"
---

## Contexto
Para suportar sites com login próprio e DRM (Netflix, MUBI, Prime Video, Disney+) exatamente como o Rave, precisamos de um App Desktop com navegador interno isolado onde cada usuário loga na sua conta localmente e o script de sincronização observa o elemento `<video>`.

## Escopo
- Criar pacote `desktop/` em Electron com interface **Cinema Dark + Neon sutil**.
- Layout dividido: Navegador interno (`<webview>` com sessão persistente) à esquerda + Sala do servidor (voz, chat, participantes, controles) à direita.
- Script `desktop/preload-sync.js` injetado no navegador interno para detectar `<video>` e sincronizar `play`, `pause`, `seeked`, `ratechange` e `url` com a sala.
- Barra de navegação rápida com atalhos (Netflix, MUBI, YouTube, Jellyfin, Plex, URL livre).
- Documentar build com Widevine (`castlabs/electron-releases`) para Linux/Windows/macOS.

## Critérios de Aceite
- [ ] App Desktop abre, conecta a qualquer servidor self-hosted e permite navegar em sites logados localmente.
- [ ] Play, pause e seek no `<video>` dentro do navegador interno são capturados e sincronizados via ponte IPC.
- [ ] Cookies/credenciais ficam estritamente no perfil local do Electron e nunca são enviados ao servidor.
