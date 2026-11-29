"""
Builds images/share.jpg, the 1200x630 picture shown when someone shares a
link to the site (iMessage, Facebook, LinkedIn, etc.).

To change the covers shown, edit SHARE_COVERS (IDs from data/covers.json)
and run:  python scripts/make_share_image.py
"""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

BASE_DIR = Path(__file__).resolve().parent.parent
LARGE_DIR = BASE_DIR / "images" / "Large"
OUTPUT = BASE_DIR / "images" / "share.jpg"

SHARE_COVERS = [
    "jp-kawaguchiko--bridge--01",
    "tw-taipei--taipei-101--02",
    "jp-tokyo--great-wave--01",
    "us-nm-santa-fe--shield--02",
    "jp-nara--deer--01",
]

TITLE = "The Art Beneath Our Feet"
TAGLINE = "Where iron and design meet"
CAPTION = "Decorative manhole covers from Japan, Taiwan and the US Southwest"
DOMAIN = "sunrisefairway.com"

WIDTH, HEIGHT = 1200, 630
BACKGROUND = "#e8e0d2"
DARK = "#2f2a24"
MUTED = "#6b5f52"
RULE = "#c8b89f"

# Georgia matches the site; the others are fallbacks for machines without it.
FONT_CANDIDATES = {
    "bold": [
        "C:/Windows/Fonts/georgiab.ttf",
        "/System/Library/Fonts/Supplemental/Georgia Bold.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf",
    ],
    "italic": [
        "C:/Windows/Fonts/georgiai.ttf",
        "/System/Library/Fonts/Supplemental/Georgia Italic.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSerif-Italic.ttf",
    ],
    "regular": [
        "C:/Windows/Fonts/georgia.ttf",
        "/System/Library/Fonts/Supplemental/Georgia.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf",
    ],
}


def load_font(style, size):
    for path in FONT_CANDIDATES[style]:
        if Path(path).exists():
            return ImageFont.truetype(path, size)
    raise SystemExit(f"No {style} serif font found. Add one to FONT_CANDIDATES.")


def main():
    missing = [cid for cid in SHARE_COVERS if not (LARGE_DIR / f"{cid}.jpg").exists()]
    if missing:
        raise SystemExit(f"Cover image(s) not found in images/Large: {', '.join(missing)}")

    image = Image.new("RGB", (WIDTH, HEIGHT), BACKGROUND)
    draw = ImageDraw.Draw(image)

    draw.text((WIDTH / 2, 92), TITLE, font=load_font("bold", 64), fill=DARK, anchor="mm")
    draw.text((WIDTH / 2, 152), TAGLINE, font=load_font("italic", 34), fill=MUTED, anchor="mm")

    size, gap, top = 204, 20, 210
    left = (WIDTH - (len(SHARE_COVERS) * size + (len(SHARE_COVERS) - 1) * gap)) // 2

    for i, cover_id in enumerate(SHARE_COVERS):
        photo = Image.open(LARGE_DIR / f"{cover_id}.jpg").convert("RGB")
        photo = photo.resize((size, size), Image.LANCZOS)
        mask = Image.new("L", (size, size), 0)
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, size, size), 10, fill=255)
        image.paste(photo, (left + i * (size + gap), top), mask)

    draw.line((left, 470, WIDTH - left, 470), fill=RULE, width=2)
    caption_font = load_font("regular", 26)
    draw.text((WIDTH / 2, 520), CAPTION, font=caption_font, fill=DARK, anchor="mm")
    draw.text((WIDTH / 2, 566), DOMAIN, font=caption_font, fill="#8a7a63", anchor="mm")

    image.save(OUTPUT, quality=88, optimize=True)
    print(f"Saved {OUTPUT.relative_to(BASE_DIR)}")


if __name__ == "__main__":
    main()
