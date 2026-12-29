# AgenticVaradhi Executable Examples Cookbook

All **18 core examples** run deterministically with **zero paid API keys** via:

```bash
npm run examples:smoke
```

## Cross-Language HTTP Integration Examples
- **Python 3 (`urllib`, zero external packages):** `python3 examples/python_http_integration.py` (reads a live or sample OpenAPI 3.1 endpoint).
- **cURL (`bash`):** `bash examples/curl_integration.sh` (queries manifest and OpenAPI discovery paths).

Every example uses synthetic data only, enforces deterministic security boundaries, and requires zero cleanup.
