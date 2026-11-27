#!/usr/bin/env bash
set -euo pipefail

# Token-efficient Flagsmith CLI audit script.
# Fetches ONLY {name, enabled, value} via --json --jq to minimize LLM context tokens.
# Supports both Flagsmith Cloud and self-hosted instances via FLAGSMITH_API_URL.

if ! command -v flagsmith >/dev/null 2>&1; then
  echo '{"error":"flagsmith CLI not found. Install via: npm install -g @flagsmith/cli"}' >&2
  exit 1
fi

# Safely load FLAGSMITH_* variables from .env.local if not already set in environment
if [ -z "${FLAGSMITH_API_KEY:-}" ] && [ -f ".env.local" ]; then
  while IFS='=' read -r key value; do
    case "$key" in
      FLAGSMITH_API_KEY|FLAGSMITH_API_URL|FLAGSMITH_ENVIRONMENT|FLAGSMITH_PROJECT|FLAGSMITH_SDK_API_URL)
        if [ -z "${!key:-}" ] && [ -n "$value" ]; then
          export "$key=${value%$'\r'}"
        fi
        ;;
    esac
  done < <(grep -v '^[[:space:]]*#' .env.local | grep '=')
fi

EXTRA_ARGS=()
if [ -n "${FLAGSMITH_API_URL:-}" ]; then
  EXTRA_ARGS+=(--api-url "$FLAGSMITH_API_URL")
fi

flagsmith flag list "${EXTRA_ARGS[@]}" --json --jq '[.[] | {name: .feature.name, enabled: .enabled, value: .feature_state_value}]'
