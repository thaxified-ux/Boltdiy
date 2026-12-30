const images = new Map<string, HTMLImageElement>();

export function getGuiAsset(name: string): HTMLImageElement | null {
  if (typeof Image === "undefined") return null;
  const src = `${import.meta.env?.BASE_URL ?? "/"}gui/${name}`;
  let image = images.get(src);
  if (!image) {
    image = new Image();
    image.src = src;
    images.set(src, image);
  }
  return image.complete && image.naturalWidth > 0 ? image : null;
}

export function guiAssetUrl(name: string): string {
  return `${import.meta.env?.BASE_URL ?? "/"}gui/${name}`;
}
