#!/usr/bin/env python3
"""Build the public release data for 「같이 가도 돼?」 from collected raw JSON.

Inputs (data/raw/**), outputs (data/release/*.json, data/review/*.json).
No network calls. No secrets. Every judgement is derived from stored API responses.

v1.2.1 (GPT 89회차 P1-11·P1-2 잔여 반영)
- classify_stepfree: 구간별 부정 표현(경사로 설치 안 됨·안 함·폐쇄·공사 중·이용 불가)과
  양쪽 경로 불가(계단·경사로 모두 불가)를 구분해 긍정 판정으로 뒤집히지 않게 한다.
  문장 순서와 무관하게 구간별로 판정하고, 명시적 시설 전체 접근 불가를 먼저 본다.
- 휠체어 공통 문의의 '이동이 제한되는 구간' 전제를 사실 기반 질문으로 바꾼다.

v1.1 (GPT 86회차 P0-1~P0-4 반영)
- 이동 관련 근거를 entrance(출입문) / approachRoute(출입구까지 접근로) / internalRoute(내부 이동, 자료 없음 → unknown) /
  verticalAccess(층간 이동)로 분리한다. 한국관광공사 무장애 자료의 route 항목은 "출입구까지" 접근로 안내이므로
  internalRoute는 항상 unknown이다.
- 판정 문구·배지 공개명을 86회차 권장안(자료 확인 / 조건 확인 / 추가 확인 필요 / 이용 제한)으로 바꾼다.
- 문의 문장은 원문에 직접 적힌 사실만 쓰고, conditional에서 장애물을 추론하지 않는다. 빈칸 괄호 템플릿을 없앤다.
- 평가 결과를 제한(restrictions) > 조건(conditions) > 확인(confirmed) > 추가 확인(missing) 순으로 나눠 담는다.
- 질문별 후보에 excluded 상태를 추가하고 분모를 검증한다.
- 발견 ③을 "유모차 대여 안내와 통행 조건 안내의 공백"으로 교체한다.
"""
import datetime as _dt
import json
import os
import re
from urllib.parse import quote

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
RAW = os.path.join(ROOT, "data", "raw")
REL = os.path.join(ROOT, "data", "release")
REV = os.path.join(ROOT, "data", "review")

GENRANK_BASE = "https://www.genrank.com/ko-kr"
JUDGMENT_NOTE = (
    "자료 확인은 해당 항목이 공공자료에 기재되어 있다는 뜻이며, "
    "시설 전체의 이용 가능성이나 방문 당일의 운영 상태를 보증하지 않습니다."
)

SLUGS = {
    "2932001": "paradise-city", "2662936": "lotte-resort-sokcho", "2662796": "solbeach-samcheok",
    "1798704": "lakai-sandpine", "2815362": "legoland-korea-resort", "142990": "kensington-hotel-pyeongchang",
    "137475": "oak-valley", "126715": "mona-yongpyong", "142766": "lotte-hotel-world",
    "741109": "camellia-hill", "2815627": "lotte-world-adventure-busan", "229901": "coex",
    "130284": "coex-aquarium", "2834048": "hiker-ground", "2589349": "seoul-botanic-park",
    "1934593": "mmca-seoul", "970138": "banpo-hangang-park", "129501": "naksan-park",
    "126122": "songdo-beach-busan", "126508": "gyeongbokgung", "125503": "jebudo",
    "126448": "iho-taeu-beach", "127722": "anmok-beach", "127866": "daecheon-beach",
    "126449": "jungmun-saekdal-beach", "125578": "korean-folk-village", "1605877": "gyeonggi-childrens-museum",
    "1917066": "aquaplanet-ilsan", "2575905": "achimgoyo-family-zoo", "407051": "semiwon",
}
CATEGORY_NAMES = {
    "places-accommodations": "호텔 및 숙박", "places-travel-attractions": "관광 명소",
    "places-travel-unesco": "유네스코 유산", "places-travel-islands": "섬",
    "places-travel-beaches": "해변", "places-travel-parks": "국립공원",
}
COMPANION_LABEL = {"wheelchair": "휠체어", "stroller": "유모차", "dog": "반려견"}
BADGE_LABEL = {"confirmed": "자료 확인", "partial": "조건 확인", "unknown": "추가 확인 필요", "restricted": "이용 제한"}

# ───────────────────────── classification (reviewed patterns) ─────────────────────────
CAVEATS = ("일부", "어려움", "제외", "모래", "단차가 있", "계단", "주의", "1대만", "동반자 도움", "흙길", "가능한 폭")
CAVEATS_ALL = CAVEATS + ("불가", "제한", "이하", "이상", "입수", "대형견", "개장", "계절")


def fact(state, text=None, field=None, source=None):
    f = {"state": state}
    if text:
        f["text"] = text
    if field:
        f["field"] = field
    if source:
        f["source"] = source
    return f


# 장애물 부재를 뜻하는 표현("계단 없이", "턱이 없어", "단차 없음")은 조건이 아니라 긍정 근거로 본다.
_NEGATED_OBSTACLE = re.compile(r"(계단|턱|단차)\s*(?:이|가|은|는|도)?\s*없(?:이|음|는|다|습니다|어|었|고)")
# "경사로 없음·미설치·설치되어 있지 않음·설치 안 됨/안 함·폐쇄·공사 중·이용 불가"처럼
# 경사로를 쓸 수 없다는 표현은 긍정 근거("경사로")로 읽지 않는다
# (GPT 87회차 7-6 A -> GPT 88회차 P1-8 -> GPT 89회차 P1-11에서 부정 표현을 확장).
_RAMP_UNAVAILABLE = re.compile(
    r"경사로\s*(?:가|는|도|를|로)?\s*(?:"
    r"없|미설치|미비|폐쇄|공사\s*중|사용\s*불가|이용\s*불가|"
    r"설치(?:가|되어)?\s*(?:안\s*(?:됨|되|함|했|하)|되지\s*않|되어\s*있지\s*않)"
    r")"
)
# 구간(계단·승강기·엘리베이터·경사로)이 이용 불가·금지·폐쇄·없음인 표현.
# "이용 불가"의 '이용'을 긍정 근거로 세지 않도록 부정 판정을 먼저 한다 (GPT 89회차 P1-11).
_ROUTE_UNAVAILABLE = re.compile(
    r"(?:계단|승강기|엘리베이터|경사로)\s*(?:로|를|은|는|이|가|의)?\s*[^,.;]{0,8}?"
    r"(?:불가|금지|폐쇄|공사\s*중|없|미설치|이용(?:이)?\s*어려움|통행\s*불가)"
)
# 시설 전체(일부가 아닌)에 대한 명시적인 휠체어 접근 불가 — 가장 먼저 본다 (GPT 89회차 P1-11 권장 우선순위 1).
_WHOLE_INACCESSIBLE = re.compile(
    r"휠체어[^,.;]{0,12}(?:접근|이용|출입|통행|진입)[^,.;]{0,6}불가"
)
_NEGATIVE_WORDS = ("불가", "금지", "이용 어려움", "통행 불가")
_POSITIVE_WORDS = ("접근 가능", "무단차", "경사로", "이동 가능", "연결", "출입가능", "접근가능", "설치")


def _stepfree_segments(t):
    return [s.strip() for s in re.split(r"[,.;。/]|그러나|하지만", t) if s.strip()]


def _segment_polarity(seg):
    """구간 문장 하나의 상태 — 부정을 긍정보다 먼저 본다."""
    if _RAMP_UNAVAILABLE.search(seg) or _ROUTE_UNAVAILABLE.search(seg):
        return "negative"
    if any(n in seg for n in _NEGATIVE_WORDS):
        return "negative"
    if any(p in seg for p in _POSITIVE_WORDS):
        return "positive"
    return "neutral"


def _is_route_negative(seg):
    return _segment_polarity(seg) == "negative"


def classify_stepfree(raw, field, source="with"):
    """출입구·접근로 문구 판정 — 순서와 무관하게 구간별로 보고, 긍정은 명시적 근거가 있을 때만 쓴다.

    우선순위 (GPT 89회차 P1-11 권장):
      1. 시설 전체에 대한 명시적 휠체어 접근 불가 → no (단 '일부' 한정은 제외)
      2. 구간별 부정 표현: 계단·경사로 양쪽 모두 불가 → no · 한쪽만 불가·부재·폐쇄 → conditional
      3. 부정 구간과 긍정 구간이 함께 있으면(순서 무관) → conditional
      4. 명시적 이용 제한(불가·금지 등) → no (단 '일부' 한정은 conditional)
      5. 주의 표현(일부·모래·계단 등) → conditional
      6. 명시적 긍정 근거 → yes
      7. 나머지 → unknown
    """
    t = (raw or "").strip()
    if not t:
        return fact("unknown", field=field, source=source)
    base = _NEGATED_OBSTACLE.sub(" ", t)
    segments = _stepfree_segments(base)
    pols = [_segment_polarity(s) for s in segments]
    neg_segs = [s for s, p in zip(segments, pols) if p == "negative"]
    pos_count = pols.count("positive")

    # 1) 시설 전체에 대한 명시적 접근 불가 (예: '계단으로 휠체어 접근 불가', '경사로 미설치로 휠체어 접근 불가')
    if _WHOLE_INACCESSIBLE.search(base) and "일부" not in base:
        return fact("no", t, field, source)

    # 2)~3) 구간별 부정 표현 — 양쪽 경로(계단·승강기 + 경사로)가 모두 불가면 이용 제한, 아니면 조건부
    if neg_segs:
        neg_vertical = any(("계단" in s or "승강기" in s or "엘리베이터" in s) for s in neg_segs)
        neg_ramp = any(("경사로" in s or "우회" in s) for s in neg_segs)
        if neg_vertical and neg_ramp and pos_count == 0:
            return fact("no", t, field, source)
        return fact("conditional", t, field, source)

    # 4) 명시적 이용 제한을 조건 표현보다 먼저 처리한다. 단, "일부"로 한정된 제한은 조건부.
    if any(n in base for n in _NEGATIVE_WORDS) and "일부" not in base:
        return fact("no", t, field, source)
    # 5) 주의 표현
    if any(c in base for c in CAVEATS):
        return fact("conditional", t, field, source)
    # 6) 명시적인 긍정 근거
    if any(p in base for p in ("접근 가능", "무단차", "경사로", "이동 가능", "연결", "출입가능", "접근가능")):
        return fact("yes", t, field, source)
    return fact("unknown", t, field, source)  # unmatched phrasing → review queue


