---
title: "[M2] Adicionar suporte a streams HLS (.m3u8) e Vimeo"
labels: ["feat", "frontend", "player", "milestone-2"]
milestone: "M2 - Fontes de Mídia & Fila Compartilhada"
priority: "P2"
---

## Contexto
Expandir as fontes suportadas além de YouTube e MP4 direto, cobrindo streams adaptativos HLS (`.m3u8`) e vídeos do Vimeo.

## Escopo
- Implementar `app/public/players/hls.js` (usando suporte nativo no Safari/iOS e `hls.js` self-hosted em `/vendor/` nos demais navegadores).
- Implementar `app/public/players/vimeo.js` via Vimeo Player API.
- Detectar automaticamente o provedor pela URL colada na barra da Watch Party.

## Critérios de Aceite
- [ ] Links `.m3u8` reproduzem e sincronizam corretamente no Chrome, Firefox e Safari.
- [ ] Links `vimeo.com/<id>` carregam e sincronizam play/pause/seek.
- [ ] Dependência `hls.js` servida localmente sem CDN externa (compatível com self-hosting e segurança do Overshoulder).
