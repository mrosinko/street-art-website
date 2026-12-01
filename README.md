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
