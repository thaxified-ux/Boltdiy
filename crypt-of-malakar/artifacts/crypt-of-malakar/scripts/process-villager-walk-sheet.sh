#!/usr/bin/env bash
set -euo pipefail

artifact_root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
workspace_root="$(cd -- "$artifact_root/../.." && pwd)"
source_image="${1:-$workspace_root/attached_assets/generated_images/villager-walk-cycle-4x4.png}"
output_image="${2:-$artifact_root/public/characters/villager/villager_walk.png}"

if ! command -v magick >/dev/null 2>&1; then
  echo "ImageMagick (magick) is required to process the sprite sheet." >&2
  exit 1
fi

dimensions="$(magick identify -format '%wx%h' "$source_image")"
if [[ "$dimensions" != "1024x1024" ]]; then
  echo "Expected a 1024x1024 4x4 source sheet, got $dimensions." >&2
  exit 1
fi

temporary_directory="$(mktemp -d)"
trap 'rm -rf "$temporary_directory"' EXIT
mkdir -p "$(dirname "$output_image")"

for row in 0 1 2 3; do
  for column in 0 1 2 3; do
    index=$((row * 4 + column + 1))
    x=$((column * 256))
    y=$((row * 256))
    trimmed="$temporary_directory/trimmed-$index.png"
    centered="$temporary_directory/centered-$index.png"
    frame="$temporary_directory/frame-$index.png"

    # Remove near-black background connected to the cell edge while preserving
    # the darker outline, then standardize scale and align all feet to y=120.
    magick "$source_image" \
      -crop "256x256+$x+$y" +repage \
      -alpha on -fuzz 2% -fill none -draw 'color 0,0 floodfill' \
      -trim +repage -filter Lanczos -resize x106 "$trimmed"
    magick -size 128x106 xc:none "$trimmed" \
      -gravity center -compose over -composite "$centered"
    magick -size 128x128 xc:none "$centered" \
      -geometry +0+14 -compose over -composite "$frame"
  done
done

composite_args=(-size 512x512 xc:none)
for row in 0 1 2 3; do
  for column in 0 1 2 3; do
    index=$((row * 4 + column + 1))
    composite_args+=(
      "$temporary_directory/frame-$index.png"
      -geometry "+$((column * 128))+$((row * 128))"
      -compose over -composite
    )
  done
done
magick "${composite_args[@]}" -define png:color-type=6 "$output_image"

final_dimensions="$(magick identify -format '%wx%h' "$output_image")"
if [[ "$final_dimensions" != "512x512" ]]; then
  echo "Expected a 512x512 output sheet, got $final_dimensions." >&2
  exit 1
fi

echo "Wrote $output_image ($final_dimensions, 16 transparent 128x128 cells)."
