from pathlib import Path
import json

BASE_DIR = Path(__file__).resolve().parent.parent

LARGE_DIR = BASE_DIR / "images" / "Large"

GENERATED_JSON = BASE_DIR / "data" / "covers.generated.json"
MANUAL_JSON = BASE_DIR / "data" / "covers.manual.json"
FINAL_JSON = BASE_DIR / "data" / "covers.json"


COUNTRY_LOOKUP = {
    "jp": "Japan",
    "us": "United States",
    "tw": "Taiwan"
}

# Optional region (state/province) codes that may follow the country code
# in a filename, e.g. "us-az-sedona--kokopelli--01.jpg" -> Arizona.
# Countries not listed here (Japan, Taiwan) keep the "cc-city--subject" form,
# and their region is filled in by hand in covers.manual.json.
REGION_LOOKUP = {
    "us": {
        "al": "Alabama", "ak": "Alaska", "az": "Arizona", "ar": "Arkansas",
        "ca": "California", "co": "Colorado", "ct": "Connecticut",
        "de": "Delaware", "dc": "District of Columbia", "fl": "Florida",
        "ga": "Georgia", "hi": "Hawaii", "id": "Idaho", "il": "Illinois",
        "in": "Indiana", "ia": "Iowa", "ks": "Kansas", "ky": "Kentucky",
        "la": "Louisiana", "me": "Maine", "md": "Maryland",
        "ma": "Massachusetts", "mi": "Michigan", "mn": "Minnesota",
        "ms": "Mississippi", "mo": "Missouri", "mt": "Montana",
        "ne": "Nebraska", "nv": "Nevada", "nh": "New Hampshire",
        "nj": "New Jersey", "nm": "New Mexico", "ny": "New York",
        "nc": "North Carolina", "nd": "North Dakota", "oh": "Ohio",
        "ok": "Oklahoma", "or": "Oregon", "pa": "Pennsylvania",
        "ri": "Rhode Island", "sc": "South Carolina", "sd": "South Dakota",
        "tn": "Tennessee", "tx": "Texas", "ut": "Utah", "vt": "Vermont",
        "va": "Virginia", "wa": "Washington", "wv": "West Virginia",
        "wi": "Wisconsin", "wy": "Wyoming",
    },
}


def display_text(slug):
    return " ".join(word.capitalize() for word in slug.split("-"))


def load_json(path, default):
    if not path.exists():
        return default

    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def write_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)

    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)


def build_generated_record(image_path):
    stem = image_path.stem

    country_code = stem[:2]
    remainder = stem[3:]

    parts = remainder.split("--")

    city_slug = parts[0] if len(parts) > 0 else ""
    subject_slug = parts[1] if len(parts) > 1 else ""

    country = COUNTRY_LOOKUP.get(country_code, country_code.upper())

    # Pull an optional region code off the front of the city slug,
    # e.g. "az-sedona" -> region "Arizona", city "sedona".
    region = ""
    region_codes = REGION_LOOKUP.get(country_code, {})
    region_code, _, rest = city_slug.partition("-")
    if region_code in region_codes and rest:
        region = region_codes[region_code]
        city_slug = rest

    return {
        "id": stem,
        "title": display_text(subject_slug),
        "country": country,
        "region": region,
        "city": display_text(city_slug),
        "date_photographed": None,
        "gps": None,
        "filename": image_path.name,
        "large": f"images/Large/{image_path.name}",
        "thumb": f"images/Thumbs/{image_path.name}"
    }


def blank_manual_record(record_id):
    return {
        "id": record_id,
        "region": "",
        "location": "",
        "tags": [],
        "short_description": "",
        "description": "",
        "foundry": "",
        "artist": "",
        "notes": ""
    }


def has_content(manual_record):
    """True if a manual record has anything filled in besides its id."""
    return any(
        value not in ("", None, [], {})
        for key, value in manual_record.items()
        if key != "id"
    )


def merge_records(generated_record, manual_record):
    merged = generated_record.copy()

    # Manual values win, but a blank manual field ("" / None) should not
    # wipe out a value the filename already provided (e.g. a US state).
    for key, value in manual_record.items():
        if value in ("", None) and merged.get(key):
            continue
        merged[key] = value

    return merged


def main():
    image_files = sorted(LARGE_DIR.glob("*.jpg"))

    generated_records = [
        build_generated_record(image_path)
        for image_path in image_files
    ]

    existing_manual_records = load_json(MANUAL_JSON, [])

    # If an id appears twice, the later record wins. Orphaned records are kept
    # at the end of the file, so after you fix a renamed record's id, it takes
    # priority over the blank record created for the new name.
    manual_by_id = {
        record["id"]: record
        for record in existing_manual_records
    }

    updated_manual_records = []

    for generated_record in generated_records:
        record_id = generated_record["id"]

        if record_id in manual_by_id:
            updated_manual_records.append(manual_by_id[record_id])
        else:
            updated_manual_records.append(blank_manual_record(record_id))

    # Manual records whose image is gone (usually because the photo was
    # renamed). Keep the ones with descriptions so nothing hand-written is
    # lost; they stay at the end of covers.manual.json but don't appear on
    # the site. Empty ones are dropped.
    image_ids = {record["id"] for record in generated_records}
    orphaned_records = [
        record for record in existing_manual_records
        if record["id"] not in image_ids and has_content(record)
    ]

    final_records = []

    manual_by_id = {
        record["id"]: record
        for record in updated_manual_records
    }

    for generated_record in generated_records:
        record_id = generated_record["id"]
        manual_record = manual_by_id[record_id]
        final_records.append(merge_records(generated_record, manual_record))

    write_json(GENERATED_JSON, generated_records)
    write_json(MANUAL_JSON, updated_manual_records + orphaned_records)
    write_json(FINAL_JSON, final_records)

    print(f"Wrote {len(generated_records)} records")
    print(f"Generated: {GENERATED_JSON}")
    print(f"Manual:    {MANUAL_JSON}")
    print(f"Final:     {FINAL_JSON}")

    if orphaned_records:
        print()
        print(f"WARNING: {len(orphaned_records)} description(s) in covers.manual.json "
              "no longer match an image:")
        for record in orphaned_records:
            print(f"  {record['id']}")
        print("They were kept but won't show on the site. If a photo was renamed,")
        print("change that record's \"id\" to the new name and run this script again.")


if __name__ == "__main__":
    main()