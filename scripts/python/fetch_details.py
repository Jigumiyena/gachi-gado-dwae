#!/usr/bin/env python3
"""Fetch KTO detail endpoints for every matched (strong, unique) content id.

Usage: python3 fetch_details.py [max_calls]
Caches data/raw/tour/detail/<service>/<action>/<contentid>.json
"""
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
RAW = os.path.join(ROOT, "data", "raw", "tour")
BASES = {"with": "KorWithService2", "pet": "KorPetTourService2"}
ACTIONS = {
    "with": {"common": "detailCommon2", "detail": "detailWithTour2"},
    "pet": {"common": "detailCommon2", "detail": "detailPetTour2"},
}


def call(svc, action, cid):
    key = os.environ.get("DATA_GO_KR_API_KEY", "")
    q = {"serviceKey": key, "MobileOS": "ETC", "MobileApp": "GachiGadoDwae", "_type": "json", "numOfRows": "5", "pageNo": "1", "contentId": cid}
    url = f"https://apis.data.go.kr/B551011/{BASES[svc]}/{ACTIONS[svc][action]}?" + urllib.parse.urlencode(q)
    for attempt in range(3):
        try:
            with urllib.request.urlopen(url, timeout=25) as r:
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
    max_calls = int(sys.argv[1]) if len(sys.argv) > 1 else 40
    m = json.load(open(os.path.join(ROOT, "data", "matched.json")))
    jobs = []
    for p in m["places"]:
        if p["grade"] not in ("A", "B"):
            continue
        for svc, cid in p["detailTargets"]:
            jobs.append((svc, "detail", cid))
            jobs.append((svc, "common", cid))
    seen = set(); uniq = []
    for j in jobs:
        if j not in seen:
            seen.add(j); uniq.append(j)
    done = 0
    for svc, action, cid in uniq:
        out = os.path.join(RAW, "detail", svc, action, cid + ".json")
        if os.path.exists(out) and os.path.getsize(out) > 20:
            continue
        if done >= max_calls:
            break
        os.makedirs(os.path.dirname(out), exist_ok=True)
        status, body = call(svc, action, cid)
        with open(out, "wb") as f:
            f.write(body)
        print(svc, action, cid, status, len(body), flush=True)
        done += 1
        time.sleep(0.25)
    remaining = sum(1 for svc, action, cid in uniq if not os.path.exists(os.path.join(RAW, "detail", svc, action, cid + ".json")))
    print("done", done, "remaining", remaining, "of", len(uniq))


if __name__ == "__main__":
    sys.exit(main())
