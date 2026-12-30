#!/usr/bin/env bash
set -euo pipefail

artifact_root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
workspace_root="$(cd -- "$artifact_root/../.." && pwd)"
source_image="${1:-$workspace_root/attached_assets/1792791912932_1792823246659.jpg}"
atlas_image="${2:-$artifact_root/public/ashfen-characters.png}"
ranger_sheet="${3:-$artifact_root/public/characters/ranger/ranger_walk.png}"
warrior_sheet="$artifact_root/public/characters/villager/villager_walk.png"

if ! command -v magick >/dev/null 2>&1; then
  echo "ImageMagick (magick) is required to process the sprite sheet." >&2
  exit 1
fi

source_dimensions="$(magick identify -format '%wx%h' "$source_image")"
if [[ "$source_dimensions" != "2048x2048" ]]; then
  echo "Expected a 2048x2048 Ranger 4x4 sheet, got $source_dimensions." >&2
  exit 1
fi

atlas_dimensions="$(magick identify -format '%wx%h' "$atlas_image")"
if [[ "$atlas_dimensions" != "624x1300" ]]; then
  echo "Expected a 624x1300 shared atlas, got $atlas_dimensions." >&2
  exit 1
fi

warrior_dimensions="$(magick identify -format '%wx%h' "$warrior_sheet")"
if [[ "$warrior_dimensions" != "512x512" ]]; then
  echo "Expected the current 512x512 Warrior sheet, got $warrior_dimensions." >&2
  exit 1
fi

temporary_directory="$(mktemp -d)"
trap 'rm -rf "$temporary_directory"' EXIT
mkdir -p "$(dirname "$ranger_sheet")"

median_value() {
  local -n values_ref="$1"
  local -a sorted=()
  mapfile -t sorted < <(printf '%s\n' "${values_ref[@]}" | sort -n)
  local count="${#sorted[@]}"
  if (( count % 2 )); then
    printf '%s' "${sorted[count / 2]}"
  else
    awk -v lower="${sorted[count / 2 - 1]}" -v upper="${sorted[count / 2]}" \
      'BEGIN { printf "%.6f", (lower + upper) / 2 }'
  fi
}

trim_height() {
  magick "$1" -trim -format '%h' info:
}

trim_geometry() {
  magick "$1" -format '%@' info:
}

format_offset() {
  local value="$1"
  if (( value >= 0 )); then
    printf '+%s' "$value"
  else
    printf '%s' "$value"
  fi
}

warrior_heights=()
for row in 0 1 2 3; do
  for column in 0 1 2 3; do
    x=$((column * 128))
    y=$((row * 128))
    warrior_frame="$temporary_directory/warrior-$row-$column.png"
    magick "$warrior_sheet" -crop "128x128+$x+$y" +repage "$warrior_frame"
    warrior_heights+=("$(trim_height "$warrior_frame")")
  done
done
warrior_median_height="$(median_value warrior_heights)"

source_heights=()
for row in 0 1 2 3; do
  for column in 0 1 2 3; do
    x=$((column * 512))
    y=$((row * 512))
    keyed_frame="$temporary_directory/source-$row-$column.png"
    key_args=()
    # The last cell of the left-facing row in the supplied sheet faces right.
    # Flip only that source frame so the row has a consistent direction.
    if (( row == 1 && column == 3 )); then
      key_args+=(-flop)
    fi
    magick "$source_image" \
      -crop "512x512+$x+$y" +repage \
      "${key_args[@]}" \
      -alpha on -fuzz 4% -fill none -draw 'color 0,0 floodfill' \
      "$keyed_frame"
    source_height="$(trim_height "$keyed_frame")"
    if [[ -z "$source_height" || "$source_height" == "0" ]]; then
      echo "No character pixels found in Ranger source row $row, column $column." >&2
      exit 1
    fi
    source_heights+=("$source_height")
  done
done
source_median_height="$(median_value source_heights)"

# Use one uniform scale for all 16 frames in each output sheet. Calibrate
# against the measured post-resize alpha bounds, since Lanczos can add a few
# edge pixels beyond the source trim bounds. Then use that same visual scale
# ratio for the smaller atlas cells.
base_walk_scale="$(awk -v warrior="$warrior_median_height" -v source="$source_median_height" \
  'BEGIN { printf "%.8f", warrior * 100 / source }')"
preview_heights=()
for row in 0 1 2 3; do
  for column in 0 1 2 3; do
    preview="$temporary_directory/scale-preview-$row-$column.png"
    magick "$temporary_directory/source-$row-$column.png" \
      -filter Lanczos -resize "${base_walk_scale}%" "$preview"
    preview_heights+=("$(trim_height "$preview")")
  done
done
preview_median_height="$(median_value preview_heights)"
walk_scale="$(awk -v base="$base_walk_scale" -v warrior="$warrior_median_height" \
  -v preview="$preview_median_height" \
  'BEGIN { printf "%.8f", base * warrior / preview }')"
atlas_scale="$(awk -v walk="$walk_scale" 'BEGIN { printf "%.8f", walk * 100 / 128 }')"

atlas_strip="$temporary_directory/ranger-atlas-strip.png"
walk_sheet="$temporary_directory/ranger-walk.png"
magick -size 624x400 xc:none -define png:color-type=6 "$atlas_strip"
magick -size 512x512 xc:none -define png:color-type=6 "$walk_sheet"

