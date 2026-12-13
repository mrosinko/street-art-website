"""
Builds the plants data for the website from the processed plant photos.

    python scripts/generate_plants_json.py

Run it after `python scripts/process_images.py plants`.

Photo filenames look like  saguaro--crested--001.jpg
                           <plant>--<view>--<number>

Every photo whose name starts with the same <plant> belongs to that plant.

Files in data/:
  plants.manual.json     One entry per plant. YOU edit this: names, descriptions,
                         bloom months, and each photo's caption and location.
                         New plants and photos are added here automatically
                         (blank), and nothing you write is ever deleted.
  plants.generated.json  One entry per photo, built from the filenames and the
                         original photos (view, image paths, date taken).
                         Don't edit; it's rebuilt every run.
  plants.json            The two merged. This is what the website reads.

Main photo (the one shown on a plant's card):
  - If the plant's "main_photo" is set to a photo id, that photo.
  - Otherwise its lowest-numbered "plain" photo (e.g. saguaro--plain--001).
  - Otherwise its first photo in alphabetical order.
"""

from pathlib import Path
from datetime import datetime
from PIL import Image
import json
import re

BASE_DIR = Path(__file__).resolve().parent.parent

PLANTS_DIR = BASE_DIR / "images" / "plants"
LARGE_DIR = PLANTS_DIR / "Large"
ORIGINALS_DIR = PLANTS_DIR / "Originals"

DATA_DIR = BASE_DIR / "data"
MANUAL_JSON = DATA_DIR / "plants.manual.json"
GENERATED_JSON = DATA_DIR / "plants.generated.json"
FINAL_JSON = DATA_DIR / "plants.json"

IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png"}

# Same crop-code pattern as process_images.py, so an original named
# saguaro--plain--001--y-300.jpg is matched to saguaro--plain--001.jpg
CROP_CODES_AT_END = re.compile(r"(?:-{1,2}[xywh][+-]\d+)+$", re.IGNORECASE)

# EXIF tags for the date a photo was taken
EXIF_IFD = 0x8769
DATE_TIME_ORIGINAL = 0x9003
DATE_TIME = 0x0132


def load_json(path, default):
    if not path.exists():
        return default

    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def write_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)

    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
        f.write("\n")


def display_text(slug):
    return " ".join(word.capitalize() for word in slug.split("-"))


# ---------------------------------------------------------------- dates

def originals_by_photo_id():
    """Maps a photo id to its original file (crop codes ignored)."""
    if not ORIGINALS_DIR.is_dir():
        return {}

    return {
        CROP_CODES_AT_END.sub("", path.stem): path
        for path in ORIGINALS_DIR.iterdir()
        if path.is_file() and path.suffix.lower() in IMAGE_EXTENSIONS
    }


def date_taken(original_path):
    """The date the photo was taken (YYYY-MM-DD), from the original's EXIF."""
    try:
        with Image.open(original_path) as img:
            exif = img.getexif()
            value = exif.get_ifd(EXIF_IFD).get(DATE_TIME_ORIGINAL) or exif.get(DATE_TIME)
    except OSError:
        return None

    if not value:
        return None

    try:
        return datetime.strptime(str(value).strip()[:19], "%Y:%m:%d %H:%M:%S").date().isoformat()
    except ValueError:
        return None


# ---------------------------------------------------------------- records

def build_generated_photo(image_path, originals, previous_dates):
    photo_id = image_path.stem
    parts = photo_id.split("--")

    species = parts[0]
    view = parts[1] if len(parts) > 2 else ""
    number = parts[-1] if len(parts) > 1 else ""

    # The originals aren't in git, so on a computer without them keep the
    # date from the last run instead of erasing it.
    date = None
    if photo_id in originals:
        date = date_taken(originals[photo_id])
    if date is None:
        date = previous_dates.get(photo_id)

    return {
        "id": photo_id,
        "species": species,
        "view": view,
        "number": number,
        "date_photographed": date,
        "filename": image_path.name,
        "large": f"images/plants/Large/{image_path.name}",
        "thumb": f"images/plants/Thumbs/{image_path.name}",
    }


def blank_species(species_id):
    return {
        "id": species_id,
        "common_name": display_text(species_id),
        "other_names": [],
        "scientific_name": "",
        "formerly": "",
        "family": "",
        "type": "",
        "native": None,
        "short_description": "",
        "description": "",
        "bloom_months": [],
        "fruit_months": [],
        "notes": "",
        "inaturalist_url": "",
        "main_photo": "",
        "photos": [],
    }


def blank_photo(photo_id):
    return {"id": photo_id, "caption": "", "location": ""}


