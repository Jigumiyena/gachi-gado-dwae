#!/usr/bin/env python3
"""Match GenRank entities to Korea Tourism Organisation records (deterministic rules).

Rules mirror GPT 83 plan §2-4: normalise → score → forced blocks → grades.
Location evidence = GenRank entity description text (province / district hint)
vs the KTO record address (addr1). No address/coordinate exists on the GenRank
side, so the plan's address/coordinate points are only awarded when the KTO
record itself is internally consistent; grade A here needs name exactness,
uniqueness AND a matching province or district.
"""
import json
import os
import re
import unicodedata
from difflib import SequenceMatcher

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
RAW = os.path.join(ROOT, "data", "raw")

PROV = {
    "서울": "서울", "서울특별시": "서울", "부산": "부산", "부산광역시": "부산",
    "대구": "대구", "대구광역시": "대구", "인천": "인천", "인천광역시": "인천",
    "광주": "광주", "광주광역시": "광주", "대전": "대전", "대전광역시": "대전",
    "울산": "울산", "울산광역시": "울산", "세종": "세종", "세종특별자치시": "세종",
    "경기": "경기", "경기도": "경기", "강원": "강원", "강원도": "강원", "강원특별자치도": "강원",
    "충북": "충북", "충청북도": "충북", "충남": "충남", "충청남도": "충남",
    "전북": "전북", "전라북도": "전북", "전북특별자치도": "전북",
    "전남": "전남", "전라남도": "전남", "경북": "경북", "경상북도": "경북",
    "경남": "경남", "경상남도": "경남", "제주": "제주", "제주도": "제주", "제주특별자치도": "제주",
}
PROV_RE = "|".join(sorted(PROV, key=len, reverse=True))

BRANCH_RE = re.compile(r"(점|지점)$")


def nfkc(s):
    return unicodedata.normalize("NFKC", s or "").strip()


def strip_brackets(s):
    s = re.sub(r"\[[^\]]*\]", " ", s)
    s = re.sub(r"\([^)]*\)", " ", s)
    return s


def norm_name(s):
    s = strip_brackets(nfkc(s)).lower()
    return re.sub(r"[^0-9a-z가-힣]", "", s)


def bigram_dice(a, b):
    if not a or not b:
        return 0.0
    if a == b:
        return 1.0
    pa = {a[i:i + 2] for i in range(len(a) - 1)} or {a}
    pb = {b[i:i + 2] for i in range(len(b) - 1)} or {b}
    return 2 * len(pa & pb) / (len(pa) + len(pb))


def prov_of(addr):
    if not addr:
        return None
    first = addr.split()[0]
    return PROV.get(first) or PROV.get(first[:2])


def district_of(addr):
    if not addr:
        return None
    parts = addr.split()
    for p in parts[1:3]:
        m = re.match(r"^([가-힣]+?)(시|군|구)$", p)
        if m:
            return m.group(1) + ("시" if m.group(2) == "시" and len(m.group(1)) > 1 and len(m.group(1)) <= 2 else "")
    return None


def district_stem(d):
    if not d:
        return None
    return re.sub(r"(시|군|구)$", "", d)


def region_from_desc(desc):
    """Return (province short, district raw, matched_text) from free-text description."""
    if not desc:
        return None, None, None
    m = re.search(rf"({PROV_RE})\s*(특별자치도|특별시|광역시|도)?\s*([가-힣]{{2,6}}?(?:시|군|구))?", desc)
    if not m:
        return None, None, None
    prov = PROV.get(m.group(1))
    dist = m.group(3)
    return prov, dist, m.group(0)


def items_of(payload):
    try:
        body = payload["response"]["body"]
        it = body.get("items", {}).get("item") if body.get("items") else []
        if it is None:
            return []
        return it if isinstance(it, list) else [it]
    except Exception:  # noqa: BLE001
        return []


