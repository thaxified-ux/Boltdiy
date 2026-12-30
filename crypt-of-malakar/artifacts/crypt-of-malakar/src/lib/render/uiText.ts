import { getGameViewWidth } from "./constants";

export function canvasFontSizeForCqw(sizeCqw: number) {
  return (getGameViewWidth() * sizeCqw) / 100;
}

export function setCanvasUiFont(
  ctx: CanvasRenderingContext2D,
  sizeCqw: number,
) {
  const fontSize = canvasFontSizeForCqw(sizeCqw);
  ctx.font = `400 ${fontSize}px "VT323"`;
  return fontSize;
}

export function formatVt323Text(text: string) {
  // The pixel font lacks a comma glyph. Never expose its old slash substitute
  // in prose; retain real ratios such as HP 23/23 and quest progress 0/3.
  return text.replaceAll(",", " ").replace(/\s+\/\s+/g, " ").replace(/[ \t]{2,}/g, " ");
}