def has_content(record, ignore=("id", "common_name", "photos")):
    """True if anything besides the id (and automatic fields) is filled in."""
    return any(
        value not in ("", None, [], {})
        for key, value in record.items()
        if key not in ignore
    )


def choose_main_photo(species_record, photo_ids):
    chosen = species_record.get("main_photo", "")
    if chosen in photo_ids:
        return chosen

    plain = sorted(pid for pid in photo_ids if pid.split("--")[1:2] == ["plain"])
    if plain:
        return plain[0]

    return sorted(photo_ids)[0]


# ---------------------------------------------------------------- main

def main():
    if not LARGE_DIR.is_dir():
        print(f"No processed plant photos found in {LARGE_DIR}")
        print("Run: python scripts/process_images.py plants")
        return

    image_files = sorted(LARGE_DIR.glob("*.jpg"))

    previous_dates = {
        record["id"]: record.get("date_photographed")
        for record in load_json(GENERATED_JSON, [])
    }
    originals = originals_by_photo_id()

    generated_photos = [
        build_generated_photo(path, originals, previous_dates)
        for path in image_files
    ]
    generated_by_id = {photo["id"]: photo for photo in generated_photos}

    photo_ids_by_species = {}
    for photo in generated_photos:
        photo_ids_by_species.setdefault(photo["species"], []).append(photo["id"])

    existing_species = load_json(MANUAL_JSON, [])
    existing_by_id = {record["id"]: record for record in existing_species}

    # ---- update the manual file: add new plants/photos, keep everything written
    updated_species = []
    warnings = []

    for species_id in sorted(photo_ids_by_species):
        record = existing_by_id.get(species_id) or blank_species(species_id)
        record.setdefault("photos", [])

        current_ids = set(photo_ids_by_species[species_id])
        known = {photo["id"]: photo for photo in record["photos"]}

        photos = [known.get(pid) or blank_photo(pid) for pid in sorted(current_ids)]

        # Photos whose image is gone: keep them if they have a caption or
        # location (usually a renamed photo), drop them if empty.
        for photo in record["photos"]:
            if photo["id"] not in current_ids and has_content(photo, ignore=("id",)):
                photos.append(photo)
                warnings.append(f"photo  {photo['id']}  (in {species_id})")

        record["photos"] = photos
        updated_species.append(record)

    # Plants with no photos left: keep them if anything was written.
    for record in existing_species:
        if record["id"] not in photo_ids_by_species and has_content(record):
            updated_species.append(record)
            warnings.append(f"plant  {record['id']}")

    # ---- build the final file for the website
    final_species = []

    for record in updated_species:
        species_id = record["id"]
        if species_id not in photo_ids_by_species:
            continue

        current_ids = photo_ids_by_species[species_id]
        main_photo = choose_main_photo(record, current_ids)

        manual_photos = {photo["id"]: photo for photo in record["photos"]}
        photos = []
        for photo_id in [main_photo] + sorted(pid for pid in current_ids if pid != main_photo):
            generated = generated_by_id[photo_id]
            manual = manual_photos.get(photo_id, {})
            photos.append({
                "id": photo_id,
                "view": generated["view"],
                "caption": manual.get("caption", ""),
                "location": manual.get("location", ""),
                "date_photographed": generated["date_photographed"],
                "large": generated["large"],
                "thumb": generated["thumb"],
            })

        final = {key: value for key, value in record.items() if key != "photos"}
        final["main_photo"] = main_photo
        final["photos"] = photos
        final_species.append(final)

    final_species.sort(key=lambda r: (r.get("common_name") or r["id"]).lower())

    write_json(GENERATED_JSON, generated_photos)
    write_json(MANUAL_JSON, updated_species)
    write_json(FINAL_JSON, final_species)

    dated = sum(1 for photo in generated_photos if photo["date_photographed"])
    print(f"Wrote {len(final_species)} plants with {len(generated_photos)} photos "
          f"({dated} with a date taken)")
    print(f"Manual:    {MANUAL_JSON}")
    print(f"Generated: {GENERATED_JSON}")
    print(f"Final:     {FINAL_JSON}")

    if not originals:
        print()
        print(f"Note: no originals found in {ORIGINALS_DIR}, so dates were kept from the last run.")

    if warnings:
        print()
        print("WARNING: these entries in plants.manual.json no longer match a photo:")
        for line in warnings:
            print(f"  {line}")
        print("They were kept but won't show on the site. If a photo was renamed,")
        print("change that entry's \"id\" to the new name and run this script again.")


if __name__ == "__main__":
    main()