def classify_elevator(raw, field="elevator", source="with"):
    t = (raw or "").strip()
    if not t:
        return fact("unknown", field=field, source=source)
    if "없" in t and "엘리베이터" in t:
        return fact("no", t, field, source)
    if "엘리베이터" in t:
        return fact("yes", t, field, source)
    return fact("unknown", t, field, source)


def classify_has(raw, keywords, field, source="with"):
    t = (raw or "").strip()
    if not t:
        return fact("unknown", field=field, source=source)
    if any(n in t for n in ("불가", "중단", "미운영", "없음", "없습니다")):
        return fact("no", t, field, source)
    if "없" in t and "있음" not in t and "있" not in t.split("없")[0]:
        return fact("no", t, field, source)
    if all(k in t for k in keywords):
        return fact("yes", t, field, source)
    return fact("unknown", t, field, source)


def classify_pet_allowed(raw):
    t = (raw or "").strip()
    if not t:
        return fact("unknown", field="acmpyTypeCd", source="pet")
    if "전구역 동반가능" in t:
        return fact("yes", t, "acmpyTypeCd", "pet")
    if "일부구역" in t:
        return fact("conditional", t, "acmpyTypeCd", "pet")
    if "불가" in t or "금지" in t:
        return fact("no", t, "acmpyTypeCd", "pet")
    return fact("unknown", t, "acmpyTypeCd", "pet")


def classify_pet_conditions(pet):
    """Combine 가능 동물 / 필요 준비물 / 유의사항 into one condition fact."""
    cpam = (pet.get("acmpyPsblCpam") or "").strip()
    need = (pet.get("acmpyNeedMtr") or "").strip()
    etc = (pet.get("etcAcmpyInfo") or "").strip()
    parts = [x for x in [cpam, need, etc.replace("\n", " ")] if x]
    if not parts:
        return fact("unknown", field="acmpyPsblCpam+acmpyNeedMtr+etcAcmpyInfo", source="pet")
    text = " / ".join(parts)
    conditional = any(k in text for k in ("제외", "이하", "이상", "불가", "제한", "필수", "착용", "입마개", "초과", "개장", "대형견"))
    return fact("conditional" if conditional else "yes", text,
                "acmpyPsblCpam+acmpyNeedMtr+etcAcmpyInfo", "pet")


# ───────────────────────── text helpers (display) ─────────────────────────
def strip_boilerplate(t):
    t = (t or "").replace("_무장애 편의시설", "")
    t = re.sub(r"\(무장애 편의시설\)", "", t)
    t = re.sub(r"\)([가-힣])", r") \1", t)
    t = t.replace("일부구간", "일부 구간").replace("흙길구간", "흙길 구간").replace("개장시", "개장 시")
    t = re.sub(r"\s+", " ", t).strip()
    return t


def is_caveat(t):
    return any(k in t for k in CAVEATS_ALL)


def split_parenthetical(text):
    """Split a KTO clause: parenthetical caveats become their own clause, and a phrase
    after a closing parenthesis starts a new clause when it is a full sentence."""
    t = strip_boilerplate(text)
    if not t:
        return []
    clauses, buf = [], ""
    for part in re.split(r"(\([^)]*\))", t):
        if not part:
            continue
        if part.startswith("(") and part.endswith(")"):
            inner = part[1:-1].strip()
            if inner and is_caveat(inner):
                if buf.strip():
                    clauses.append(buf.strip())
                buf = ""
                clauses.append(inner)
            else:
                buf += part
        else:
            seg = part.strip()
            if not seg:
                continue
            if buf.strip() and buf.rstrip().endswith(")") and len(seg) >= 8:
                clauses.append(buf.strip())
                buf = seg
            else:
                buf += seg if buf.endswith(")") or not buf else " " + seg
    if buf.strip():
        clauses.append(buf.strip())
    return [c for c in clauses if c]


def split_pet_conditions(text):
    """Split combined pet condition text into small readable clauses."""
    t = (text or "").replace("\n", " / ")
    out = []
    for p in t.split("/"):
        p = p.strip().strip("-–").strip()
        if not p:
            continue
        for s in re.split(r"\s*[-–]\s+", p):
            s = s.strip()
            if not s:
                continue
            if "," in s and len(s) < 40 and "경우" not in s:
                for c in s.split(","):
                    c = c.strip()
                    if c and c != "기타":
                        out.append(c)
            else:
                out.append(s)
    return out


def naturalize(s):
    """Light cleanup only: no new facts, keep the source wording."""
    s = strip_boilerplate(s).strip(" -–")
    s = s.replace("원활한 이동 가능함", "원활하게 이동할 수 있어요")
    s = s.replace("접근 가능함", "접근할 수 있어요")
    s = s.replace("이동 가능함", "이동할 수 있어요")
    s = s.replace("이동 용이", "이동하기 쉬워요")
    s = s.replace("유료대여 가능함", "유료로 대여할 수 있어요")
    s = s.replace("무료대여 가능", "무료로 대여할 수 있어요")
    s = s.replace("대여가능", "대여할 수 있어요")
    s = s.replace("대여 가능", "대여할 수 있어요")
    s = s.replace("설치되어 있음", "설치되어 있어요")
    s = s.replace(")있음", ") 있음").replace(")없음", ") 없음")
    s = re.sub(r"있음$", "있어요", s)
    s = re.sub(r"없음$", "없어요", s)
    s = re.sub(r"가능함$", "가능해요", s)
    s = re.sub(r"가능$", "가능해요", s)
    s = re.sub(r"불가능$", "불가능해요", s)
    s = re.sub(r"불가$", "할 수 없어요", s)
    s = s.replace("동반 불가", "동반이 제한돼요")
    s = re.sub(r"\s+", " ", s).strip()
    if s and not s.endswith((".", "요", "다")):
        s += "."
    return s


PET_EXACT = {
    "흙길": "흙길 구간",
    "전 견종 동반 가능": "전 견종과 동반할 수 있어요.",
    "맹견 제외 전 견종 동반 가능": "맹견을 제외한 전 견종과 동반할 수 있어요.",
    "목줄 착용": "목줄을 착용해야 해요.",
    "입마개 착용": "입마개를 착용해야 해요.",
    "맹견의 경우, 입마개 착용 필수": "맹견은 입마개를 착용해야 해요.",
    "배변봉투 지참 및 배변처리 필수": "배변봉투를 지참하고 배변을 처리해야 해요.",
    "해변산책 상시가능": "해변 산책은 상시 가능해요.",
    "펫비치는 안내소에서 등록해야 동반 가능": "펫비치는 안내소에서 등록해야 동반할 수 있어요.",
    "해수욕장 개장시 제한될수있음": "해수욕장 개장 시에는 제한될 수 있어요.",
    "앉은키 1m 이상의 대형견 입장 제한": "앉은키 1m 이상의 대형견은 입장이 제한될 수 있어요.",
}


def naturalize_pet(clause):
    c = clause.strip()
    if c in PET_EXACT:
        return PET_EXACT[c]
    m = re.match(r"^(\d+(?:\.\d+)?\s?kg)\s*이하\s*동반\s*가능$", c)
    if m:
        return f"체중 {m.group(1)} 이하만 동반할 수 있어요."
    if c == "흙길구간 있음":
        return "흙길 구간이 있어요."
    if c.endswith("동반 불가"):
        base = c[: -len("동반 불가")].strip()
        return f"{base} 동반이 제한돼요."
    if c == "입수는 불가":
        return "입수는 할 수 없어요."
    if c.endswith("입수는 불가"):
        return c[: -len("입수는 불가")].strip() + " 입수는 할 수 없어요."
    if c == "바다 입수 불가능(펫비치내 해변가 산책만 가능)":
        return "바다 입수는 불가능해요(펫비치 안 해변가 산책만 가능)."
    if c.startswith("펫비치 구역 내에서만"):
        return "펫비치 구역 안에서만 해수욕할 수 있어요(견주 구명조끼 착용 필수)."
    return naturalize(c)


