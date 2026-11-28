#!/usr/bin/env bash
# PP-254: derive 1200px-wide 16:9, 4:3 and 1:1 WebP variants for og:image and
# Recipe JSON-LD from each recipe's existing illustration in public/recipes/.
# Needs ImageMagick (magick). Output: public/recipes/social/<slug>-{16x9,4x3,1x1}.webp
# Re-run after adding a recipe image; the output is committed.
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=public/recipes/social
mkdir -p "$OUT"
for src in public/recipes/*.webp; do
  slug=$(basename "$src" .webp)
  w=$(magick identify -format %w "$src")
  h=$(magick identify -format %h "$src")
  crop169_h=$(( w * 9 / 16 ))
  # 4:3 (source ratio): straight resize to 1200x900.
  magick "$src" -filter Lanczos -resize 1200x900! -quality 60 -define webp:method=6 "$OUT/$slug-4x3.webp"
  # 16:9: center crop, then resize to 1200x675.
  magick "$src" -gravity center -crop "${w}x${crop169_h}+0+0" +repage -filter Lanczos -resize 1200x675! -quality 60 -define webp:method=6 "$OUT/$slug-16x9.webp"
  # 1:1: center crop to a square of the source height, then resize to 1200x1200.
  magick "$src" -gravity center -crop "${h}x${h}+0+0" +repage -filter Lanczos -resize 1200x1200! -quality 60 -define webp:method=6 "$OUT/$slug-1x1.webp"
done
echo "Wrote $(ls "$OUT" | wc -l) files to $OUT"
