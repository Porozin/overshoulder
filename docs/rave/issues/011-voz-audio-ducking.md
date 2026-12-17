---
title: "[M3] Melhorar experiência de voz na Watch Party (indicador discreto + audio ducking opcional)"
labels: ["feat", "frontend", "audio", "milestone-3"]
milestone: "M3 - Modo Híbrido & Experiência Social"
priority: "P1"
---

## Contexto
Assistir filmes ou vídeos conversando por voz exige equilíbrio entre o volume da mídia e a voz dos amigos, além de saber quem está falando sem ocupar espaço do vídeo.

## Escopo
- Exibir pílula discreta no canto superior do palco mostrando o avatar/nome de quem está falando no momento (`ActiveSpeakersChanged` do LiveKit).
- Adicionar controles independentes de volume: **Volume do Vídeo** vs **Volume da Voz**.
- Implementar opção **Audio Ducking** (desligável): quando alguém fala no microfone, o volume do player sincronizado reduz suavemente (ex.: 40%) e volta ao normal 1s após o silêncio.

## Critérios de Aceite
- [ ] É possível ajustar separadamente o volume do vídeo e das vozes.
- [ ] Com audio ducking ativado, o vídeo abaixa suavemente quando um participante fala e retorna sem estalos.
- [ ] O indicador de quem fala não obstrui legendas na parte inferior do vídeo.
