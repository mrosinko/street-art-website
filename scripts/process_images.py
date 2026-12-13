"""
Builds the website's Large and Thumbs images from the original photos.

    python scripts/process_images.py           # manhole covers (default)
    python scripts/process_images.py plants    # Sonoran desert plants

Each collection has its own folders and its own sizing rules (see COLLECTIONS).
Only the chosen collection's Large/ and Thumbs/ folders are rebuilt.
"""

from pathlib import Path
from PIL import Image, ImageOps
import re
import sys

BASE_DIR = Path(__file__).resolve().parent.parent
IMAGES_DIR = BASE_DIR / "images"

JPEG_QUALITY = 82
IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png"}

# How each collection's images are made.
#
#   size   - pixel limit for the output
#   fit    - "width": limit the width only (used for square covers)
#            "long":  limit the longest side, so portrait and landscape
#                     photos come out the same overall size
#            "fill":  crop to the shape at full resolution first, then
#                     shrink to the width, so every output is the same
#                     size (e.g. 400x500) whether the photo is tall or wide
#   crop   - None for no crop, or a width:height shape such as (1, 1) or (4, 5)
#
# The covers settings reproduce the original behavior exactly.
COLLECTIONS = {
    "covers": {
        "folder": IMAGES_DIR,
        "large": {"size": 1200, "fit": "width", "crop": (1, 1)},
        "thumb": {"size": 300, "fit": "width", "crop": (1, 1)},
    },
    "plants": {
        "folder": IMAGES_DIR / "plants",
        "large": {"size": 1600, "fit": "long", "crop": None},
        "thumb": {"size": 400, "fit": "fill", "crop": (4, 5)},
    },
}


def resize_image(source_path, output_path, size, fit="width", crop=None):
    with Image.open(source_path) as img:
        # Phones often store photos sideways with a "rotate me" tag.
        # Apply that rotation so the photo comes out upright.
        img = ImageOps.exif_transpose(img)
        img = img.convert("RGB")

        original_width, original_height = img.size

        if fit == "fill":
            # Crop first, while the photo is full size, then shrink
            if crop:
                img = crop_to_shape(img, source_path.name, crop, original_width, original_height)
            width, height = img.size
            if width > size:
                img = img.resize((size, round(height * size / width)), Image.LANCZOS)
            img.save(output_path, "JPEG", quality=JPEG_QUALITY, optimize=True)
            return

        # Resize proportionally
        if fit == "long" and original_height > original_width:
            # Portrait: the height is the long side
            if original_height > size:
                new_width = int(original_width * size / original_height)
                img = img.resize((new_width, size), Image.LANCZOS)
        elif original_width > size:
            # Landscape/square, or width-only fit
            new_height = int(original_height * size / original_width)
            img = img.resize((size, new_height), Image.LANCZOS)

        # Crop to the requested shape around the center, with optional
        # x/y shift and w/h expansion from the filename's crop codes.
        if crop:
            img = crop_to_shape(img, source_path.name, crop, original_width, original_height)

        # Saving without exif= drops all EXIF data, including GPS location.
        img.save(output_path, "JPEG", quality=JPEG_QUALITY, optimize=True)


def crop_to_shape(img, filename, shape, original_width, original_height):
    width, height = img.size
    shape_w, shape_h = shape

    # Largest box of the requested shape that fits in the image
    base_width = min(width, height * shape_w / shape_h)
    base_height = base_width * shape_h / shape_w

    offset_x, offset_y, extra_width, extra_height = get_crop_settings(filename)

    # Crop codes are in pixels of the original photo; scale them to this size
    scale_x = width / original_width
    scale_y = height / original_height

    offset_x = int(offset_x * scale_x)
    offset_y = int(offset_y * scale_y)
    extra_width = int(extra_width * scale_x)
    extra_height = int(extra_height * scale_y)

    crop_width = int(base_width) + extra_width
    crop_height = int(base_height) + extra_height

    # Keep crop dimensions valid
    crop_width = max(1, min(crop_width, width))
    crop_height = max(1, min(crop_height, height))

    left = (width - crop_width) // 2 + offset_x
    top = (height - crop_height) // 2 + offset_y

    # Keep crop box inside image boundaries
    left = max(0, min(left, width - crop_width))
    top = max(0, min(top, height - crop_height))

    return img.crop((left, top, left + crop_width, top + crop_height))


