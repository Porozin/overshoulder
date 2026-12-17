# ADR-001: Arquitetura Híbrida (App Desktop com Navegador Interno + Media Bridge Self-Hosted)

- **Status:** Aceito
- **Data:** 2026-12-17
- **Contexto:** O projeto evoluiu de um fork simples do Overshoulder para uma plataforma open-source de Watch Party com identidade própria, inspirada no [Rave](https://rave.io/pt), suportando tanto **serviços de streaming com login próprio/DRM** (Netflix, MUBI, Prime Video, Disney+) quanto **fontes self-hosted/abertas** (Jellyfin, Plex, Nextcloud, WebDAV, FTP, YouTube, HLS/MP4).

## Decisão

Adotar uma arquitetura em **3 camadas desacopladas** construídas sobre a base técnica do Overshoulder (LiveKit SFU + Node.js + Caddy):

1. **Core Server (`app/` — Node.js + LiveKit + Caddy):**
   - Mantém toda a infraestrutura de salas, voz em tempo real, chat, convites, moderação, E2EE, compartilhamento de tela (fallback) e o motor autoritativo de sincronização (`app/watchparty.js`).
   - Adiciona o **Media Bridge (Modo Servidor do Anfitrião)**: conectores server-side com proxy HTTP Range (`206 Partial Content`) para **Jellyfin, Plex, Nextcloud/WebDAV e FTP/SFTP**, permitindo que amigos assistam ao acervo do anfitrião **sem precisar criar conta** e **sem nunca expor tokens/senhas** ao navegador dos convidados.

2. **App Desktop (`desktop/` — Electron + Navegador Interno):**
   - Incorpora um **navegador interno isolado** (`<webview>` / `WebContentsView` com sessão persistente local) lado a lado com o painel social (voz, chat, fila, participantes).
   - Cada usuário faz login na sua própria conta (Netflix, MUBI, YouTube, Jellyfin Web, etc.) **localmente** — credenciais e cookies nunca saem da máquina do usuário.
   - Um script leve (`preload-sync.js`) observa o elemento `<video>` da página aberta e sincroniza `play`, `pause`, `seek` e `playbackRate` com o motor autoritativo da sala (`sync-engine.js`).
   - Para sites com Widevine DRM (Netflix, MUBI, Disney+), o empacotamento suporta `castlabs/electron-releases` (Electron com Widevine CDM).

3. **Web App / PWA (`app/public/`):**
   - Continua funcionando sem instalação no navegador e celular para **Media Bridge (Jellyfin/Plex/Nextcloud/FTP)**, **YouTube**, **HLS/MP4** e **Compartilhamento de Tela** (fallback universal).

## Consequências

- **Positivas:**
  - Experiência idêntica ou superior ao Rave, porém 100% open-source, self-hosted e com privacidade real.
  - Credenciais de streaming comercial ficam 100% locais no dispositivo de cada pessoa.
  - Amigos sem conta no Jellyfin/Nextcloud/FTP do anfitrião assistem com 1 clique via Media Bridge.
- **Trade-offs:**
  - Sites com DRM (Netflix/MUBI) exigem o App Desktop com Widevine (ou o fallback de Screen Share no Web App).
  - O Media Bridge consome banda de upload do servidor do anfitrião (diferente do modo conta própria, onde cada pessoa puxa direto da fonte).
