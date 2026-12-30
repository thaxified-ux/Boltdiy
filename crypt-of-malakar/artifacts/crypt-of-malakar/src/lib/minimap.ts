export function getMinimapSize(
  columns: number,
  rows: number,
  maxWidth = 36,
  maxHeight = 26,
) {
  const scale = Math.min(1, maxWidth / columns, maxHeight / rows);
  return {
    scale,
    width: Math.ceil(columns * scale),
    height: Math.ceil(rows * scale),
  };
}