# ───────────────────────── venue (stay / outdoor / areas) ─────────────────────────
def venue_of(entity_type, name):
    t = (entity_type or "").lower()
    stay = t in ("resort", "hotel", "ski resort") and "themepark" not in t
    outdoor = any(k in t for k in ("beach", "park", "garden", "island", "arboretum", "zoo",
                                   "folk village", "palace", "amusement park", "themepark")) or any(
        k in name for k in ("해수욕장", "해변", "공원", "식물원", "수목원", "동물원", "궁", "민속촌", "섬"))
    if stay:
        areas = "객실과 식당"
    elif "amusement park" in t or "themepark" in t:
        areas = "주요 이용 시설"
    elif "aquarium" in t or "아쿠아리움" in name:
        areas = "전시 공간"
    elif "museum" in t or "박물관" in name or "미술관" in name:
        areas = "전시실"
    elif "garden" in t:
        areas = "정원"
    elif "beach" in t or "해수욕장" in name or "해변" in name:
        areas = "해변"
    elif "palace" in t or "folk village" in t or "궁" in name:
        areas = "주요 관람 구역"
    elif "zoo" in t or "동물원" in name:
        areas = "관람 구역"
    elif "convention" in t:
        areas = "전시장과 회의실"
    elif "park" in t or "arboretum" in t or "island" in t:
        areas = "주요 산책로"
    elif "식물원" in name:
        areas = "온실과 전시원"
    else:
        areas = "주요 이용 구역"
    return {"stay": stay, "outdoor": outdoor, "areas": areas, "kind": entity_type or "place"}


# ───────────────────────── badges (mirror of src/lib/badge.ts) ─────────────────────────
def needs_vertical_access(venue, e):
    """층간 이동(엘리베이터)을 따져야 하는 장소인지.
    - verticalAccess 기록이 있으면(있음/없음) true
    - 야외·단층형(해변·공원·섬·궁·산책형 동물원 등)이고 기록이 없으면 false (오작동 수정)
    - 실내 시설인데 기록이 없으면 null (확인 불가)
    """
    if e["verticalAccess"]["state"] in ("yes", "no"):
        return True
    if venue.get("outdoor"):
        return False
    return None


def badge_for(companion, e, matched, needs_vertical):
    if not matched:
        return "unknown"
    if companion == "dog":
        if any(e[k]["state"] == "conflict" for k in ("petAllowed", "petArea", "petConditions")):
            return "unknown"
        if e["petAllowed"]["state"] == "no":
            return "restricted"
        if e["petAllowed"]["state"] == "conditional":
            return "partial"
        allowed = e["petAllowed"]["state"] == "yes"
        area = e["petArea"]["state"] == "yes"
        if allowed and area and e["petConditions"]["state"] != "unknown":
            return "partial" if e["petConditions"]["state"] == "conditional" else "confirmed"
        if allowed:
            return "partial"
        return "unknown"

    route = e["approachRoute"] if companion == "wheelchair" else e["strollerRoute"]
    if e["entrance"]["state"] == "conflict" or route["state"] == "conflict":
        return "unknown"
    if companion == "wheelchair":
        if e["entrance"]["state"] == "no" or route["state"] == "no":
            return "restricted"
        entrance_ok = e["entrance"]["state"] == "yes"
    else:
        # 유모차는 유모차 전용 통행(strollerRoute)에 제한이 명시된 경우에만 '이용 제한'. 휠체어 기준 출입구 제한을 옮기지 않는다 (GPT 87회차 7-6 B).
        if route["state"] == "no":
            return "restricted"
        entrance_ok = True
    if needs_vertical is True and e["verticalAccess"]["state"] == "no":
        if entrance_ok and route["state"] == "yes":
            return "partial"
    if (
        entrance_ok
        and route["state"] == "yes"
        and (needs_vertical is False or (needs_vertical is True and e["verticalAccess"]["state"] == "yes"))
    ):
        return "confirmed"
    if companion == "wheelchair":
        # 출입구 또는 접근로 중 하나라도 안내가 있으면 '조건 확인'
        if e["entrance"]["state"] in ("yes", "no", "conditional") or route["state"] in ("yes", "no", "conditional"):
            return "partial"
    else:
        # 유모차는 유모차 전용 통행 정보(strollerRoute)가 있을 때만 판정한다.
        # 휠체어 기준 출입구 문구는 참고 정보로만 쓴다.
        if route["state"] in ("yes", "no", "conditional"):
            return "partial"
    return "unknown"


# ───────────────────────── inquiry templates (mirror of src/lib/inquiry.ts) ─────────────────────────
def _approach_text(e):
    return (e["approachRoute"].get("text") or "") + " " + (e["entrance"].get("text") or "")


def make_inquiry(companion, e, venue=None):
    venue = venue or {"stay": False, "areas": "주요 이용 구역"}
    areas = venue["areas"]
    stay = bool(venue["stay"])
    verb = "숙박" if stay else "방문"

    if companion == "wheelchair":
        head = f"안녕하세요. 휠체어를 이용하는 가족과 {verb}하려고 합니다."
        ent = e["entrance"]["state"]
        app = e["approachRoute"]["state"]
        app_text = e["approachRoute"].get("text") or ""
        ent_text = e["entrance"].get("text") or ""
        both_text = ent_text + " " + app_text
        q = []
        if ent == "no" or app == "no":
            q.append("안내된 출입구는 휠체어로 이용하기 어렵다고 되어 있는데, 다른 출입구나 우회 경로가 있을까요?")
        elif app == "conditional" or ent == "conditional":
            if "동반자 도움" in both_text:
                place_word = areas if areas in both_text else ""
                if place_word:
                    q.append(f"{place_word}에서 동반자의 도움이 필요한 구간은 어디인가요?")
                else:
                    q.append("동반자의 도움이 필요한 구간은 어디인가요?")
                q.append("혼자 이동할 수 있는 다른 경로도 있을까요?")
            elif "흙길" in both_text:
                # 원문에 '흙길 구간'이 적힌 경우 그 구간의 통행 가능 여부 자체를 묻는다 (GPT 87회차 P0-C).
                q.append("흙길로 안내된 구간을 휠체어로 이동할 수 있을까요?")
                q.append("이동이 어려운 경우 이용할 수 있는 다른 경로가 있는지도 궁금합니다.")
            elif "1대만" in both_text or "폭" in both_text:
                q.append("휠체어 한 대만 지날 수 있는 폭이라고 되어 있는데, 폭이 넓은 휠체어도 통과할 수 있을까요?")
            else:
                # 조건부 판정이 '제한 구간이 있다'는 뜻은 아니므로 사실을 전제하지 않고 묻는다 (GPT 89회차 P1-2 잔여).
                q.append("휠체어로 이동하기 어려운 구간이 있을까요? 있다면 이용할 수 있는 다른 경로도 알려주세요.")
        else:
            q.append(f"주출입구에서 {areas}까지 계단 없이 이동할 수 있을까요?")
            if app == "unknown":
                q.append("출입구까지 턱이나 계단 없이 접근할 수 있을까요?")
        if len(q) < 2:
            if e["wheelchairRental"]["state"] == "unknown":
                q.append("휠체어 대여도 가능한지 궁금합니다.")
            elif e["accessibleRestroom"]["state"] == "unknown":
                q.append("이용 가능한 장애인 화장실이 있는지 궁금합니다.")
            elif e["accessibleParking"]["state"] == "unknown":
                q.append("장애인 주차 공간이 있는지 궁금합니다.")
            elif e["verticalAccess"]["state"] == "no":
                q.append("엘리베이터 없이 이동할 수 있는 경로가 있을까요?")
        return " ".join([head] + q[:2])

    if companion == "stroller":
        head = f"안녕하세요. 유모차를 가지고 {verb}하려고 합니다."
        q = [f"입구부터 {areas}까지 유모차를 접지 않고 이동할 수 있을까요?"]
        if e["strollerRental"]["state"] == "yes":
            # 원문이 '유모차 대여'처럼 항목명만 적힌 경우 '대여 가능하다고 안내'로 확대하지 않는다 (GPT 88회차 P1-2).
            rental_text = e["strollerRental"].get("text") or ""
            explicitly_available = bool(re.search(r"대여\s*가능", rental_text)) and not re.search(r"불가능|대여\s*불가|대여\s*중단", rental_text)
            if explicitly_available:
                q.append("방문 예정일에도 유모차를 대여할 수 있을까요?")
            else:
                q.append("유모차 대여 안내를 봤는데, 방문 예정일에도 대여할 수 있을까요?")
        elif e["nursingRoom"]["state"] == "unknown":
            q.append("수유실이 있는지 궁금합니다.")
        return " ".join([head] + q[:2])

    # dog
    head = f"안녕하세요. 반려견과 {verb}하려고 합니다."
    allowed = e["petAllowed"]["state"]
    cond_text = e["petConditions"].get("text") or ""
    if allowed == "unknown":
        if stay:
            # 반려견 자료가 없는 숙소는 객실 존재 여부를 먼저 묻는다 (GPT 88회차 P1-2).
            return " ".join([head, "반려견 동반이 가능한 객실이 있을까요?", "가능하다면 체중·견종 기준과 추가 요금도 알려주세요."])
        return " ".join([head, "동반 가능한 구역과 체중·견종 제한이 있을까요?", "이동장이나 목줄 등 준비물도 알려주실 수 있을까요?"])
    if allowed == "no":
        return " ".join([head, "반려견 동반이 제한된다고 되어 있는데, 동반할 수 있는 예외 구역이나 조건이 있을까요?"])
    # allowed yes / conditional
    weight = re.search(r"(\d+(?:\.\d+)?\s?kg)\s*이하", cond_text)
    # 원문에 '펫비치 구역 내에서만 해수욕'과 '구명조끼'까지 적힌 경우에만 펫비치 물놀이 예외가 확인된 것으로 본다 (GPT 87회차 P0-C).
    petbeach_exception = "펫비치" in cond_text and ("구명조끼" in cond_text or "펫비치 구역 내에서만" in cond_text)
    if weight:
        # 체중 초과 반려견도 갈 수 있다고 전제하지 않는다 (GPT 87회차 P0-C, §11-10).
        date_word = "숙박 예정일" if stay else "방문 예정일"
        q = f"반려견은 체중 {weight.group(1)} 이하만 동반할 수 있다고 안내되어 있습니다. {date_word}에도 같은 기준이 적용되나요? 함께 들어갈 수 없는 구역이 있다면 알려주세요."
        return "안녕하세요. " + q
    if "실내" in cond_text and ("불가" in cond_text or "제한" in cond_text):
        indoor_target = "실내와 온실주제원은" if "온실주제원" in cond_text else "실내 공간은"
        q = f"{indoor_target} 반려견 동반이 제한된다고 안내되어 있는데, 현재 함께 이용할 수 있는 야외 구역과 주의사항을 알려주실 수 있을까요?"
    elif "입수" in cond_text and ("불가" in cond_text or "제한" in cond_text):
        if petbeach_exception:
            # 일반 입수 제한과 펫비치 예외를 한 묶음 문장으로 정돈한다 (GPT 88회차 P1-2).
            q = "일반 해변 구역에서는 반려견이 물에 들어갈 수 없고, 지정된 펫비치 구역에서만 해수욕할 수 있다고 안내되어 있습니다. 방문 예정일의 펫비치 운영 여부"
            if "등록" in cond_text:
                q += "와 안내소 등록 절차"
            if "구명조끼" in cond_text:
                q += ", 필요한 안전장비"
            q += "를 알려주실 수 있을까요?"
        else:
            q = "반려견은 물에 들어갈 수 없다고 안내되어 있는데, 함께 산책할 수 있는 구역과 지켜야 할 수칙을 알려주실 수 있을까요?"
    elif "대형견" in cond_text or "앉은키" in cond_text:
        q = "대형견 입장 제한이 있다고 되어 있는데, 함께 갈 수 있는 구역과 기준을 알려주실 수 있을까요?"
    elif allowed == "conditional":
        q = "일부 구역만 동반할 수 있다고 되어 있는데, 반려견이 함께 갈 수 있는 구역이 어디까지인지 알려주실 수 있을까요?"
    else:
        q = "전 구역 동반이 가능하다고 되어 있는데, 목줄이나 입마개 외에 더 준비해야 할 것이 있을까요?"
    extra = ""
    if ("개장" in cond_text or "계절" in cond_text) and not petbeach_exception and "개장" not in q:
        extra = " 방문 예정일에 입장이 제한되지는 않는지도 궁금합니다."
    return head + " " + q + extra


