#!/usr/bin/env bash
# Run from the workspace root after removing the painted checkerboards into
# generated-artifacts/item-art-preparation/<sheet>.png. Originals stay untouched.
set -euo pipefail
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
out="artifacts/crypt-of-malakar/public/items"
mkdir -p "$out"

convert_sheet() {
  local name="$1" cols="$2" rows="$3"
  local dir="$work/$name"
  mkdir -p "$dir"
  magick "generated-artifacts/item-art-preparation/$name.png" \
    -crop "${cols}x${rows}@" +repage -shave 8x8 \
    -resize 32x32 -dither None -colors 32 -channel A -threshold 45% +channel \
    -depth 8 "PNG32:$dir/cell-%02d.png"
  local rowfiles=() files
  for ((r=0; r<rows; r++)); do
    files=()
    for ((c=0; c<cols; c++)); do
      files+=("$dir/cell-$(printf '%02d' "$((r*cols+c))").png")
    done
    magick "${files[@]}" +append "$dir/row-$r.png"
    rowfiles+=("$dir/row-$r.png")
  done
  magick "${rowfiles[@]}" -append -strip -depth 8 \
    -define png:compression-level=9 "$out/$name.png"
}

for class in warrior ranger arcanist; do
  for area in crypt wilds; do
    convert_sheet "$class-$area" 6 3
  done
done
convert_sheet pickups 4 1
