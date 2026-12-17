#!/usr/bin/env bash
set -euo pipefail

# Sincroniza o fork local com o GitHub (origin) e, se o GitHub CLI (gh) estiver
# autenticado, cria automaticamente o fork (se ainda não existir), labels,
# milestones e todas as 15 issues documentadas em docs/rave/issues/.

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_DIR"

GITHUB_USER="${GITHUB_USER:-Porozin}"
REPO_NAME="${REPO_NAME:-overshoulder}"
TARGET_REPO="${GITHUB_USER}/${REPO_NAME}"

echo "==> Repositório alvo: ${TARGET_REPO}"

if ! git remote get-url origin >/dev/null 2>&1; then
  git remote add origin "git@github.com:${TARGET_REPO}.git"
  echo "==> Remote 'origin' configurado para git@github.com:${TARGET_REPO}.git"
fi

if command -v gh >/dev/null 2>&1 && gh auth status >/dev/null 2>&1; then
  echo "==> GitHub CLI (gh) autenticado!"

  if ! gh repo view "$TARGET_REPO" >/dev/null 2>&1; then
    echo "==> Criando fork de dionatansimioni/overshoulder em ${TARGET_REPO}..."
    gh repo fork dionatansimioni/overshoulder --clone=false
    sleep 3
  fi

  echo "==> Habilitando Issues no fork ${TARGET_REPO}..."
  gh repo edit "$TARGET_REPO" --enable-issues >/dev/null 2>&1 || true

  echo "==> Enviando branch atual para origin..."
  git push -u origin main

  echo "==> Criando labels..."
  declare -A LABELS=(
    ["feat"]="0e8a16"
    ["backend"]="1d76db"
    ["frontend"]="5319e7"
    ["sync"]="d93f0b"
    ["player"]="fbca04"
    ["webrtc"]="006b75"
    ["ux"]="e99695"
    ["audio"]="c5def5"
    ["mobile"]="bfd4f2"
    ["security"]="b60205"
    ["i18n"]="0052cc"
    ["test"]="0e8a16"
    ["ci"]="ededed"
    ["milestone-1"]="c2e0c6"
    ["milestone-2"]="fef2c0"
    ["milestone-3"]="d4c5f9"
    ["milestone-4"]="f9d0c4"
    ["milestone-5"]="0e8a16"
    ["desktop"]="1d76db"
    ["mesh"]="006b75"
  )

  for label in "${!LABELS[@]}"; do
    gh label create "$label" --repo "$TARGET_REPO" --color "${LABELS[$label]}" --force >/dev/null 2>&1 || true
  done

  echo "==> Criando milestones..."
  for ms in \
    "M1 - Fundação & Motor de Sincronização" \
    "M2 - Fontes de Mídia & Fila Compartilhada" \
    "M3 - Modo Híbrido & Experiência Social" \
    "M4 - Mobile PWA, Segurança & Qualidade" \
    "M5 - App Desktop & Conectores Self-Hosted"; do
    gh api "repos/${TARGET_REPO}/milestones" -f title="$ms" >/dev/null 2>&1 || true
  done

  echo "==> Criando issues a partir de docs/rave/issues/*.md..."
  for file in docs/rave/issues/*.md; do
    title="$(sed -n 's/^title: "\(.*\)"/\1/p' "$file" | head -n1)"
    milestone="$(sed -n 's/^milestone: "\(.*\)"/\1/p' "$file" | head -n1)"
    labels_raw="$(sed -n 's/^labels: \[\(.*\)\]/\1/p' "$file" | head -n1 | tr -d '"' | tr -d ' ')"
    body="$(awk 'BEGIN{c=0} /^---$/{c++; next} c>=2{print}' "$file")"

    # Evita duplicar se já existir uma issue com o mesmo título
    if gh issue list --repo "$TARGET_REPO" --state all --search "\"${title}\" in:title" --json title --jq '.[].title' | grep -Fxq "$title"; then
      echo "    [já existe] $title"
      continue
    fi

    echo "    [criando]   $title"
    gh issue create \
      --repo "$TARGET_REPO" \
      --title "$title" \
      --body "$body" \
      --label "$labels_raw" \
      --milestone "$milestone" >/dev/null
  done

  echo "==> Tudo sincronizado em https://github.com/${TARGET_REPO} !"
else
  echo "==> Aviso: 'gh' (GitHub CLI) não encontrado ou não autenticado."
  echo "    Tentando apenas push via SSH para origin (git@github.com:${TARGET_REPO}.git)..."
  echo "    (Certifique-se de ter clicado em 'Fork' em https://github.com/dionatansimioni/overshoulder primeiro)"
  git push -u origin main
  echo ""
  echo "    Para criar as 15 issues automaticamente no GitHub depois:"
  echo "    1. Instale o GitHub CLI (ex: sudo pacman -S github-cli  ou  brew install gh)"
  echo "    2. Rode: gh auth login"
  echo "    3. Rode novamente: ./scripts/sync-github.sh"
fi
