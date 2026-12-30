import React from "react";
import { formatVt323Text } from "../lib/render/uiText";

function getFontSize(pixelSize: number | string) {
  if (typeof pixelSize === "number") return `${pixelSize}px`;
  const match = /^(\d*\.?\d+)(px|cqw)$/.exec(pixelSize.trim());
  if (!match) throw new Error(`Unsupported VT323 text size: ${pixelSize}`);
  return `${Number(match[1])}${match[2]}`;
}

export function PixelText({
  text,
  color = "currentColor",
  pixelSize = 1,
  className = "",
  testId,
}: {
  text: string;
  color?: string;
  pixelSize?: number | string;
  className?: string;
  testId?: string;
}) {
  const visibleText = formatVt323Text(text);

  return (
    <span
      className={`pixel-text vt323-text whitespace-nowrap ${className}`}
      aria-label={visibleText}
      data-testid={testId}
      style={{
        color,
        display: "inline-block",
        fontFamily: '"VT323", ui-monospace, monospace',
        fontSize: getFontSize(pixelSize),
        lineHeight: 0.92,
        fontWeight: 400,
        filter: "none",
      }}
    >
      {visibleText}
    </span>
  );
}
