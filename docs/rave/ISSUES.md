# Backlog e Issues — Overshoulder Watch Party (Estilo Rave)

Total de **15 issues** organizadas em **4 Milestones**. Cada issue está detalhada em `docs/rave/issues/` e pode ser criada automaticamente no GitHub usando `./scripts/sync-github.sh`.

---

## Milestone 1: Fundação & Motor de Sincronização (MVP Core) — ✅ Implementada

| # | Título | Status | Prioridade | Labels | Arquivo |
|---|---|---|---|---|---|
| 001 | Adicionar tipo de sala `watchparty` ("Assistir juntos") no backend e UI | ✅ Concluída | P0 (Crítica) | `feat`, `backend`, `frontend`, `milestone-1` | [001-tipo-sala-watchparty.md](issues/001-tipo-sala-watchparty.md) |
| 002 | Criar estado autoritativo de mídia e endpoints REST de controle no `server.js` | ✅ Concluída | P0 (Crítica) | `feat`, `backend`, `milestone-1` | [002-estado-midia-api.md](issues/002-estado-midia-api.md) |
| 003 | Implementar motor de sincronização (`sync-engine.js`) com calibração de relógio e correção de drift | ✅ Concluída | P0 (Crítica) | `feat`, `frontend`, `sync`, `milestone-1` | [003-motor-sincronizacao.md](issues/003-motor-sincronizacao.md) |
| 004 | Criar adaptador de Player HTML5 (`MP4/WebM`) e interface base de players | ✅ Concluída | P0 (Crítica) | `feat`, `frontend`, `player`, `milestone-1` | [004-player-html5.md](issues/004-player-html5.md) |

## Milestone 2: Fontes de Mídia & Fila Compartilhada — ✅ Implementada

| # | Título | Status | Prioridade | Labels | Arquivo |
|---|---|---|---|---|---|
| 005 | Integrar YouTube IFrame Player API (`players/youtube.js`) com sincronização completa | ✅ Concluída | P0 (Crítica) | `feat`, `frontend`, `player`, `milestone-2` | [005-player-youtube.md](issues/005-player-youtube.md) |
| 006 | Implementar fila compartilhada (Queue) com auto-avanço e reordenação | ✅ Concluída | P1 (Alta) | `feat`, `backend`, `frontend`, `milestone-2` | [006-fila-compartilhada.md](issues/006-fila-compartilhada.md) |
| 007 | Adicionar modos de permissão de controle (Host-only, Colaborativo e Voto para Pular) | ✅ Concluída | P1 (Alta) | `feat`, `backend`, `frontend`, `milestone-2` | [007-permissoes-controle.md](issues/007-permissoes-controle.md) |
| 008 | Adicionar suporte a streams HLS (`.m3u8`) e Vimeo | ✅ Concluída | P2 (Média) | `feat`, `frontend`, `player`, `milestone-2` | [008-suporte-hls-vimeo.md](issues/008-suporte-hls-vimeo.md) |

## Milestone 3: Modo Híbrido & Experiência Social (Estilo Rave)

| # | Título | Status | Prioridade | Labels | Arquivo |
|---|---|---|---|---|---|
| 009 | Implementar modo híbrido: alternância fluida entre Player Sincronizado e Compartilhamento de Tela | ⏳ Pendente | P0 (Crítica) | `feat`, `frontend`, `webrtc`, `milestone-3` | [009-modo-hibrido-tela.md](issues/009-modo-hibrido-tela.md) |
| 010 | Criar reações flutuantes em tempo real sobre o vídeo (estilo Rave) | ✅ Concluída | P1 (Alta) | `feat`, `frontend`, `ux`, `milestone-3` | [010-reacoes-flutuantes.md](issues/010-reacoes-flutuantes.md) |
| 011 | Melhorar experiência de voz na Watch Party (indicador discreto + audio ducking opcional) | ✅ Ducking implementado | P1 (Alta) | `feat`, `frontend`, `audio`, `milestone-3` | [011-voz-audio-ducking.md](issues/011-voz-audio-ducking.md) |
| 012 | Criar diretório opcional de Salas Públicas (Lobby descoberta estilo Rave) | ⏳ Pendente | P2 (Média) | `feat`, `backend`, `frontend`, `milestone-3` | [012-salas-publicas-lobby.md](issues/012-salas-publicas-lobby.md) |

## Milestone 4: Mobile PWA, Segurança, i18n & Testes

| # | Título | Prioridade | Labels | Arquivo |
|---|---|---|---|---|
| 013 | Otimizar UX Mobile/PWA para Watch Party (autoplay 1-toque, modo cinema e chat sobreposto) | P1 (Alta) | `feat`, `frontend`, `mobile`, `milestone-4` | [013-ux-mobile-pwa.md](issues/013-ux-mobile-pwa.md) |
| 014 | Hardening de segurança (validação de URLs, CSP, rate-limit) e tradução pt-BR/en | P0 (Crítica) | `security`, `i18n`, `milestone-4` | [014-seguranca-i18n.md](issues/014-seguranca-i18n.md) |
| 015 | Criar suíte de testes automatizados (API, segurança e Playwright multi-usuário) | P0 (Crítica) | `test`, `ci`, `milestone-4` | [015-testes-automatizados.md](issues/015-testes-automatizados.md) |

## Milestone 5: App Desktop (Navegador Interno), Conectores & Headscale Mesh

| # | Título | Status | Prioridade | Labels | Arquivo |
|---|---|---|---|---|---|
| 016 | Criar App Desktop (Electron) com navegador interno estilo Rave e sync universal de vídeo | ✅ Base + Sync Bridge | P0 (Crítica) | `feat`, `desktop`, `sync`, `milestone-5` | [016-desktop-navegador-interno.md](issues/016-desktop-navegador-interno.md) |
| 017 | Implementar Media Bridge: Conector Jellyfin e Plex (Modo Anfitrião + Conta Própria) | ✅ Jellyfin + Plex | P0 (Crítica) | `feat`, `backend`, `frontend`, `player`, `milestone-5` | [017-conector-jellyfin-plex.md](issues/017-conector-jellyfin-plex.md) |
| 018 | Implementar Media Bridge: Conector Nextcloud / WebDAV e FTP / SFTP | ✅ WebDAV + FTP | P1 (Alta) | `feat`, `backend`, `frontend`, `player`, `milestone-5` | [018-conector-nextcloud-webdav-ftp.md](issues/018-conector-nextcloud-webdav-ftp.md) |
| 019 | Aplicar identidade visual própria Cinema Dark + Neon sutil (Web App + Desktop) | ✅ Aplicado | P1 (Alta) | `feat`, `frontend`, `ux`, `milestone-5` | [019-identidade-cinema-dark.md](issues/019-identidade-cinema-dark.md) |
| 020 | Embutir Headscale (`juanfont/headscale`) com convites, solicitações e aprovação para PC/Celular | ✅ Concluída | P0 (Crítica) | `feat`, `backend`, `frontend`, `mesh`, `milestone-5` | [020-headscale-mesh.md](issues/020-headscale-mesh.md) |
