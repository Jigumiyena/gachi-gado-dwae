#!/usr/bin/env python3
"""Minimal Korea Tourism (data.go.kr) API fetcher for the two approved services.

Uses $DATA_GO_KR_API_KEY from the environment (vault). Never prints the key or full URL.
Usage: python3 tour_fetch.py <service: with|pet> <action: search|common|detail> <out_name> key=value ...
"""
import json
import os
import sys
import time
import urllib.parse
import urllib.request

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "data", "raw", "tour")

SERVICES = {
    "with": ("KorWithService2", {"search": "searchKeyword2", "common": "detailCommon2", "detail": "detailWithTour2"}),
    "pet": ("KorPetTourService2", {"search": "searchKeyword2", "common": "detailCommon2", "detail": "detailPetTour2"}),
}


def main():
    if len(sys.argv) < 4:
        print(__doc__, file=sys.stderr)
        return 2
    svc, action, name = sys.argv[1], sys.argv[2], sys.argv[3]
    params = dict(a.split("=", 1) for a in sys.argv[4:])
    key = os.environ.get("DATA_GO_KR_API_KEY", "")
    if not key:
        print("DATA_GO_KR_API_KEY_MISSING", file=sys.stderr)
        return 3
    base, actions = SERVICES[svc]
    q = {
        "serviceKey": key,
        "MobileOS": "ETC",
        "MobileApp": "GachiGadoDwae",
        "_type": "json",
        "numOfRows": "20",
        "pageNo": "1",
    }
    q.update(params)
    url = f"https://apis.data.go.kr/B551011/{base}/{actions[action]}?" + urllib.parse.urlencode(q)
    status = None
    body = b""
    for attempt in range(3):
        try:
            with urllib.request.urlopen(url, timeout=25) as r:
                status = r.status
                body = r.read()
            break
        except Exception as e:  # noqa: BLE001
            status = getattr(e, "code", None)
            if attempt == 2:
                print("request failed:", type(e).__name__, status)
                return 1
            time.sleep(1.5 * (attempt + 1))
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, name + ".json"), "wb") as f:
        f.write(body)
    meta = {"service": base, "action": actions[action], "params": {k: v for k, v in params.items()}, "http_status": status, "bytes": len(body)}
    with open(os.path.join(OUT, name + ".meta.json"), "w", encoding="utf-8") as f:
        json.dump(meta, f, ensure_ascii=False, indent=2)
    print(f"{name} {base}/{actions[action]} HTTP {status} {len(body)}B")
    return 0 if status == 200 else 1


if __name__ == "__main__":
    sys.exit(main())
