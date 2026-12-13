# street-art-website
Street Art Website

## Link preview image
`images/share.jpg` is the picture shown when someone shares a link to the site.
To change the covers on it, edit `SHARE_COVERS` in `scripts/make_share_image.py` and run:

    python scripts/make_share_image.py

## Header photos
The two "in context" photos in the page header live in `images/context/`.
To add or swap one, resize it to about 1000px tall (portrait, roughly 9:16) so the
page stays fast, save it there, and update the `<figure>` entries in `index.html`.
`process_images.py` only rebuilds `images/Large` and `images/Thumbs`, so it won't touch these.

## Processing photos
Put original photos in the collection's `Originals/` folder, then run:

    python scripts/process_images.py           # covers: images/Originals -> images/Large, images/Thumbs
    python scripts/process_images.py plants    # plants: images/plants/Originals -> images/plants/Large, images/plants/Thumbs

Covers are cropped square (1200px large, 300px thumbnail).
Plants keep their full photo for the large image (longest side 1600px) and get a
4:5 portrait thumbnail (400 x 500). Crop codes such as `--y-300` at the end of an
original's filename move the crop; for plants they only affect the thumbnail.
Photos are rotated upright automatically, and all EXIF data (including GPS) is removed.

## Plant data
After processing plant photos, run:

    python scripts/generate_plants_json.py

Photos are grouped into plants by the first part of their filename
(`saguaro--crested--001.jpg` belongs to `saguaro`). Edit `data/plants.manual.json`
to fill in names, descriptions, bloom/fruit months (1 = January), and each photo's
caption and location (park or trail name, never coordinates). New plants and photos
are added to it automatically, and nothing you write there is deleted.
`data/plants.json` is what the website reads; don't edit it directly.

A plant's main photo is its `main_photo` if set, otherwise its lowest-numbered
`plain` photo, otherwise its first photo. The date each photo was taken is read
from the original, so run the script on the computer that has the originals.
`review_note` fields are reminders for you and aren't shown on the site.
