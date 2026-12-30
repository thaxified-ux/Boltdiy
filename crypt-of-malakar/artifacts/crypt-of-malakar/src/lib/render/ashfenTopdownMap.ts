export const ASHFEN_TOPDOWN_MAP_URL = `${import.meta.env?.BASE_URL ?? "/"}ashfen-topdown.jpg`;
export const ASHFEN_TOPDOWN_FULL_MAP_URL = `${import.meta.env?.BASE_URL ?? "/"}ashfen-topdown-full.jpg`;
export const ASHFEN_TOPDOWN_MAP_WIDTH = 384;
export const ASHFEN_TOPDOWN_MAP_HEIGHT = 258;

let image: HTMLImageElement | null = null;
let fullImage: HTMLImageElement | null = null;
let revision = 0;

function ensureImage(fullResolution = false) {
  const current = fullResolution ? fullImage : image;
  if (current || typeof Image === "undefined") return;
  const next = new Image();
  next.decoding = "async";
  next.onload = () => { revision += 1; };
  next.onerror = () => { revision += 1; };
  next.src = fullResolution ? ASHFEN_TOPDOWN_FULL_MAP_URL : ASHFEN_TOPDOWN_MAP_URL;
  if (fullResolution) fullImage = next;
  else image = next;
}

export function preloadAshfenTopdownMap() {
  ensureImage();
  ensureImage(true);
}

export function getAshfenTopdownMap() {
  ensureImage();
  return {
    image: image?.complete && image.naturalWidth > 0 ? image : null,
    revision,
  };
}

export function getAshfenTopdownFullMap() {
  ensureImage(true);
  return {
    image: fullImage?.complete && fullImage.naturalWidth > 0 ? fullImage : null,
    revision,
  };
}
