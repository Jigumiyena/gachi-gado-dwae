#!/usr/bin/env python3
"""Fetch GenRank entity detail for filtered candidates (cached, throttled).

Usage: python3 collect_entities.py [max_calls]
Respects the 30 req/min limit with a 2.1 s gap and caches each entity under
data/raw/genrank/entities/<slug>.json so reruns skip existing files.
"""
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
RAW = os.path.join(ROOT, "data", "raw", "genrank")
ENTS = os.path.join(RAW, "entities")
BASE = "https://www.genrank.com/api/v2/"


def main():
    max_calls = int(sys.argv[1]) if len(sys.argv) > 1 else 60
    key = os.environ.get("GENRANK_API_KEY", "")
    if not key:
        print("GENRANK_API_KEY_MISSING")
        return 3
    cand = json.load(open(os.path.join(ROOT, "data", "candidates_filtered.json")))
    os.makedirs(ENTS, exist_ok=True)
    calls = 0
    failed = []
    for item in cand["keep"]:
        slug = item["slug"]
        out = os.path.join(ENTS, slug + ".json")
        if os.path.exists(out) and os.path.getsize(out) > 50:
            continue
        if calls >= max_calls:
            break
        url = BASE + "entities/" + urllib.parse.quote(slug) + "?language=ko"
        req = urllib.request.Request(url, headers={"Authorization": "Bearer " + key, "Accept": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=20) as r:
                body = r.read()
            with open(out, "wb") as f:
                f.write(body)
            calls += 1
            print("ok", slug, len(body))
        except urllib.error.HTTPError as e:
            failed.append((slug, e.code))
            with open(out, "wb") as f:
                f.write(e.read())
            calls += 1
            print("http", e.code, slug)
        except Exception as e:  # noqa: BLE001
            failed.append((slug, type(e).__name__))
            print("err", slug, type(e).__name__)
        time.sleep(2.1)
    remaining = sum(1 for it in cand["keep"] if not os.path.exists(os.path.join(ENTS, it["slug"] + ".json")))
    print("calls", calls, "remaining", remaining, "failed", failed[:5])
    return 0


if __name__ == "__main__":
    sys.exit(main())