def get_crop_settings(filename):
    """
    Reads optional crop settings from the end of an original's filename:

    jp-kawaguchiko--bridge--01--y-80.jpg
    jp-tokyo--flowers--01--x+50--y-30.jpg
    jp-uji--drain-with-color--01--w+200.jpg
    jp-uji--drain-with-color--01--w+200--y-30.jpg

    x / y shift the crop center (pixels in the original photo).
    w / h expand the crop box width or height before resizing.

    The codes only affect cropping. clean_output_name() strips them, so the
    website files are always named without them (e.g. jp-uji--drain-with-color--01.jpg)
    and you can adjust a crop without changing the cover's ID or losing its description.

    For plants, only the thumbnail is cropped, so the codes only move the
    thumbnail; the large image always shows the whole photo.
    """
    offset_x = 0
    offset_y = 0
    extra_width = 0
    extra_height = 0

    filename = filename.lower()

    x_match = re.search(r"-x([+-]\d+)", filename)
    y_match = re.search(r"-y([+-]\d+)", filename)
    w_match = re.search(r"-w([+-]\d+)", filename)
    h_match = re.search(r"-h([+-]\d+)", filename)

    if x_match:
        offset_x = int(x_match.group(1))

    if y_match:
        offset_y = int(y_match.group(1))

    if w_match:
        extra_width = int(w_match.group(1))

    if h_match:
        extra_height = int(h_match.group(1))

    return offset_x, offset_y, extra_width, extra_height

# One or more crop codes at the end of a filename, in any order:
# --x+50, --y-30, --w+200, --h+100 (one or two dashes before each)
CROP_CODES_AT_END = re.compile(r"(?:-{1,2}[xywh][+-]\d+)+$", re.IGNORECASE)


def clean_output_name(source_path):
    stem = CROP_CODES_AT_END.sub("", source_path.stem)
    return stem + ".jpg"


def main():
    name = sys.argv[1].lower() if len(sys.argv) > 1 else "covers"

    if name not in COLLECTIONS:
        print(f"Unknown collection '{name}'. Choose one of: {', '.join(COLLECTIONS)}")
        print("Nothing was changed.")
        return

    settings = COLLECTIONS[name]
    originals_dir = settings["folder"] / "Originals"
    large_dir = settings["folder"] / "Large"
    thumbs_dir = settings["folder"] / "Thumbs"

    print(f"Collection: {name}")

    # Check the originals BEFORE touching Large/ and Thumbs/. Those folders
    # are rebuilt from scratch, so if the originals aren't here (for example
    # on a fresh clone, since Originals/ isn't in git) stop without deleting.
    if not originals_dir.is_dir():
        print(f"Originals folder not found: {originals_dir}")
        print("Nothing was changed.")
        return

    image_files = sorted(
        file for file in originals_dir.iterdir()
        if file.is_file() and file.suffix.lower() in IMAGE_EXTENSIONS
    )

    if not image_files:
        print(f"No images found in {originals_dir}")
        print("Nothing was changed.")
        return

    # Two originals that differ only by crop codes would overwrite each other.
    sources_by_output = {}
    for source_path in image_files:
        sources_by_output.setdefault(clean_output_name(source_path), []).append(source_path.name)

    duplicates = {name: sources for name, sources in sources_by_output.items() if len(sources) > 1}
    if duplicates:
        print("These originals would produce the same website file:")
        for output_name, sources in duplicates.items():
            print(f"  {output_name} <- {', '.join(sources)}")
        print("Remove or rename the extras. Nothing was changed.")
        return

    large_dir.mkdir(parents=True, exist_ok=True)
    thumbs_dir.mkdir(parents=True, exist_ok=True)

    # Remove old generated files
    for folder in [large_dir, thumbs_dir]:
        for file in folder.iterdir():
            if file.is_file():
                file.unlink()

    for source_path in image_files:
        output_name = clean_output_name(source_path)

        print(f"Processing {source_path.name}")

        resize_image(source_path, large_dir / output_name, **settings["large"])
        resize_image(source_path, thumbs_dir / output_name, **settings["thumb"])

    print(f"Processed {len(image_files)} images.")
    print("Done.")


if __name__ == "__main__":
    main()
