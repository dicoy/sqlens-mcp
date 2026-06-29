#!/usr/bin/env bash
set -euo pipefail
export NVM_DIR="$HOME/.nvm"
# shellcheck disable=SC1091
[ -s "$NVM_DIR/nvm.sh" ] && source "$NVM_DIR/nvm.sh"
PROJECT_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
nvm use --silent 2>/dev/null || true
npm --prefix "$PROJECT_ROOT" run demo