def score(source, cand, region):
    """source: entity; cand: KTO item; region: (prov, dist)."""
    sname = norm_name(source["name"])
    cname_raw = nfkc(cand.get("title", ""))
    cname = norm_name(cname_raw)
    reasons = []

    # -- name similarity with region-prefix containment (경주 불국사 ← 불국사)
    if sname and cname == sname:
        name_sim, name_rel = 1.0, "exact"
    elif sname and cname.endswith(sname) and 0 < len(cname) - len(sname) <= 4 and PROV.get(cname[:len(cname) - len(sname)][:2]) :
        name_sim, name_rel = 0.95, "region_prefix"
    else:
        name_sim, name_rel = bigram_dice(sname, cname), "similar"

    addr = " ".join(x for x in [cand.get("addr1", ""), cand.get("addr2", "")] if x).strip()
    cprov = prov_of(addr)
    cdist = district_of(addr)

    prov_match = bool(region[0] and cprov and region[0] == cprov)
    dist_match = bool(region[1] and cdist and district_stem(region[1]) == district_stem(cdist))

    # -- forced blocks
    src_branch = BRANCH_RE.search(norm_name(source["name"]).replace("점", "점"))
    if ("점" in cname_raw[-3:]) and not re.search(r"(점|지점)\s*$", strip_brackets(nfkc(source["name"])).strip()):
        # candidate is a branch (e.g. '경복궁 구월점') while entity is not
        reasons.append("BRANCH_MISMATCH")
    if any(sep in cname_raw for sep in ["·", " 및 "]):
        reasons.append("COMPOUND_CANDIDATE")
    if region[0] and cprov and region[0] != cprov:
        reasons.append("PROVINCE_CONFLICT")

    score_val = name_sim * 55
    if prov_match:
        score_val += 10
    if dist_match:
        score_val += 10
    # facility-type evidence unavailable → 0 (unknown is not filled in)
    return {
        "contentId": str(cand.get("contentid", "")),
        "title": cname_raw,
        "addr": addr,
        "contentTypeId": cand.get("contenttypeid"),
        "mapx": cand.get("mapx"),
        "mapy": cand.get("mapy"),
        "nameSim": round(name_sim, 3),
        "nameRel": name_rel,
        "candProv": cprov,
        "candDist": cdist,
        "provMatch": prov_match,
        "distMatch": dist_match,
        "score": round(score_val, 1),
        "blocked": len(reasons) > 0,
        "reasons": reasons,
    }


def main():
    cand = json.load(open(os.path.join(ROOT, "data", "candidates_filtered.json")))
    out = []
    for it in cand["keep"]:
        slug = it["slug"]
        ent_path = os.path.join(RAW, "genrank", "entities", slug + ".json")
        try:
            e = json.load(open(ent_path)).get("entity", {})
        except Exception:  # noqa: BLE001
            e = {"name": it["name"], "description": "", "aliases": []}
        desc = e.get("description") or ""
        prov, dist, rtext = region_from_desc(desc)
        region = (prov, dist)
        matches = []
        for svc in ("with", "pet"):
            p = os.path.join(RAW, "tour", "search", svc, slug + ".json")
            try:
                payload = json.load(open(p))
            except Exception:  # noqa: BLE001
                continue
            for c in items_of(payload):
                sc = score(e, c, region)
                sc["source"] = svc
                matches.append(sc)
        matches.sort(key=lambda x: (-x["score"], x["contentId"]))
        # per-service best for labelling
        best = matches[0] if matches else None
        strong = [m for m in matches if m["nameSim"] >= 0.95 and not m["blocked"]]
        # uniqueness across services on contentId
        uniq_ids = {m["contentId"] for m in strong}
        grade = "D"
        best_out = None
        if best and not best["blocked"]:
            margin = best["score"] - (matches[1]["score"] if len(matches) > 1 else 0)
            if best["nameSim"] >= 0.95 and best["score"] >= 55:
                if len(uniq_ids) == 1 and (best["provMatch"] or best["distMatch"]):
                    grade = "A"
                elif len(uniq_ids) == 1:
                    grade = "B"
                else:
                    grade = "C"
            elif best["nameSim"] >= 0.7:
                grade = "C"
            best_out = best
        elif matches:
            grade = "D"
            best_out = matches[0]

        # gather detail targets: all strong unique matches across with/pet
        detail_ids = sorted({(m["source"], m["contentId"]) for m in matches
                             if m["nameSim"] >= 0.9 and not m["blocked"]
                             and m["contentId"] in uniq_ids})
        out.append({
            "entitySlug": slug,
            "entityName": e.get("name") or it["name"],
            "entityType": e.get("type"),
            "description": desc,
            "aliases": e.get("aliases") or [],
            "regionHint": {"province": prov, "district": dist, "text": rtext},
            "grade": grade,
            "candidateCount": len(matches),
            "best": best_out,
            "alternatives": matches[1:4],
            "detailTargets": detail_ids,
        })

    summary = {}
    for r in out:
        summary[r["grade"]] = summary.get(r["grade"], 0) + 1
    json.dump({"schemaVersion": 1, "generatedAt": "2026-12-26", "summary": summary, "places": out},
              open(os.path.join(ROOT, "data", "matched.json"), "w"), ensure_ascii=False, indent=1)
    print("grades", summary, "total", len(out), "with detail targets", sum(1 for r in out if r["detailTargets"]))
    for r in out:
        if r["grade"] in ("B", "C"):
            b = r["best"]
            print(f" {r['grade']} {r['entityName']} → {b['title'] if b else None} | score {b['score'] if b else None} | sim {b['nameSim'] if b else None} | hint {r['regionHint']}")
    print('\n--- A list ---')
    for r in out:
        if r["grade"] == "A":
            b = r["best"]
            print(f" A {r['entityName']} → {b['title']} [{b['contentId']}] {b['source']} | {b['addr']} | hint {r['regionHint']['text']}")


if __name__ == "__main__":
    main()
