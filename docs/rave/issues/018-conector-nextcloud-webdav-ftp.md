---
title: "[M5] Implementar Media Bridge: Conector Nextcloud / WebDAV e FTP / SFTP"
labels: ["feat", "backend", "frontend", "player", "milestone-5"]
milestone: "M5 - App Desktop & Conectores Self-Hosted"
priority: "P1"
---

## Contexto
Usuários sem Jellyfin/Plex muitas vezes guardam seus vídeos no **Nextcloud**, em servidores **WebDAV** ou em um servidor **FTP/SFTP**.

## Escopo
- Criar módulo `app/connectors/webdav.js` (compatível com Nextcloud WebDAV `remote.php/dav/files/...` e servidores WebDAV padrão: `PROPFIND` para listar pastas e `GET` com `Range` para streaming).
- Criar módulo `app/connectors/ftp.js` (listagem de diretórios e stream sob demanda via bridge autenticado).
- Proteção rigorosa contra SSRF e Path Traversal (`..`), com allowlist configurável no `/admin`.
- Explorador de arquivos integrado na UI de Watch Party filtrando arquivos de mídia suportados (`.mp4`, `.webm`, `.mkv`, `.m3u8`).

## Critérios de Aceite
- [ ] Anfitrião navega pastas do Nextcloud/WebDAV ou FTP e inicia um vídeo sincronizado para a sala inteira.
- [ ] Tentativas de Path Traversal ou acesso a IPs internos não autorizados são bloqueadas com `403`/`400`.