for row in 0 1 2 3; do
  for column in 0 1 2 3; do
    keyed_frame="$temporary_directory/source-$row-$column.png"

    atlas_scaled="$temporary_directory/atlas-scaled-$row-$column.png"
    magick "$keyed_frame" -filter Lanczos -resize "${atlas_scale}%" "$atlas_scaled"
    atlas_geometry="$(trim_geometry "$atlas_scaled")"
    if [[ ! "$atlas_geometry" =~ ^([0-9]+)x([0-9]+)\+([0-9]+)\+([0-9]+)$ ]]; then
      echo "Could not determine the processed atlas frame bounds: $atlas_geometry" >&2
      exit 1
    fi
    atlas_trim_height="${BASH_REMATCH[2]}"
    atlas_trim_y="${BASH_REMATCH[4]}"
    atlas_scaled_width="$(magick identify -format '%w' "$atlas_scaled")"
    atlas_x=$(((104 - atlas_scaled_width) / 2))
    atlas_y=$((94 - atlas_trim_y - atlas_trim_height))
    atlas_geometry="$(format_offset "$atlas_x")$(format_offset "$atlas_y")"
    atlas_cell="$temporary_directory/atlas-cell-$row-$column.png"
    atlas_cell_base="$temporary_directory/atlas-cell-base.png"
    magick -size 104x100 xc:none -define png:color-type=6 "$atlas_cell_base"
    magick "$atlas_cell_base" "$atlas_scaled" \
      -geometry "$atlas_geometry" -compose over -composite "$atlas_cell"
    magick "$atlas_strip" "$atlas_cell" \
      -geometry "+$((column * 104))+$((row * 100))" \
      -compose over -composite "$temporary_directory/atlas-strip-next.png"
    mv "$temporary_directory/atlas-strip-next.png" "$atlas_strip"

    walk_scaled="$temporary_directory/walk-scaled-$row-$column.png"
    magick "$keyed_frame" -filter Lanczos -resize "${walk_scale}%" "$walk_scaled"
    walk_geometry="$(trim_geometry "$walk_scaled")"
    if [[ ! "$walk_geometry" =~ ^([0-9]+)x([0-9]+)\+([0-9]+)\+([0-9]+)$ ]]; then
      echo "Could not determine the processed walk frame bounds: $walk_geometry" >&2
      exit 1
    fi
    walk_trim_height="${BASH_REMATCH[2]}"
    walk_trim_y="${BASH_REMATCH[4]}"
    walk_scaled_width="$(magick identify -format '%w' "$walk_scaled")"
    walk_x=$(((128 - walk_scaled_width) / 2))
    walk_y=$((120 - walk_trim_y - walk_trim_height))
    walk_geometry="$(format_offset "$walk_x")$(format_offset "$walk_y")"
    walk_cell="$temporary_directory/walk-cell-$row-$column.png"
    walk_cell_base="$temporary_directory/walk-cell-base.png"
    magick -size 128x128 xc:none -define png:color-type=6 "$walk_cell_base"
    magick "$walk_cell_base" "$walk_scaled" \
      -geometry "$walk_geometry" -compose over -composite "$walk_cell"
    magick "$walk_sheet" "$walk_cell" \
      -geometry "+$((column * 128))+$((row * 128))" \
      -compose over -composite "$temporary_directory/walk-sheet-next.png"
    mv "$temporary_directory/walk-sheet-next.png" "$walk_sheet"
  done
done

new_atlas="$temporary_directory/ashfen-characters.png"
magick "$atlas_image" "$atlas_strip" \
  -geometry +0+400 -compose over -composite "$new_atlas"

for output in "$new_atlas" "$walk_sheet"; do
  dimensions="$(magick identify -format '%wx%h' "$output")"
  channels="$(magick identify -format '%[channels]' "$output")"
  colorspace="$(magick identify -format '%[colorspace]' "$output")"
  if [[ "$output" == "$new_atlas" && "$dimensions" != "624x1300" ]]; then
    echo "Unexpected shared atlas dimensions after processing: $dimensions." >&2
    exit 1
  fi
  if [[ "$output" == "$walk_sheet" && "$dimensions" != "512x512" ]]; then
    echo "Unexpected Ranger walk sheet dimensions after processing: $dimensions." >&2
    exit 1
  fi
  if [[ "$channels" != *a* ]]; then
    echo "Expected transparent RGBA output, got channels '$channels'." >&2
    exit 1
  fi
  if [[ "$colorspace" != "sRGB" ]]; then
    echo "Expected color output in sRGB, got '$colorspace'." >&2
    exit 1
  fi
done

# Confirm all 16 cells contain visible pixels in both generated deliverables.
for row in 0 1 2 3; do
  for column in 0 1 2 3; do
    magick "$new_atlas" -crop "104x100+$((column * 104))+$((400 + row * 100))" \
      +repage -trim -format '%h' info: | grep -q '[1-9]' || {
        echo "Processed atlas cell row $row, column $column is empty." >&2
        exit 1
      }
    magick "$walk_sheet" -crop "128x128+$((column * 128))+$((row * 128))" \
      +repage -trim -format '%h' info: | grep -q '[1-9]' || {
        echo "Processed Ranger sheet cell row $row, column $column is empty." >&2
        exit 1
      }
  done
done

mv "$new_atlas" "$atlas_image"
mv "$walk_sheet" "$ranger_sheet"

printf 'Wrote %s (624x1300) and %s (512x512).\n' "$atlas_image" "$ranger_sheet"
printf 'Warrior median sprite height: %s/128 px; Ranger source median: %s px; measured preview median: %s px; calibrated uniform scales: atlas %s%%, walk sheet %s%%.\n' \
  "$warrior_median_height" "$source_median_height" "$preview_median_height" "$atlas_scale" "$walk_scale"
printf 'Feet aligned to atlas y=94/100 and walk-sheet y=120/128; horizontal anchor is cell center.\n'
