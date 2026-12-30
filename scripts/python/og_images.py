#!/usr/bin/env python3
"""OG 이미지(1200×630 PNG) 생성 — 글자와 벡터만 사용, 관광공사 사진 사용 안 함.

출력: public/og/*.png
"""
import glob
import json
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
REL = os.path.join(ROOT, "data", "release")
OUT = os.path.join(ROOT, "public", "og")
def _find_font():
    """OG 글꼴 경로 — 환경변수 OG_FONT 우선, 없으면 흔한 글꼴 위치에서 Noto Sans CJK KR을 찾는다."""
    env = os.environ.get("OG_FONT", "").strip()
    if env and os.path.exists(env):
        return env
    candidates = [
        os.path.join(ROOT, "assets", "fonts", "NotoSansCJKkr-Regular.ttf"),
        "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",
        "/usr/share/fonts/noto-cjk/NotoSansCJK-Regular.ttc",
        "/usr/share/fonts/google-noto-cjk/NotoSansCJK-Regular.ttc",
        "/Library/Fonts/NotoSansCJKkr-Regular.otf",
    ]
    for c in candidates:
        if os.path.exists(c):
            return c
    for pat in ("/usr/share/fonts/**/NotoSansCJK*", os.path.expanduser("~/.fonts/**/NotoSansCJK*"), os.path.expanduser("~/.local/share/fonts/**/NotoSansCJK*")):
        hits = sorted(glob.glob(pat, recursive=True))
        if hits:
            return hits[0]
    raise SystemExit("OG_FONT 경로를 지정하거나 Noto Sans CJK 글꼴을 설치하세요.")


FONT = _find_font()

W, H = 1200, 630
PAPER = (255, 252, 244)
PAPER_INNER = (242, 235, 221)
INK = (32, 40, 32)
GREEN = (21, 87, 66)
AMBER = (128, 69, 21)
MUTED = (83, 91, 86)
LINE = (105, 115, 108)
DANGER = (137, 60, 50)

BADGE_COLORS = {"confirmed": GREEN, "partial": AMBER, "unknown": MUTED, "restricted": DANGER}
BADGE_LABEL = {"confirmed": "자료 확인", "partial": "조건 확인", "unknown": "추가 확인 필요", "restricted": "이용 제한"}


def font(size):
    return ImageFont.truetype(FONT, size)


def wrap(draw, text, fnt, max_width):
    lines, cur = [], ""
    for ch in text:
        if ch == "\n":
            lines.append(cur)
            cur = ""
            continue
        test = cur + ch
        if draw.textlength(test, font=fnt) > max_width and cur:
            lines.append(cur)
            cur = ch
        else:
            cur = test
    if cur:
        lines.append(cur)
    return lines


def new_canvas():
    img = Image.new("RGB", (W, H), PAPER)
    d = ImageDraw.Draw(img)
    # ticket border
    d.rounded_rectangle((36, 36, W - 36, H - 36), radius=28, outline=LINE, width=3)
    # perforation
    y = H - 118
    x = 70
    while x < W - 70:
        d.line((x, y, x + 14, y), fill=LINE, width=3)
        x += 28
    # top-left brand tab
    d.rounded_rectangle((72, 72, 292, 122), radius=25, fill=GREEN)
    d.text((98, 80), "같이 가도 돼?", font=font(28), fill=(255, 255, 255), stroke_width=1, stroke_fill=(255, 255, 255))
    return img, d


def footer(d, text):
    d.text((72, H - 92), text, font=font(24), fill=MUTED)
    d.text((W - 72 - int(d.textlength("출처: GenRank.com · 한국관광공사", font=font(24))), H - 92), "출처: GenRank.com · 한국관광공사", font=font(24), fill=INK)


def badge_chip(d, x, y, badge, text):
    color = BADGE_COLORS.get(badge, MUTED)
    fnt = font(24)
    w = int(d.textlength(text, font=fnt)) + 34
    d.rounded_rectangle((x, y, x + w, y + 44), radius=22, outline=color, width=3, fill=PAPER_INNER if badge == "unknown" else PAPER)
    d.text((x + 17, y + 6), text, font=fnt, fill=color)
    return x + w + 12


def title_block(d, text, size, top=160, max_lines=3, max_width=W - 144):
    fnt = font(size)
    lines = wrap(d, text, fnt, max_width)[:max_lines]
    y = top
    for ln in lines:
        d.text((72, y), ln, font=fnt, fill=INK, stroke_width=1, stroke_fill=INK)
        y += int(size * 1.28)
    return y


