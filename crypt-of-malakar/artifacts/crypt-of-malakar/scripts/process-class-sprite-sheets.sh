#!/usr/bin/env bash
set -euo pipefail

artifact_root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
workspace_root="$(cd -- "$artifact_root/../.." && pwd)"
warrior_source="${1:-$workspace_root/attached_assets/Supplier996860557_original_1792839361948.png}"
ranger_source="${2:-$workspace_root/attached_assets/Supplier2004697379_original_1792839361988.png}"
arcanist_source="${3:-$workspace_root/attached_assets/Supplier1912291760_original_1792839362023.png}"
atlas_image="${4:-$artifact_root/public/ashfen-characters.png}"
warrior_sheet="$artifact_root/public/characters/villager/villager_walk.png"
ranger_sheet="$artifact_root/public/characters/ranger/ranger_walk.png"
arcanist_sheet="$artifact_root/public/characters/arcanist/arcanist_walk.png"

if ! command -v magick >/dev/null 2>&1; then
  echo "ImageMagick (magick) is required to process the sprite sheets." >&2
  exit 1
fi

sources=("$warrior_source" "$ranger_source" "$arcanist_source")
classes=(warrior ranger arcanist)
sheets=("$warrior_sheet" "$ranger_sheet" "$arcanist_sheet")
for source in "${sources[@]}"; do
  dimensions="$(magick identify -format '%wx%h' "$source")"
  if [[ "$dimensions" != "2048x2048" ]]; then
    echo "Expected a 2048x2048 4x4 sprite sheet at '$source', got $dimensions." >&2
    exit 1
  fi
done

atlas_dimensions="$(magick identify -format '%wx%h' "$atlas_image")"
if [[ "$atlas_dimensions" != "624x1300" ]]; then
  echo "Expected a 624x1300 shared atlas, got $atlas_dimensions." >&2
  exit 1
fi

warrior_dimensions="$(magick identify -format '%wx%h' "$warrior_sheet")"
if [[ "$warrior_dimensions" != "512x512" ]]; then
  echo "Expected the existing 512x512 Warrior sheet, got $warrior_dimensions." >&2
  exit 1
fi

temporary_directory="$(mktemp -d)"
trap 'rm -rf "$temporary_directory"' EXIT
mkdir -p \
  "$(dirname "$warrior_sheet")" \
  "$(dirname "$ranger_sheet")" \
  "$(dirname "$arcanist_sheet")"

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
  # Query the bounding box from the original page; trimming first resets the
  # reported geometry to +0+0 and would lose the placement offsets.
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
    warrior_frame="$temporary_directory/old-warrior-$row-$column.png"
    magick "$warrior_sheet" -crop "128x128+$((column * 128))+$((row * 128))" \
      +repage "$warrior_frame"
    warrior_heights+=("$(trim_height "$warrior_frame")")
  done
done
warrior_median_height="$(median_value warrior_heights)"

# Explicitly encode these canvases as true-color RGBA. An ImageMagick
# xc:none canvas defaults to grayscale and can desaturate colored sprites.
atlas_strip="$temporary_directory/new-class-atlas.png"
magick -size 624x1200 xc:none -define png:color-type=6 "$atlas_strip"

