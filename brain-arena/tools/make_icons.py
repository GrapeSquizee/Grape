"""앱 아이콘 PNG 생성 스크립트.

사용법 (저장소 루트에서):
    python3 brain-arena/tools/make_icons.py

Pillow가 필요합니다: pip install pillow
"""
from pathlib import Path

from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "icons"
BG = (11, 10, 16)          # --bg
CARD = (212, 175, 55)      # --gold
DOT_A = (241, 237, 228)    # --text
DOT_B = (200, 36, 60)      # --crimson


def draw_icon(size: int, maskable: bool = False) -> Image.Image:
    scale = 4  # 슈퍼샘플링으로 가장자리를 부드럽게
    s = size * scale
    img = Image.new("RGBA", (s, s), BG if maskable else (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if not maskable:
        d.rounded_rectangle([0, 0, s - 1, s - 1], radius=int(s * 0.22), fill=BG)

    # 마스커블 아이콘은 안전 영역(중앙 80%) 안에 그린다.
    inset = s * (0.24 if maskable else 0.18)
    box = s - 2 * inset
    cell = box / 2
    gap = box * 0.06
    colors = [CARD, DOT_A, DOT_B, CARD]
    for i, color in enumerate(colors):
        r, c = divmod(i, 2)
        x0 = inset + c * cell + gap / 2
        y0 = inset + r * cell + gap / 2
        d.rounded_rectangle([x0, y0, x0 + cell - gap, y0 + cell - gap], radius=int(cell * 0.18), fill=color)
    return img.resize((size, size), Image.LANCZOS)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    draw_icon(192).save(OUT / "icon-192.png", optimize=True)
    draw_icon(512).save(OUT / "icon-512.png", optimize=True)
    draw_icon(512, maskable=True).save(OUT / "icon-maskable-512.png", optimize=True)
    print(f"아이콘 생성 완료: {OUT}")


if __name__ == "__main__":
    main()
