#!/usr/bin/env bash
# AgenticVaradhi cURL Integration Example
# Usage: bash examples/curl_integration.sh [http://127.0.0.1:4173]
set -euo pipefail
BASE_URL="${1:-http://127.0.0.1:4173}"
echo "Fetching Open Agentic Web manifest from ${BASE_URL}/agent-manifest.json ..."
curl -fsS "${BASE_URL}/agent-manifest.json" | head -c 500
echo ""