for class_index in 0 1 2; do
  class="${classes[class_index]}"
  source="${sources[class_index]}"
  output_sheet="$temporary_directory/$class-walk.png"
  magick -size 512x512 xc:none -define png:color-type=6 "$output_sheet"

  source_heights=()
  for row in 0 1 2 3; do
    for column in 0 1 2 3; do
      source_frame="$temporary_directory/$class-source-$row-$column.png"
      magick "$source" \
        -crop "512x512+$((column * 512))+$((row * 512))" +repage \
        -alpha on -fuzz 4% -fill none -draw 'color 0,0 floodfill' \
        "$source_frame"
      source_height="$(trim_height "$source_frame")"
      if [[ -z "$source_height" || "$source_height" == "0" ]]; then
        echo "No character pixels found in $class source row $row, column $column." >&2
        exit 1
      fi
      source_heights+=("$source_height")
    done
  done
  source_median_height="$(median_value source_heights)"
  base_scale="$(awk -v warrior="$warrior_median_height" -v source="$source_median_height" \
    'BEGIN { printf "%.8f", warrior * 100 / source }')"

  preview_heights=()
  for row in 0 1 2 3; do
    for column in 0 1 2 3; do
      preview="$temporary_directory/$class-preview-$row-$column.png"
      magick "$temporary_directory/$class-source-$row-$column.png" \
        -filter Lanczos -resize "${base_scale}%" "$preview"
      preview_heights+=("$(trim_height "$preview")")
    done
  done
  preview_median_height="$(median_value preview_heights)"
  walk_scale="$(awk -v base="$base_scale" -v warrior="$warrior_median_height" \
    -v preview="$preview_median_height" \
    'BEGIN { printf "%.8f", base * warrior / preview }')"
  atlas_scale="$(awk -v walk="$walk_scale" 'BEGIN { printf "%.8f", walk * 100 / 128 }')"
  atlas_row_offset=$((class_index * 4))

  for row in 0 1 2 3; do
    for column in 0 1 2 3; do
      source_frame="$temporary_directory/$class-source-$row-$column.png"

      walk_scaled="$temporary_directory/$class-walk-scaled-$row-$column.png"
      magick "$source_frame" -filter Lanczos -resize "${walk_scale}%" "$walk_scaled"
      walk_geometry="$(trim_geometry "$walk_scaled")"
      if [[ ! "$walk_geometry" =~ ^([0-9]+)x([0-9]+)\+([0-9]+)\+([0-9]+)$ ]]; then
        echo "Could not determine $class walk-cell bounds: $walk_geometry." >&2
        exit 1
      fi
      walk_trim_height="${BASH_REMATCH[2]}"
      walk_trim_y="${BASH_REMATCH[4]}"
      walk_scaled_width="$(magick identify -format '%w' "$walk_scaled")"
      walk_x=$(((128 - walk_scaled_width) / 2))
      walk_y=$((120 - walk_trim_y - walk_trim_height))
      walk_cell_base="$temporary_directory/$class-walk-cell-base.png"
      walk_cell="$temporary_directory/$class-walk-cell.png"
      magick -size 128x128 xc:none -define png:color-type=6 "$walk_cell_base"
      magick "$walk_cell_base" "$walk_scaled" \
        -geometry "$(format_offset "$walk_x")$(format_offset "$walk_y")" \
        -compose over -composite "$walk_cell"
      magick "$output_sheet" "$walk_cell" \
        -geometry "+$((column * 128))+$((row * 128))" \
        -compose over -composite "$temporary_directory/$class-walk-next.png"
      mv "$temporary_directory/$class-walk-next.png" "$output_sheet"

      atlas_scaled="$temporary_directory/$class-atlas-scaled-$row-$column.png"
      magick "$source_frame" -filter Lanczos -resize "${atlas_scale}%" "$atlas_scaled"
      atlas_geometry="$(trim_geometry "$atlas_scaled")"
      if [[ ! "$atlas_geometry" =~ ^([0-9]+)x([0-9]+)\+([0-9]+)\+([0-9]+)$ ]]; then
        echo "Could not determine $class atlas-cell bounds: $atlas_geometry." >&2
        exit 1
      fi
      atlas_trim_height="${BASH_REMATCH[2]}"
      atlas_trim_y="${BASH_REMATCH[4]}"
      atlas_scaled_width="$(magick identify -format '%w' "$atlas_scaled")"
      atlas_x=$(((104 - atlas_scaled_width) / 2))
      atlas_y=$((94 - atlas_trim_y - atlas_trim_height))
      atlas_cell_base="$temporary_directory/$class-atlas-cell-base.png"
      atlas_cell="$temporary_directory/$class-atlas-cell.png"
      magick -size 104x100 xc:none -define png:color-type=6 "$atlas_cell_base"
      magick "$atlas_cell_base" "$atlas_scaled" \
        -geometry "$(format_offset "$atlas_x")$(format_offset "$atlas_y")" \
        -compose over -composite "$atlas_cell"
      atlas_column_x=$((column * 104))
      atlas_row_y=$(((atlas_row_offset + row) * 100))
      magick "$atlas_strip" "$atlas_cell" \
        -geometry "+$atlas_column_x+$atlas_row_y" \
        -compose over -composite "$temporary_directory/class-atlas-next.png"
      mv "$temporary_directory/class-atlas-next.png" "$atlas_strip"
    done
  done

  printf '%s: source median %s px; preview median %s px; scale %.6f%%.\n' \
    "$class" "$source_median_height" "$preview_median_height" "$walk_scale"
  mv "$output_sheet" "${sheets[class_index]}"
done

# Clear only the four playable-class columns in their 12 atlas rows before
# compositing new art. The NPC row, remaining columns, and other assets remain.
new_atlas="$temporary_directory/ashfen-characters.png"
magick "$atlas_image" -alpha set \
  -region 416x400+0+0 -channel A -evaluate set 0 +channel +region \
  -region 416x400+0+400 -channel A -evaluate set 0 +channel +region \
  -region 416x400+0+800 -channel A -evaluate set 0 +channel +region \
  "$temporary_directory/cleared-atlas.png"
magick "$temporary_directory/cleared-atlas.png" "$atlas_strip" \
  -geometry +0+0 -compose over -composite "$new_atlas"

for output in "$new_atlas" "${sheets[@]}"; do
  channels="$(magick identify -format '%[channels]' "$output")"
  colorspace="$(magick identify -format '%[colorspace]' "$output")"
  [[ "$channels" == *a* ]] || {
    echo "Expected transparent RGBA output, got '$channels' in $output." >&2
    exit 1
  }
  [[ "$colorspace" == "sRGB" ]] || {
    echo "Expected color output, got '$colorspace' in $output." >&2
    exit 1
  }
done

[[ "$(magick identify -format '%wx%h' "$new_atlas")" == "624x1300" ]] || {
  echo "Shared character atlas dimensions changed unexpectedly." >&2
  exit 1
}

for class_index in 0 1 2; do
  class="${classes[class_index]}"
  sheet="${sheets[class_index]}"
  [[ "$(magick identify -format '%wx%h' "$sheet")" == "512x512" ]] || {
    echo "$class walk sheet dimensions changed unexpectedly." >&2
    exit 1
  }
  for row in 0 1 2 3; do
    for column in 0 1 2 3; do
      magick "$sheet" -crop "128x128+$((column * 128))+$((row * 128))" \
        +repage -trim -format '%h' info: | grep -q '[1-9]' || {
          echo "$class walk cell row $row, column $column is empty." >&2
          exit 1
        }
      atlas_y=$(((class_index * 4 + row) * 100))
      magick "$new_atlas" -crop "104x100+$((column * 104))+$atlas_y" \
        +repage -trim -format '%h' info: | grep -q '[1-9]' || {
          echo "$class atlas cell row $row, column $column is empty." >&2
          exit 1
        }
    done
  done
done

mv "$new_atlas" "$atlas_image"
printf 'Updated shared atlas (%s) and class walk sheets:\n' "$atlas_image"
printf '  Warrior: %s\n  Ranger: %s\n  Arcanist: %s\n' "${sheets[@]}"
