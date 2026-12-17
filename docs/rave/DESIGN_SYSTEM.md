# Design System — Cinema Dark + Neon Sutil

Identidade visual própria do aplicativo: **elegante, imersiva, foco absoluto no vídeo**, com superfícies escuras profundas de sala de cinema e acentos neon sutis apenas para estado ativo, foco e sincronização.

## 1. Paleta de Cores (Tokens CSS)

| Token | Valor | Uso |
|---|---|---|
| `--bg` | `#07090f` | Fundo principal (preto cinema azulado) |
| `--surface` | `#0e121d` | Painéis laterais, cards e modais |
| `--surface-elevated` | `#151b2b` | Inputs, botões secundários, itens de fila |
| `--border` | `rgba(255, 255, 255, 0.08)` | Bordas sutis de separação |
| `--text` | `#f1f5f9` | Texto principal de alto contraste |
| `--muted` | `#94a3b8` | Texto secundário, timestamps e legendas |
| `--accent` | `#7c5cff` | Ação primária (roxo neon cinematográfico) |
| `--accent-2` | `#22d3ee` | Status sincronizado / voz ativa (ciano neon sutil) |
| `--accent-glow` | `rgba(124, 92, 255, 0.28)` | Halo suave em foco e botões primários |
| `--danger` | `#f43f5e` | Ações destrutivas / desconectar / erro |
| `--success` | `#10b981` | Conectado / sincronizado |

## 2. Princípios de Interface

1. **Vídeo é o protagonista:** no palco principal, molduras, barras e controles recolhem ou ficam discretos (`rgba(14, 18, 29, 0.78)` com `backdrop-filter: blur(12px)`).
2. **Neon com moderação:** nunca saturar o fundo inteiro; o neon aparece em bordas ativas (`1px`), indicadores de *Ao vivo / Sincronizado*, anéis de quem está falando na voz e botões primários.
3. **Consistência Web ↔ Desktop:** o App Desktop (`desktop/`) e o Web App (`app/public/`) compartilham exatamente os mesmos tokens CSS para parecerem um único produto.
4. **Acessibilidade:** contraste mínimo AA, foco visível (`outline` ciano), respeito a `prefers-reduced-motion`.