# ───────────────────────── assessment ─────────────────────────
FACT_LABEL = {
    "entrance": "출입구", "approachRoute": "접근로", "verticalAccess": "엘리베이터",
    "wheelchairRental": "휠체어 대여", "accessibleRestroom": "장애인 화장실", "accessibleParking": "장애인 주차",
    "strollerRental": "유모차 대여", "nursingRoom": "수유실",
    "assistanceDog": "보조견 안내",
}
MISSING_LABEL = {
    "approachRoute": "출입구까지의 접근 경로",
    "verticalAccess": "층간 이동 엘리베이터",
    "wheelchairRental": "휠체어 대여 가능 여부",
    "accessibleRestroom": "장애인 화장실",
    "accessibleParking": "장애인 주차",
    "strollerRental": "유모차 대여 가능 여부",
    "nursingRoom": "수유실",
    "accessibleRestroom_s": "장애인 화장실",
}


def _clauses_for_fact(comp_key, f):
    """Fact → (restrictions, conditions, confirmed) display clauses."""
    text = f.get("text") or ""
    if not text:
        return [], [], []
    state = f["state"]
    label = FACT_LABEL.get(comp_key, comp_key)
    out_r, out_c, out_y = [], [], []
    if comp_key in ("entrance", "approachRoute"):
        parts = split_parenthetical(text)
        for part in parts:
            if is_caveat(part):
                out_r.append(naturalize(part))
            else:
                (out_c if state == "conditional" else out_y).append(naturalize(part))
        return out_r, out_c, out_y
    # simple facility facts (caller prefixes the label)
    if state == "yes":
        out_y.append(naturalize(text))
    elif state == "no":
        out_r.append(naturalize(text))
    elif state == "conditional":
        out_c.append(naturalize(text))
    return out_r, out_c, out_y


def build_assessment(companion, e, matched, needs_vertical, venue):
    badge = badge_for(companion, e, matched, needs_vertical)
    areas = venue["areas"]
    restrictions, conditions, confirmed, missing, reference = [], [], [], [], []

    def add(lst, items):
        for x in items:
            if x and x not in lst:
                lst.append(x)

    if companion == "wheelchair":
        for k in ("entrance", "approachRoute", "internalRoute", "verticalAccess",
                  "wheelchairRental", "accessibleRestroom", "accessibleParking"):
            f = e[k]
            if f["state"] == "unknown":
                continue
            r, c, y = _clauses_for_fact(k, f)
            pre = lambda x: f"{FACT_LABEL[k]}: {x}"
            add(restrictions, [pre(x) for x in r]); add(conditions, [pre(x) for x in c]); add(confirmed, [pre(x) for x in y])
        # missing (priority: 내부 이동 → 접근로 → 대여 → 화장실 → 주차 → 층간 이동)
        missing.append(f"{areas}까지의 이동 경로")
        if e["approachRoute"]["state"] == "unknown":
            missing.append(MISSING_LABEL["approachRoute"])
        if e["wheelchairRental"]["state"] == "unknown":
            missing.append(MISSING_LABEL["wheelchairRental"])
        if e["accessibleRestroom"]["state"] == "unknown":
            missing.append(MISSING_LABEL["accessibleRestroom"])
        if e["accessibleParking"]["state"] == "unknown":
            missing.append(MISSING_LABEL["accessibleParking"])
        if needs_vertical is True and e["verticalAccess"]["state"] == "unknown":
            missing.append(MISSING_LABEL["verticalAccess"])
        elif needs_vertical is None:
            missing.append(MISSING_LABEL["verticalAccess"])
        scope = {"confirmed": "출입구·접근로", "partial": "일부 출입구·접근로", "unknown": "", "restricted": ""}[badge]
        headline = {
            "confirmed": "출입구와 접근로 안내가 있어요.",
            "partial": "일부 구간은 추가 확인이 필요해요.",
            "unknown": "이번 자료에서는 확인하지 못했어요.",
            "restricted": "안내된 출입구는 이용이 제한돼요.",
        }[badge]

    elif companion == "stroller":
        # 휠체어 기준 출입구 안내는 '참고 정보'로만 분리 표기한다 (P1: 유모차 참고 정보 분리).
        for k in ("entrance", "approachRoute"):
            f = e[k]
            if f["state"] == "unknown":
                continue
            r, c, y = _clauses_for_fact(k, f)
            add(restrictions, r); add(reference, c + y)
        for k in ("verticalAccess", "strollerRental", "nursingRoom"):
            f = e[k]
            if f["state"] in ("yes", "conditional", "no"):
                r, c, y = _clauses_for_fact(k, f)
                pre = lambda x: f"{FACT_LABEL[k]}: {x}"
                add(restrictions, [pre(x) for x in r]); add(conditions, [pre(x) for x in c]); add(confirmed, [pre(x) for x in y])
        if e["approachRoute"]["state"] != "unknown" or e["entrance"]["state"] != "unknown":
            reference.insert(0, "출입구 안내는 휠체어 접근을 기준으로 작성된 공공자료 문구예요.")
        missing.append("유모차를 접지 않고 이동할 수 있는 구역")
        if e["strollerRental"]["state"] == "unknown":
            missing.append(MISSING_LABEL["strollerRental"])
        if e["nursingRoom"]["state"] == "unknown":
            missing.append(MISSING_LABEL["nursingRoom"])
        scope = {"confirmed": "유모차 통행", "partial": "일부 통행", "unknown": "", "restricted": ""}[badge]
        headline = {
            "confirmed": "유모차 통행 조건이 자료에 확인됐어요.",
            "partial": "일부 구간은 추가 확인이 필요해요.",
            "unknown": "유모차 통행 조건은 추가 확인이 필요해요.",
            "restricted": "유모차 이용이 제한돼요.",
        }[badge]

    else:  # dog
        allowed = e["petAllowed"]["state"]
        if allowed == "conditional":
            conditions.append("일부 구역에서 반려견을 동반할 수 있어요.")
        elif allowed == "yes":
            conditions.append("전 구역에서 반려견을 동반할 수 있어요.")
        elif allowed == "no":
            restrictions.append("반려견 동반이 제한돼요.")
        if allowed != "unknown":
            for clause in split_pet_conditions(e["petConditions"].get("text") or ""):
                if is_caveat(clause):
                    add(restrictions, [naturalize_pet(clause)])
                else:
                    add(conditions, [naturalize_pet(clause)])
            # 입수 제한과 펫비치 해수욕 예외가 함께 있는 곳(대천해수욕장)은 제한과 예외를 한 묶음으로 읽히게 정리한다 (GPT 88회차 P1-2).
            if any("입수" in r for r in restrictions) and any("펫비치" in c and ("해수욕" in c or "구명조끼" in c) for c in conditions):
                restrictions[:] = ["일반 해변 구역에서는 반려견이 물에 들어갈 수 없어요." if "입수" in r else r for r in restrictions]
                need = []
                if any("등록" in c for c in conditions):
                    need.append("안내소 등록")
                if any("구명조끼" in c for c in conditions):
                    need.append("견주의 구명조끼 착용")
                paired = "반려견과의 해수욕은 지정된 펫비치 구역에서만 가능해요." + (" " + "과 ".join(need) + "이 필요해요." if need else "")
                merged, placed = [], False
                for c in conditions:
                    if "펫비치" in c:
                        if not placed:
                            merged.append(paired)
                            placed = True
                        continue
                    merged.append(c)
                conditions[:] = merged
        if e.get("petFacility") and e["petFacility"].get("state") == "yes":
            confirmed.append(f"반려견 이용 시설: {naturalize(e['petFacility'].get('text', ''))}")
        if allowed == "unknown":
            missing.append("반려동물 동반 정보")
            scope = ""
        else:
            cond_text = e["petConditions"].get("text") or ""
            if "실내" in cond_text and ("불가" in cond_text or "제한" in cond_text):
                missing.append("현재 이용할 수 있는 야외 구역")
            elif "입수" in cond_text:
                # 원문에 해수욕 예외(펫비치·구명조끼)가 있을 때만 물놀이 구역을 확인 항목으로 둔다 (GPT 87회차 P0-C).
                if "펫비치" in cond_text and ("구명조끼" in cond_text or "펫비치 구역 내에서만" in cond_text):
                    missing.append("펫비치 운영 여부와 등록·안전 조건")
                else:
                    missing.append("함께 산책할 수 있는 구역과 지켜야 할 수칙")
            elif allowed == "conditional":
                missing.append("반려견과 함께 갈 수 있는 구역과 입구")
            else:
                missing.append("방문 예정일의 동반 조건")
            scope = "전 구역 동반" if allowed == "yes" else ("일부 구역 동반" if allowed == "conditional" else "")
        headline = {
            "confirmed": "동반 조건이 자료에 적혀 있어요.",
            "partial": "동반 가능한 구역과 조건이 정해져 있어요.",
            "unknown": "이번 자료에서는 반려견 동반 정보를 확인하지 못했어요.",
            "restricted": "반려견 동반이 제한돼요.",
        }[badge]

    return {
        "badge": badge, "badgeLabel": BADGE_LABEL[badge], "scopeLabel": scope, "headline": headline,
        "restrictions": restrictions, "conditions": conditions, "confirmed": confirmed,
        "reference": reference, "missing": missing,
        "inquiry": make_inquiry(companion, e, venue), "note": JUDGMENT_NOTE,
    }


