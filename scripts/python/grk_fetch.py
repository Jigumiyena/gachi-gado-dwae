#!/usr/bin/env python3
"""Minimal GenRank API v2 fetcher (uses $GENRANK_API_KEY from the environment via vault).

Usage: python3 grk_fetch.py <out_name> <path-with-query> [--raw]
Writes data/raw/genrank/<out_name>.json and <out_name>.headers.json (safe subset only).
Never prints the key or the Authorization header.
"""
import json
import os
import sys
import time
import urllib.error
import urllib.request

BASE = "https://www.genrank.com/api/v2/"
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "data", "raw", "genrank")
SAFE_HEADERS = (
    "etag", "date", "content-type", "x-quota-limit", "x-quota-remaining",
    "x-quota-month-limit", "x-quota-month-remaining", "x-ratelimit-limit",
    "x-ratelimit-remaining", "x-ratelimit-reset", "x-genrank-stale", "retry-after", "cache-control",
)


def main():
    if len(sys.argv) < 3:
        print("usage: grk_fetch.py <out_name> <path>", file=sys.stderr)
        return 2
    name, path = sys.argv[1], sys.argv[2]
    key = os.environ.get("GENRANK_API_KEY", "")
    if not key:
        print("GENRANK_API_KEY_MISSING", file=sys.stderr)
        return 3
    url = BASE + path.lstrip("/")
    req = urllib.request.Request(url, headers={"Authorization": "Bearer " + key, "Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            status = r.status
            headers = dict(r.headers.items())
            body = r.read()
    except urllib.error.HTTPError as e:
        status = e.code
        headers = dict(e.headers.items())
        body = e.read()
    os.makedirs(OUT, exist_ok=True)
    safe = {k.lower(): v for k, v in headers.items() if k.lower() in SAFE_HEADERS}
    safe["http_status"] = status
    with open(os.path.join(OUT, name + ".json"), "wb") as f:
        f.write(body)
    with open(os.path.join(OUT, name + ".headers.json"), "w", encoding="utf-8") as f:
        json.dump(safe, f, ensure_ascii=False, indent=2)
    print(f"{name} HTTP {status} {len(body)}B quota_left={safe.get('x-quota-remaining')} month_left={safe.get('x-quota-month-remaining')} minute_left={safe.get('x-ratelimit-remaining')}")
    return 0 if status == 200 else 1


if __name__ == "__main__":
    sys.exit(main())