def main():
    os.makedirs(OUT, exist_ok=True)
    snap = json.load(open(os.path.join(REL, "snapshot.json")))
    places = json.load(open(os.path.join(REL, "places.json")))
    questions = json.load(open(os.path.join(REL, "questions.json")))
    categories = json.load(open(os.path.join(REL, "categories.json")))
    week = snap["weekStart"]
    mv = snap["methodologyVersion"]
    foot = f"{week} 측정 주 · 한국어 지수 v{mv} · 자료 조회 {snap['collectedAt'][:10]}"

    # home
    img, d = new_canvas()
    d.text((72, 150), "AI가 추천한 곳,", font=font(64), fill=INK, stroke_width=1, stroke_fill=INK)
    d.text((72, 232), "우리 가족도 갈 수 있을까?", font=font(64), fill=INK, stroke_width=1, stroke_fill=INK)
    x = 72
    for b, t in (("confirmed", "자료 확인"), ("partial", "조건 확인"), ("unknown", "추가 확인 필요"), ("restricted", "이용 제한")):
        x = badge_chip(d, x, 350, b, t)
    d.text((72, 420), "휠체어 · 유모차 · 반려견 동행별 확인 사항과", font=font(30), fill=MUTED)
    d.text((72, 460), "“출발 전 한마디” 문의 문장을 만들어 드립니다.", font=font(30), fill=MUTED)
    footer(d, foot)
    img.save(os.path.join(OUT, "home.png"))

    # with
    comp = {
        "wheelchair": ("휠체어로 갈 수 있을까?", "입구부터 안쪽까지 이동할 수 있을까?"),
        "stroller": ("유모차와 함께 가기 전 확인할 곳", "유모차를 접지 않고 다닐 수 있을까?"),
        "dog": ("반려견 동반 여행지와 방문 조건", "어디까지 함께 들어갈 수 있을까?"),
    }
    for key, (t1, t2) in comp.items():
        img, d = new_canvas()
        title_block(d, t1, 62, top=170)
        d.text((72, 290), t2, font=font(32), fill=MUTED)
        d.text((72, 350), "GenRank.com AI 추천 여행지 × 한국관광공사 여행 정보", font=font(28), fill=GREEN)
        footer(d, foot)
        img.save(os.path.join(OUT, f"with-{key}.png"))

    # places
    for p in places:
        img, d = new_canvas()
        y = title_block(d, p["name"], 66, top=150)
        d.text((72, y + 8), f"{p['province'] or ''} {p['district'] or ''} · {p['address']}"[:60], font=font(26), fill=MUTED)
        x = 72
        cy = max(y + 70, 380)
        for c in ("wheelchair", "stroller", "dog"):
            a = p["assessments"][c]
            x = badge_chip(d, x, cy, a["badge"], f"{ {'wheelchair':'휠체어','stroller':'유모차','dog':'반려견'}[c] } {a['badgeLabel']}")
            if x > W - 260:
                x = 72
                cy += 56
        q = p["genrank"]["questionMentions"][0]["questionText"]
        d.text((72, cy + 66), f"AI 추천 질문: “{q[:38]}”", font=font(26), fill=GREEN)
        d.text((72, cy + 104), "공공자료에 나온 내용과 방문 전에 확인할 점을 나눠 보여드립니다.", font=font(26), fill=MUTED)
        footer(d, foot)
        img.save(os.path.join(OUT, f"place-{p['slug']}.png"))

    # questions
    for q in questions:
        img, d = new_canvas()
        d.text((72, 96), f"GenRank.com 추천 질문 · 고유 후보 {q['candidateEntityCount']}곳 · 공개 {len(q['publishedPlaceSlugs'])}곳", font=font(26), fill=GREEN)
        title_block(d, q["text"], 58, top=176, max_lines=3)
        d.text((72, 440), f"{q['modelCount']}개 AI 서비스 유효 응답 {q['okResponseCount']}/{q['responseCount']} · 상위 3위 국내 장소", font=font(28), fill=MUTED)
        footer(d, foot)
        img.save(os.path.join(OUT, f"question-{q['slug']}.png"))

    # categories
    for c in categories:
        img, d = new_canvas()
        d.text((72, 96), "GenRank.com 카테고리", font=font(26), fill=GREEN)
        title_block(d, c["name"], 70, top=176)
        d.text((72, 320), f"질문 {len(c['questions'])}개 · 공공데이터로 확인된 장소 {len(c['placeSlugs'])}곳", font=font(30), fill=MUTED)
        footer(d, foot)
        img.save(os.path.join(OUT, f"category-{c['key']}.png"))

    # static pages
    pages = {
        "findings": ("AI 추천 여행지에서 찾은 것", "출입구 안내 확인율 · 대여와 접근로 조건 · 유모차 대여와 통행 공백 · 반려견 동반 조건"),
        "method": ("방법론", "여행지와 동행 정보를 대조하는 방법과 한계"),
        "sources": ("출처와 데이터", "GenRank.com API v2 · 한국관광공사 무장애·반려동물 여행 정보"),
        "status": ("갱신 상태", "측정 주 · 방법론 버전 · 자료 조회일 · 다음 검증 예정일"),
        "about": ("이용 안내", "AI가 추천한 곳, 우리 가족도 갈 수 있을까?"),
        "accessibility": ("접근성 안내", "색 대비 · 큰 글씨 · 키보드 이용"),
        "404": ("장소를 찾지 못했어요", "확인된 장소만 공개합니다."),
    }
    for key, (t1, t2) in pages.items():
        img, d = new_canvas()
        title_block(d, t1, 66, top=170)
        d.text((72, 290), t2[:52], font=font(30), fill=MUTED)
        footer(d, foot)
        img.save(os.path.join(OUT, f"{key}.png"))

    n = len([f for f in os.listdir(OUT) if f.endswith(".png")])
    print("generated", n, "og images in", OUT)


if __name__ == "__main__":
    main()
