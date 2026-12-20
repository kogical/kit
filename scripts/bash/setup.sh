#!/usr/bin/env bash
# Check (or with --install, install) the tools needed to work in this repo.
#
# Usage:
#   scripts/bash/setup.sh            # check only, exit 1 if anything is missing
#   scripts/bash/setup.sh --install  # install missing tools via the system package manager
set -euo pipefail

install=false
case "${1:-}" in
  "") ;;
  --install) install=true ;;
  -h | --help)
    sed -n '2,6p' "$0" | sed 's/^# \{0,1\}//'
    exit 0
    ;;
  *)
    echo "error: unknown option: $1" >&2
    exit 2
    ;;
esac

missing=()

check_tool() {
  local bin="$1"
  local why="$2"
  if ! command -v "$bin" >/dev/null 2>&1; then
    missing+=("$bin")
    echo "missing: $bin ($why)"
  else
    echo "ok: $bin ($("$bin" --version 2>/dev/null | head -n1))"
  fi
}

check_tool git "version control and docs-check staleness warnings"
check_tool bun "runtime, package manager, linter, formatter, type checker, tests, build"
check_tool just "task runner for repository recipes"

if [[ ${#missing[@]} -eq 0 ]]; then
  exit 0
fi

if [[ "$install" != true ]]; then
  echo "Run scripts/bash/setup.sh --install (or install the missing tools manually)." >&2
  exit 1
fi

install_with_pm() {
  if command -v pacman >/dev/null 2>&1; then
    sudo pacman -S --needed "$@"
  elif command -v apt-get >/dev/null 2>&1; then
    sudo apt-get update && sudo apt-get install -y "$@"
  elif command -v dnf >/dev/null 2>&1; then
    sudo dnf install -y "$@"
  elif command -v brew >/dev/null 2>&1; then
    brew install "$@"
  else
    echo "error: no supported package manager found (pacman, apt-get, dnf, brew)" >&2
    exit 1
  fi
}

for tool in "${missing[@]}"; do
  case "$tool" in
    git) install_with_pm git ;;
    just) install_with_pm just ;;
    bun)
      echo "Installing bun via official installer..."
      curl -fsSL https://bun.sh/install | bash
      ;;
  esac
done
