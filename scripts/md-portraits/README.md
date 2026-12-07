# How the portraits of the heads of DSP were cleaned (7 December 2026)

Source: the 28 phone photographs of the framed portraits in `~/Desktop/MDs of DSP/` (kept untouched; do not delete them: they are the originals).
`retouch.py` cuts each photograph to the 3:4 portrait (crop boxes in the `WALL` list), then, with OpenCV:
1. removes grain and moire (denoise);
2. smooths the red backdrop only where it is the backdrop (its own colour, joined to the picture's border, never near the face or skin): glare, stains and creases go;
3. fixes the few glare, stain and speck areas that were pointed out by eye, listed in `regions.json` (ellipses in a 450 x 600 frame: `[x, y, rx, ry]` = tone correction that keeps the fine detail, `[x, y, rx, ry, "s"]` = specks removed);
4. lifts the shadows a little and sharpens lightly.
Faces are never retouched beyond that: no skin smoothing, no moles or wrinkles removed.
Run: `python3 -m venv v && v/bin/pip install opencv-python-headless numpy && v/bin/python retouch.py`, then resize to 600 x 800 and save as WebP (quality 88) into `db-seed/md-portraits/<id>.webp`, then `npm run load:md-portraits`.
Kept as they were because they are sharper than the wall photograph: Prakash Kumar Singh (`pksingh`), Arun Kumar Rath (`rath`) and Surajit Mishra (`mishra`), cut to 3:4 only.
