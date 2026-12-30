#!/usr/bin/env python3
"""Keyword search of the two Korea Tourism APIs for every filtered candidate.

Usage: python3 search_tour.py [max_entities]
Caches: data/raw/tour/search/<service>/<slug>.json
"""
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
TOUR = os.path.join(ROOT, "data", "raw", "tour")
BASES = {"with": "KorWithService2", "pet": "KorPetTourService2"}


def clean_keyword(name: str) -> str:
    k = re.sub(r"\s*[\(（][^)）]*[\)）]\s*", " ", name).strip()
    k = k.replace("&", " ").strip()
    return k or name


def call(svc, keyword):
    key = os.environ.get("DATA_GO_KR_API_KEY", "")
    q = {
        "serviceKey": key, "MobileOS": "ETC", "MobileApp": "GachiGadoDwae", "_type": "json",
        "numOfRows": "15", "pageNo": "1", "keyword": keyword,
    }
    url = f"https://apis.data.go.kr/B551011/{BASES[svc]}/searchKeyword2?" + urllib.parse.urlencode(q)
    req = urllib.request.Request(url)
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=25) as r:
                return r.status, r.read()
        except urllib.error.HTTPError as e:
            if attempt == 2:
                return e.code, e.read()
            time.sleep(1.5 * (attempt + 1))
        except Exception:  # noqa: BLE001
            if attempt == 2:
                return None, b""
            time.sleep(1.0 * (attempt + 1))
    return None, b""


def main():
    max_entities = int(sys.argv[1]) if len(sys.argv) > 1 else 40
    cand = json.load(open(os.path.join(ROOT, "data", "candidates_filtered.json")))
    done = 0
    for it in cand["keep"]:
        slug = it["slug"]
        outs = {svc: os.path.join(TOUR, "search", svc, slug + ".json") for svc in BASES}
        if all(os.path.exists(p) and os.path.getsize(p) > 20 for p in outs.values()):
            continue
        if done >= max_entities:
            break
        kw = clean_keyword(it["name"])
        for svc, out in outs.items():
            if os.path.exists(out) and os.path.getsize(out) > 20:
                continue
            os.makedirs(os.path.dirname(out), exist_ok=True)
            status, body = call(svc, kw)
            with open(out, "wb") as f:
                f.write(body)
            time.sleep(0.25)
        done += 1
        print("searched", done, slug, flush=True)
    remaining = 0
    for it in cand["keep"]:
        for svc in BASES:
            p = os.path.join(TOUR, "search", svc, it["slug"] + ".json")
            if not (os.path.exists(p) and os.path.getsize(p) > 20):
                remaining += 1
    print("entities this run", done, "missing files", remaining)


if __name__ == "__main__":
    sys.exit(main())
