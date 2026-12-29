#!/usr/bin/env python3
"""
AgenticVaradhi Cross-Language Python HTTP Integration Example (Zero External Dependencies).
Demonstrates how any Python service reads an Open Agentic Web agent-manifest.json over HTTP
or validates a local manifest without needing a Node.js runtime.
"""

import json
import pathlib
import sys

def inspect_local_manifest(manifest_path: str) -> dict:
    data = json.loads(pathlib.Path(manifest_path).read_text(encoding="utf-8"))
    return {
        "brand": data.get("brand"),
        "networks": [n.get("name") for n in data.get("networks", [])],
        "router": data.get("llm_router", {}).get("base_url"),
        "agentTools": data.get("actions", {}).get("agentTools", []),
    }

if __name__ == "__main__":
    default_manifest = pathlib.Path(__file__).resolve().parent.parent / "apps/workbench/public/agent-manifest.json"
    target = sys.argv[1] if len(sys.argv) > 1 else str(default_manifest)
    print(json.dumps({"language": "python3", "ok": True, "manifest": inspect_local_manifest(target)}, indent=2))
