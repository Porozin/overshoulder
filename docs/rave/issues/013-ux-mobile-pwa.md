---
title: "[M4] Otimizar UX Mobile/PWA para Watch Party (autoplay 1-toque, modo cinema e chat sobreposto)"
labels: ["feat", "frontend", "mobile", "milestone-4"]
milestone: "M4 - Mobile PWA, Segurança & Qualidade"
priority: "P1"
---

## Contexto
Muitos usuários do Rave assistem pelo celular. Como o Overshoulder já é um PWA instalável, o modo Watch Party precisa brilhar em telas pequenas.

## Escopo
- Layout vertical (retrato): vídeo no topo (16:9 fixo) + abas *Chat* / *Fila* / *Pessoas* abaixo.
- Layout horizontal (paisagem / fullscreen): vídeo ocupando 100% da tela com opção de chat translúcido retrátil na lateral direita.
- Tratamento robusto de autoplay mobile (iOS Safari / Android Chrome) com botão de entrada rápida que destrava áudio e sincroniza o tempo na hora.
- Manter tela acordada durante a reprodução usando `navigator.wakeLock` (quando suportado).

## Critérios de Aceite
- [ ] Assistir no celular em modo retrato e paisagem funciona sem barras quebradas ou corte de controles.
- [ ] Botão de destravar autoplay funciona em Android Chrome e iOS Safari.
- [ ] Screen Wake Lock evita que a tela apague enquanto o vídeo está tocando.