def detail_item(payload):
    try:
        body = payload["response"]["body"]
        it = body.get("items", {}).get("item") if body.get("items") else None
        if isinstance(it, list) and it:
            return it[0]
        return it if isinstance(it, dict) else None
    except Exception:  # noqa: BLE001
        return None


def clean_homepage(raw):
    """Extract the first http(s) URL from a KTO homepage string; otherwise '' (no verified link)."""
    t = (raw or "").strip()
    if not t:
        return ""
    m = re.search(r"https?://[A-Za-z0-9\-._~:/?#\[\]@!$&'()*+,;=%]+", t)
    if not m:
        return ""
    url = m.group(0).rstrip(".,);")
    return url


def latest_raw_mtime():
    latest = None
    for base, _dirs, files in os.walk(RAW):
        for fn in files:
            p = os.path.join(base, fn)
            try:
                mt = os.path.getmtime(p)
            except OSError:
                continue
            if latest is None or mt > latest:
                latest = mt
    if latest is None:
        return None
    d = _dt.datetime.fromtimestamp(latest).astimezone()
    return d.replace(microsecond=0).isoformat()


def main():
    os.makedirs(REL, exist_ok=True)
    os.makedirs(REV, exist_ok=True)
    bulk = json.load(open(os.path.join(RAW, "genrank", "questions_results_bulk.json")))
    runs = json.load(open(os.path.join(RAW, "genrank", "runs.json")))
    matched = json.load(open(os.path.join(ROOT, "data", "matched.json")))
    filt = json.load(open(os.path.join(ROOT, "data", "candidates_filtered.json")))

    week = bulk["meta"]["week_start"]
    mv = bulk["meta"]["methodology_version"]
    run = next((r for r in runs["runs"] if r["week_start"] == week and r["language"] == "ko" and r["scope"] == "national"), None)
    collected_at = latest_raw_mtime() or (bulk["meta"].get("generated_at") or "")

    # ── mentions per entity
    mentions = {}
    questions_out = []
    valid_responses = 0
    for r in bulk["results"]:
        q = r["question"]
        model_names = {m["model_id"]: m.get("name", m["model_id"]) for m in r["models"]}
        ent_candidates = set()
        for resp in r["responses"]:
            if resp.get("status") != "ok":
                continue
            valid_responses += 1
            seen_in_resp = {}
            for e in resp.get("entities", []):
                if e.get("role") == "answer" and 1 <= e.get("rank", 0) <= 3:
                    ent_candidates.add(e["slug"])
                    cur = seen_in_resp.get(e["slug"])
                    if cur is None or e["rank"] < cur:
                        seen_in_resp[e["slug"]] = e["rank"]
            for eslug, rank in seen_in_resp.items():
                ename = next((x["name"] for x in resp["entities"] if x["slug"] == eslug), eslug)
                mentions.setdefault(eslug, {"name": ename, "items": []})["items"].append(
                    {"questionSlug": q["slug"], "questionText": q["text"], "modelId": resp["model_id"],
                     "modelName": model_names.get(resp["model_id"], resp["model_id"]), "rank": rank})
        questions_out.append({
            "slug": q["slug"], "text": q["text"], "intent": q.get("intent"), "topic": q.get("topic"),
            "categories": q.get("categories", []), "genrankUrl": f"{GENRANK_BASE}/q/{q['slug']}",
            "weekStart": r["week_start"], "methodologyVersion": r["methodology_version"],
            "modelCount": len(r["models"]), "responseCount": len(r["responses"]),
            "okResponseCount": sum(1 for x in r["responses"] if x.get("status") == "ok"),
            "candidateEntityCount": len(ent_candidates), "candidateEntitySlugs": sorted(ent_candidates),
        })

    # ── places (grade A only are published with facility judgement)
    places_out = []
    for p in matched["places"]:
        if p["grade"] != "A":
            continue
        b = p["best"]
        cid = b["contentId"]
        targets = {tuple(t) for t in p["detailTargets"]}
        with_common = detail_item(json.load(open(os.path.join(RAW, "tour", "detail", "with", "common", cid + ".json")))) or {}
        with_detail = detail_item(json.load(open(os.path.join(RAW, "tour", "detail", "with", "detail", cid + ".json")))) or {}
        pet_cid = next((c for s, c in targets if s == "pet"), None)
        pet_detail = None
        if pet_cid:
            pet_detail = detail_item(json.load(open(os.path.join(RAW, "tour", "detail", "pet", "detail", pet_cid + ".json"))))

        raw = lambda k: (with_detail.get(k) or "").strip()
        e = {
            "entrance": classify_stepfree(raw("exit"), "exit"),
            "approachRoute": classify_stepfree(raw("route"), "route"),
            "internalRoute": fact("unknown", field="internalRoute(공공자료 항목 없음)", source="with"),
            "verticalAccess": classify_elevator(raw("elevator"), field="elevator"),
            "wheelchairRental": classify_has(raw("wheelchair"), ["대여"], "wheelchair"),
            "accessibleRestroom": classify_has(raw("restroom"), ["화장실"], "restroom"),
            "accessibleParking": classify_has(raw("parking"), ["주차"], "parking"),
            "strollerRental": classify_has(raw("stroller"), ["대여"], "stroller"),
            "nursingRoom": classify_has(raw("lactationroom"), ["수유실"], "lactationroom"),
            "strollerRoute": fact("unknown", field="route(유모차 전용 항목 없음)", source="with"),
            "petAllowed": fact("unknown", field="acmpyTypeCd", source="pet"),
            "petArea": fact("unknown", field="acmpyTypeCd", source="pet"),
            "petConditions": fact("unknown", field="acmpyPsblCpam+acmpyNeedMtr+etcAcmpyInfo", source="pet"),
            "assistanceDog": classify_has(raw("helpdog"), ["보조견"], "helpdog"),
        }
        if pet_detail:
            e["petAllowed"] = classify_pet_allowed(pet_detail.get("acmpyTypeCd"))
            e["petArea"] = e["petAllowed"] if e["petAllowed"]["state"] in ("yes", "conditional") else fact("unknown", field="acmpyTypeCd", source="pet")
            e["petConditions"] = classify_pet_conditions(pet_detail)
            if pet_detail.get("relaPosesFclty"):
                e["petFacility"] = fact("yes", pet_detail["relaPosesFclty"].strip(), "relaPosesFclty", "pet")
        # 유모차 전용 통행 항목은 공공자료에 없다. route 문구에 '유모차'가 실제로 있을 때만 분류한다.
        if raw("route") and "유모차" in raw("route"):
            e["strollerRoute"] = classify_stepfree(raw("route"), "route")

        name = with_common.get("title") or b["title"]
        venue = venue_of(p.get("entityType"), name)
        needs_vertical = needs_vertical_access(venue, e)
        assessments = {c: build_assessment(c, e, True, needs_vertical, venue) for c in ("wheelchair", "stroller", "dog")}

        ent = mentions.get(p["entitySlug"], {"name": p["entityName"], "items": []})
        items = ent["items"]
        qmap = {}
        for it in items:
            qm = qmap.setdefault(it["questionSlug"], {"questionSlug": it["questionSlug"], "questionText": it["questionText"], "bestRank": 9, "mentions": 0})
            qm["bestRank"] = min(qm["bestRank"], it["rank"])
            qm["mentions"] += 1
        mention_summary = sorted(qmap.values(), key=lambda x: (x["bestRank"], -x["mentions"]))

        addr = with_common.get("addr1") or b["addr"]
        extra_facts = []
        for k in ("handicapetc", "room", "auditorium", "braileblock", "brailepromotion", "audioguide", "guidehuman",
                  "signguide", "hearingroom", "bigprint", "videoguide", "publictransport", "ticketoffice", "promotion"):
            v = raw(k)
            if v:
                extra_facts.append({"field": k, "text": v})
        if pet_detail:
            for k, v in pet_detail.items():
                if k != "contentid" and isinstance(v, str) and v.strip():
                    extra_facts.append({"field": k, "text": v.strip()})

        homepage_raw = (with_common.get("homepage") or "").strip()
        homepage = clean_homepage(homepage_raw)
        place = {
            "id": cid,
            "slug": SLUGS.get(cid, "place-" + cid),
            "name": name,
            "entity": {"slug": p["entitySlug"], "name": p["entityName"], "type": p["entityType"],
                       "description": p["description"], "url": f"{GENRANK_BASE}/e/{quote(p['entitySlug'])}",
                       "genrankId": next((x.get("id") for r in bulk["results"] for x in r.get("entities", []) if x.get("slug") == p["entitySlug"]), None)},
            "address": addr,
            "province": b["candProv"], "district": b["candDist"],
            "lat": float(with_common.get("mapy")) if with_common.get("mapy") else (float(b["mapy"]) if b.get("mapy") else None),
            "lon": float(with_common.get("mapx")) if with_common.get("mapx") else (float(b["mapx"]) if b.get("mapx") else None),
            "tel": (with_common.get("tel") or "").strip(),
            "homepage": homepage,
            "homepageVerified": bool(homepage),
            "homepageRaw": homepage_raw,
            "contentTypeId": with_common.get("contenttypeid") or b.get("contentTypeId"),
            "overview": (with_common.get("overview") or "").replace("\\n", " ").replace("\n", " ").strip()[:400],
            "modifiedAt": with_common.get("modifiedtime") or "",
            "venue": venue,
            "needsVerticalAccess": needs_vertical,
            "tour": {"withContentId": cid, "petContentId": pet_cid,
                     "withUrl": "https://www.data.go.kr/data/15101897/openapi.do",
                     "petUrl": "https://www.data.go.kr/data/15135102/openapi.do", "detailFetchedAt": collected_at},
            "match": {"grade": p["grade"], "score": b["score"], "nameSim": b["nameSim"], "nameRel": b["nameRel"],
                      "provMatch": b["provMatch"], "distMatch": b["distMatch"], "regionHint": p["regionHint"],
                      "candidatesExamined": p["candidateCount"], "criteria": "이름 일치 + 후보 유일 + 지역(시도 또는 시군구) 일치 + 차단 조건 없음"},
            "genrank": {"entitySlug": p["entitySlug"], "entityUrl": f"{GENRANK_BASE}/e/{quote(p['entitySlug'])}",
                        "questionMentions": mention_summary, "mentionCount": len(items),
                        "questionCount": len(qmap), "bestRank": min((x["bestRank"] for x in mention_summary), default=None)},
            "evidence": e,
            "extraFacts": extra_facts,
            "assessments": assessments,
            "sources": {"weekStart": week, "methodologyVersion": mv,
                        "questionUrls": [f"{GENRANK_BASE}/q/{x['questionSlug']}" for x in mention_summary]},
        }
        places_out.append(place)

    places_out.sort(key=lambda x: (x["genrank"]["bestRank"] or 9, -x["genrank"]["mentionCount"], x["name"]))

    # ── findings (computed from real data; each finding states its own denominator scope)
    total = len(matched["places"])
    entrance_confirmed = [p for p in places_out if p["evidence"]["entrance"]["state"] in ("yes", "conditional")]
    rental = [p for p in places_out if p["evidence"]["wheelchairRental"]["state"] == "yes"]
    rental_gap = [p for p in rental if p["evidence"]["entrance"]["state"] != "yes" or p["evidence"]["approachRoute"]["state"] != "yes"]
    stroller_rental = [p for p in places_out if p["evidence"]["strollerRental"]["state"] == "yes"]
    # 발견 ③: '안내를 찾지 못했다'는 지표이므로 분자는 unknown만 센다 (conditional·no와 구분 — GPT 87회차 4-4).
    stroller_route_missing = [p for p in stroller_rental if p["evidence"]["strollerRoute"]["state"] == "unknown"]
    stroller_rental_explicit = [p for p in stroller_rental if "가능" in (p["evidence"]["strollerRental"].get("text") or "")]
    stroller_rental_wording_only = [p for p in stroller_rental if p not in stroller_rental_explicit]
    pet_places = [p for p in places_out if p["evidence"]["petAllowed"]["state"] != "unknown"]
    pet_conditioned = [p for p in pet_places if p["assessments"]["dog"]["restrictions"] or p["assessments"]["dog"]["conditions"]]
    matched_without_entrance = [p for p in places_out if p["evidence"]["entrance"]["state"] == "unknown"]

    # 발견 ⑤: AI 추천 문맥(질문)과 실제 동반 조건의 맥락 대조 (GPT 87회차 §6 질문 5)
    indoor_q_slug = "travel-attractions-best-general-2"
    indoor_places = [p for p in places_out if any(m["questionSlug"] == indoor_q_slug for m in p["genrank"]["questionMentions"])]
    indoor_pet = [p for p in indoor_places if p["evidence"]["petAllowed"]["state"] != "unknown"]
    indoor_pet_restricted = [p for p in indoor_pet if any("실내" in r for r in p["assessments"]["dog"]["restrictions"])]
    indoor_restriction_text = " / ".join(dict.fromkeys(r for p in indoor_pet_restricted for r in p["assessments"]["dog"]["restrictions"]))
    indoor_names = ", ".join(p["name"] for p in indoor_pet)
    stroller_all_unknown = len(stroller_rental) == len(stroller_route_missing)

    # 발견 ⑤ 사례 카드 — 대표 사례(실내 제한이 확인된 첫 장소, 현재 서울식물원)의 이름·근거 원문에서 파생한다 (v1.2 가독성 개편).
    def _josa(word, with_batchim, without_batchim):
        if not word:
            return ""
        ch = word[-1]
        has = 0xAC00 <= ord(ch) <= 0xD7A3 and (ord(ch) - 0xAC00) % 28 != 0
        return with_batchim if has else without_batchim

    case_place = indoor_pet_restricted[0] if indoor_pet_restricted else None
    ai_case = None
    if case_place:
        case_name = case_place["name"]
        case_rest = next((r for r in case_place["assessments"]["dog"]["restrictions"] if "실내" in r), "")
        rest_area = re.sub(r"(?:은|는)\s*동반이 제한돼요.*$", "", case_rest).strip()  # 예: '실내 및 온실주제원'
        ai_case = {
            "badgeLabel": f"{case_name} 사례",
            "lead": f"비를 피하려고 추천받은 {case_name} — 반려견의 {rest_area} 동반은 제한돼요." if rest_area else "",
            "points": [
                {"label": "AI 추천", "text": f"{case_name}{_josa(case_name, '은', '는')} 비 오는 날 가기 좋은 실내 명소를 묻는 AI 답변에 등장했어요."},
                {"label": "공공자료", "text": f"한국관광공사의 반려동물 동반 자료에는 ‘{case_rest}’라고 안내돼 있어요."},
                {"label": "방문 전 행동", "text": "비를 피하려는 일정이라면 방문 전에 반려견과 함께 이용할 수 있는 구역을 먼저 확인해 보세요."},
            ],
            "note": (
                "원래 질문에는 반려견이라는 조건이 없었기 때문에 AI 답변 자체를 오류라고 단정하지 않습니다. "
                "사용자의 추가 조건이 결합되었을 때 추천의 실용성이 달라질 수 있다는 점을 보여드립니다. "
                f"이 질문에서 공개한 장소 {len(indoor_places)}곳 중 반려견 자료를 확인한 곳은 {case_name} {len(indoor_pet)}곳이에요. "
                f"다른 {len(indoor_places) - len(indoor_pet)}곳의 동반 가능 여부는 판단하지 않았어요."
            ),
        }
    stroller_sentence = (
        f"유모차 대여 안내가 있는 {len(stroller_rental)}곳 모두에서 공공자료의 '접근로' 항목에 유모차 통행 조건이 별도로 명시되지 않았습니다."
        if stroller_all_unknown
        else f"유모차 대여 안내가 있는 {len(stroller_rental)}곳 중 {len(stroller_route_missing)}곳에서 공공자료의 '접근로' 항목에 유모차 통행 조건이 별도로 명시되지 않았습니다."
    )

    findings = [
        {"id": "entrance-coverage", "title": "출입구 안내 확인율",
         "numerator": len(entrance_confirmed), "denominator": total,
         "scope": f"국내 여행지 후보 {total}곳 전체",
         "short": "출입구 안내를 찾은 곳",
         "sentence": f"AI 답변에 등장한 국내 여행지 후보 {total}곳 중, 이번 대조에서 출입구 안내를 확인한 곳은 {len(entrance_confirmed)}곳이었습니다.",
         "extra": f"나머지 {total - len(entrance_confirmed)}곳은 같은 장소인지 확인하지 못했거나 관련 안내를 확인하지 못한 경우입니다. 실제 접근 가능 여부와는 다를 수 있습니다.",
         "definition": "대상(분모): 선정 질문 13개의 유효 AI 답변에서 role=answer, rank 1~3인 국내 개별 장소(중복 제거, 제외 규칙 적용 후 132곳). 분자: 그중 한국관광공사 무장애 여행 정보의 출입구(exit) 문구가 확인된 공개 장소.",
         "breakdown": [
             {"label": "국내 여행지 후보", "count": total},
             {"label": "동일 시설 자동 매칭(공개)", "count": len(places_out)},
             {"label": "출입구 안내 확인", "count": len(entrance_confirmed)},
             {"label": "매칭됐지만 출입구 안내 미확인", "count": len(matched_without_entrance)},
             {"label": "자동 공개 기준 미충족", "count": total - len(places_out)},
         ],
         "placeSlugs": [p["slug"] for p in entrance_confirmed]},
        {"id": "rental-route-gap", "title": "휠체어 대여 안내와 출입구·접근로 조건",
         "numerator": len(rental_gap), "denominator": len(rental),
         "scope": f"공개 장소 중 휠체어 대여 안내가 있는 {len(rental)}곳",
         "short": "대여 안내가 있어도 출입구·접근로를 더 확인해야 한 곳",
         "sentence": f"휠체어 대여 안내가 있는 {len(rental)}곳 중 {len(rental_gap)}곳은 출입구 또는 접근 경로에 조건이 있거나 관련 안내가 부족했습니다.",
         "extra": "대여 안내만으로 실제 이동 경로 전체를 판단하기는 어렵습니다. 이동 경로 항목은 출입구까지의 접근로 안내이며, 내부 이동은 별도 확인이 필요합니다.",
         "definition": "대상(분모): 공개 장소 중 무장애 자료의 휠체어(wheelchair) 항목에 '대여'가 적힌 곳. 분자: 그중 출입구(exit) 또는 접근로(route)가 '접근 가능'으로 명시되지 않은 곳(조건부 포함).",
         "breakdown": [],
         "placeSlugs": [p["slug"] for p in rental_gap]},
        {"id": "stroller-rental-gap", "title": "유모차를 빌릴 수 있어도, 어디까지 갈 수 있는지는 따로 확인해야 했어요",
         "numerator": len(stroller_route_missing), "denominator": len(stroller_rental),
         "scope": f"공개 장소 중 유모차 대여 안내가 있는 {len(stroller_rental)}곳",
         "short": "유모차 대여 안내는 있지만 '접근로' 항목에 통행 조건이 별도로 적혀 있지 않은 곳",
         "sentence": stroller_sentence,
         "extra": "이 수치는 공공자료의 '접근로'(route) 항목만 검사한 결과입니다. 엘리베이터 등 다른 항목에는 일부 유모차 이동 정보가 있을 수 있습니다(예: 아쿠아플라넷 일산 엘리베이터 안내 ‘유모차, 휠체어 이동 가능’). 유모차를 접지 않고 이동할 수 있는 구간과 실제 통행 가능 여부는 방문 전에 확인해 주세요.",
         "definition": "대상(분모): 공개 장소 중 무장애 자료의 유모차(stroller) 항목에 '대여'가 적힌 곳. 분자: 그중 유모차 전용 통행(strollerRoute) 상태가 unknown인 곳 — 즉 무장애 자료의 '접근로'(route) 문구에 '유모차'가 별도로 명시되지 않은 곳. strollerRoute는 route 문구에 '유모차'가 실제로 적힌 경우에만 채워지며, conditional(조건부 통행)과 no(통행 제한)는 unknown과 구분해 따로 집계한다.",
         "breakdown": [
             {"label": "유모차 대여 안내 있음", "count": len(stroller_rental)},
             {"label": "그중 '대여 가능'이 명시적으로 확인된 곳", "count": len(stroller_rental_explicit)},
             {"label": "대여 관련 표현만 있는 곳", "count": len(stroller_rental_wording_only)},
             {"label": "유모차 통행 조건이 '접근로' 항목에 별도 명시된 곳", "count": len(stroller_rental) - len(stroller_route_missing)},
             {"label": "유모차 통행 조건 미확인(unknown)인 곳", "count": len(stroller_route_missing)},
         ],
         "placeSlugs": [p["slug"] for p in stroller_route_missing]},
        {"id": "pet-conditions", "title": "반려견 동반 조건",
         "numerator": len(pet_conditioned), "denominator": len(pet_places),
         "scope": f"공개 장소 중 반려동물 동반 자료가 확인된 {len(pet_places)}곳",
         "short": "반려견 동반 자료에 별도 조건이 적힌 곳",
         "sentence": f"이번에 반려동물 동반 자료를 확인한 {len(pet_places)}곳 모두에 이용 구역이나 동반 조건이 따로 적혀 있었습니다.",
         "extra": f"공개 장소 {len(places_out)}곳 중 반려동물 동반 데이터로 대조된 곳은 이 {len(pet_places)}곳뿐입니다. 동반 가능 구역, 체중 제한, 목줄과 입마개, 등록 필요 여부, 계절에 따른 제한 등이 적혀 있습니다. 이 결과를 전국 반려견 동반 여행지 전체로 확대 해석하지 마세요.",
         "definition": "대상(분모): 공개 장소 중 한국관광공사 반려동물 동반여행 자료(detailPetTour2)가 확인된 곳. 분자: 동반 가능 구역이 일부이거나 체중·견종·준비물 등 조건이 적힌 곳.",
         "breakdown": [],
         "placeSlugs": [p["slug"] for p in pet_conditioned]},
        {"id": "ai-context-gap", "title": "비 오는 날 추천받은 여행지, 반려견과 실내에 들어갈 수 있을까요?",
         "questionSlug": indoor_q_slug, "companion": "dog", "caseSlug": "seoul-botanic-park",
         "numerator": len(indoor_pet_restricted), "denominator": len(indoor_pet),
         "scope": f"‘비 오는 날 가기 좋은 실내 명소 추천해 줘’ 질문의 공개 장소 {len(indoor_places)}곳 중 반려견 동반 자료가 확인된 {len(indoor_pet)}곳",
         "short": "AI가 비 오는 날 실내 명소로 추천한 곳의 반려견 동반 조건",
         "sentence": f"‘비 오는 날 가기 좋은 실내 명소 추천해 줘’ 질문의 공개 장소 {len(indoor_places)}곳 중 반려견 동반 자료가 확인된 곳은 {len(indoor_pet)}곳({indoor_names})이고, 공공자료에는 ‘{indoor_restriction_text}’라고 안내되어 있습니다.",
         "extra": f"서울식물원은 비 오는 날 방문할 실내 여행지를 묻는 AI 답변에 등장했습니다. 그런데 한국관광공사의 반려동물 동반 자료에는 실내와 온실주제원 동반 제한이 안내돼 있습니다. 비를 피하려는 일정이라면 방문 전에 반려견과 함께 이용할 수 있는 구역을 먼저 확인해야 합니다. 원래 질문에는 반려견이라는 조건이 없었기 때문에 AI 답변 자체를 오류라고 단정하지 않습니다. 사용자의 추가 조건이 결합되었을 때 추천의 실용성이 달라질 수 있다는 점을 보여드립니다. 나머지 공개 장소 {len(indoor_places) - len(indoor_pet)}곳은 이번 반려동물 동반 자료에서 같은 시설을 확인하지 못했습니다.",
         "definition": "대상(분모): ‘비 오는 날 가기 좋은 실내 명소 추천해 줘’ 질문의 공개 장소 중 한국관광공사 반려동물 동반여행 자료(detailPetTour2)로 동반 조건이 확인된 곳. 분자: 그중 공공자료에 실내·온실 등 실내 구역 동반 제한이 명시된 곳. AI 답변 자체의 오류가 아니라, 추가 조건(반려견 동반)이 결합되었을 때 이용 조건을 다시 확인해야 함을 보여 주는 사례다.",
         "case": ai_case,
         "breakdown": [
             {"label": "‘비 오는 날’ 질문 공개 장소", "count": len(indoor_places)},
             {"label": "반려견 동반 자료 확인", "count": len(indoor_pet)},
             {"label": "실내·온실주제원 동반 제한 확인", "count": len(indoor_pet_restricted)},
         ],
         "placeSlugs": [p["slug"] for p in indoor_pet_restricted]},
    ]

    # ── per-question candidate status (published / review / unmatched / excluded)
    excluded_map = {x["slug"]: x.get("reason", "제외 규칙") for x in filt.get("excluded", [])}
    published_entity_slugs = {p["entity"]["slug"]: p["slug"] for p in places_out}
    grade_by_entity = {p["entitySlug"]: p["grade"] for p in matched["places"]}
    for q in questions_out:
        cands = []
        for eslug in q["candidateEntitySlugs"]:
            name = (mentions.get(eslug) or {}).get("name") or eslug
            if eslug in excluded_map:
                cands.append({"slug": eslug, "entitySlug": eslug, "name": name, "status": "excluded", "reason": excluded_map[eslug]})
            elif eslug in published_entity_slugs:
                cands.append({"slug": published_entity_slugs[eslug], "entitySlug": eslug, "name": name, "status": "published"})
            elif grade_by_entity.get(eslug) in ("B", "C"):
                cands.append({"slug": eslug, "entitySlug": eslug, "name": name, "status": "review", "grade": grade_by_entity.get(eslug)})
            else:
                cands.append({"slug": eslug, "entitySlug": eslug, "name": name, "status": "unmatched"})
        q["candidates"] = cands
        q["excludedCount"] = sum(1 for c in cands if c["status"] == "excluded")
        q["comparisonTargetCount"] = len(cands) - q["excludedCount"]
        q["publishedCount"] = sum(1 for c in cands if c["status"] == "published")
        q["reviewCount"] = sum(1 for c in cands if c["status"] == "review")
        q["unmatchedCount"] = sum(1 for c in cands if c["status"] == "unmatched")
        q["publishedPlaceSlugs"] = [p["slug"] for p in places_out if any(qm["questionSlug"] == q["slug"] for qm in p["genrank"]["questionMentions"])]

    # ── categories
    cats = {}
    for q in questions_out:
        for k in q["categories"]:
            c = cats.setdefault(k, {"key": k, "name": CATEGORY_NAMES.get(k, k), "url": f"{GENRANK_BASE}/c/{k}",
                                    "questions": [], "placeSlugs": []})
            if q["slug"] not in c["questions"]:
                c["questions"].append(q["slug"])
    for p in places_out:
        for qm in p["genrank"]["questionMentions"]:
            q = next((x for x in questions_out if x["slug"] == qm["questionSlug"]), None)
            if not q:
                continue
            for k in q["categories"]:
                if p["slug"] not in cats[k]["placeSlugs"]:
                    cats[k]["placeSlugs"].append(p["slug"])
    categories_out = list(cats.values())

    next_check = (_dt.date.fromisoformat(week[:10]) + _dt.timedelta(days=8)).isoformat()
    bulk_headers = json.load(open(os.path.join(RAW, "genrank", "questions_results_bulk.headers.json")))
    consumed_bulk = 1000 - int(bulk_headers.get("x-quota-remaining", 0))

    snapshot = {
        "schemaVersion": 2, "language": "ko", "scope": "national", "weekStart": week, "methodologyVersion": mv,
        "runId": run["id"] if run else None, "runStatus": run["status"] if run else None,
        "generatedAt": bulk["meta"].get("generated_at"), "collectedAt": collected_at,
        "reviewedAt": None, "reviewState": "auto_match_only",
        "nextVerificationDate": next_check,
        "selectedQuestionSlugs": [q["slug"] for q in questions_out],
        "completedQuestionCount": sum(1 for q in questions_out if q["okResponseCount"] > 0),
        "validResponseCount": valid_responses, "modelCount": len(bulk["results"][0]["models"]),
        "models": [{"modelId": m["model_id"], "name": m.get("name"), "provider": m.get("provider"), "weight": m.get("weight")} for m in bulk["results"][0]["models"]],
        "selection": {"rankMin": 1, "rankMax": 3, "role": "answer", "language": "ko", "source": "GET /api/v2/questions/results (bulk, week pinned by response check)"},
        "counts": {
            "rawRank13EntityMentions": sum(len(v["items"]) for v in mentions.values()),
            "uniqueEntities": len(mentions), "excludedByRule": len(filt["excluded"]),
            "domesticCandidates": total, "gradeA": sum(1 for p in matched["places"] if p["grade"] == "A"),
            "gradeB": sum(1 for p in matched["places"] if p["grade"] == "B"),
            "gradeC": sum(1 for p in matched["places"] if p["grade"] == "C"),
            "gradeD": sum(1 for p in matched["places"] if p["grade"] == "D"),
            "publishedPlaces": len(places_out),
            "petMatchedPlaces": len(pet_places),
            "strollerRentalPlaces": len(stroller_rental),
        },
        "tour": {"withService": "KorWithService2", "petService": "KorPetTourService2", "fetchedAt": collected_at,
                 "detailCalls": 80, "searchCalls": 264},
        "quota": {"genrankConsumedTodayBulkHeader": consumed_bulk, "totalReported": 159,
                  "note": "일괄 질문 호출 직후 X-Quota-Remaining 헤더 기준과 후속 엔티티 조회까지 포함한 최종 보고 수치를 구분한다."},
        "judgmentNote": JUDGMENT_NOTE,
    }

    json.dump(snapshot, open(os.path.join(REL, "snapshot.json"), "w"), ensure_ascii=False, indent=1)
    json.dump(questions_out, open(os.path.join(REL, "questions.json"), "w"), ensure_ascii=False, indent=1)
    json.dump(places_out, open(os.path.join(REL, "places.json"), "w"), ensure_ascii=False, indent=1)
    json.dump(categories_out, open(os.path.join(REL, "categories.json"), "w"), ensure_ascii=False, indent=1)
    json.dump({"schemaVersion": 2, "weekStart": week, "methodologyVersion": mv, "findings": findings}, open(os.path.join(REL, "findings.json"), "w"), ensure_ascii=False, indent=1)

    # review artefacts
    queue = {"generatedAt": collected_at, "note": "자동 매칭 A등급 외 후보. B=사람 확인 필요, C=추가 검토, D=미매칭",
             "items": [{"entitySlug": p["entitySlug"], "entityName": p["entityName"], "grade": p["grade"],
                        "best": ({"title": p["best"]["title"], "contentId": p["best"]["contentId"], "score": p["best"]["score"],
                                  "nameSim": p["best"]["nameSim"], "addr": p["best"]["addr"], "blocked": p["best"]["blocked"],
                                  "reasons": p["best"]["reasons"]} if p.get("best") else None),
                        "regionHint": p["regionHint"]} for p in matched["places"] if p["grade"] != "A"]}
    approved = {"generatedAt": collected_at, "note": "자동 매칭 A등급(이름 일치+후보 유일+지역 일치+차단 없음). 사람 검수(V) 전 상태. 사람 승인은 이 파일이 아니라 data/review/manual_approved.json 같은 별도 파일에 기록한다.",
                "items": [{"entitySlug": p["entitySrc"] if "entitySrc" in p else p["entity"]["slug"], "contentId": p["id"], "name": p["name"],
                           "matchScore": p["match"]["score"], "nameSim": p["match"]["nameSim"], "provMatch": p["match"]["provMatch"],
                           "distMatch": p["match"]["distMatch"], "regionHint": p["match"]["regionHint"]["text"], "reviewer": "automated-rule-A"} for p in places_out]}
    json.dump(queue, open(os.path.join(REV, "queue.json"), "w"), ensure_ascii=False, indent=1)
    json.dump(approved, open(os.path.join(REV, "approved.json"), "w"), ensure_ascii=False, indent=1)
    json.dump({"generatedAt": collected_at, "items": filt["excluded"]}, open(os.path.join(REV, "rejected.json"), "w"), ensure_ascii=False, indent=1)

    print("snapshot counts:", json.dumps(snapshot["counts"], ensure_ascii=False))
    print("questions", len(questions_out), "places", len(places_out), "categories", len(categories_out))
    for f in findings:
        print(f"- {f['title']}: {f['numerator']}/{f['denominator']} | {f['sentence']}")
    print("\nBadges:")
    from collections import Counter
    for c in ("wheelchair", "stroller", "dog"):
        print(" ", c, Counter(p["assessments"][c]["badge"] for p in places_out))


if __name__ == "__main__":
    main()
