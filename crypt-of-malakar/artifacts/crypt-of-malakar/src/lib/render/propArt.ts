import type { BossRoomProp } from "../bossRoomDetails";
import { TILE } from "./constants";

/**
 * Props for the painted floors. Sizes are in half world pixels, 32 to a tile,
 * which matches the detail of the floor and character art.
 */
export type PropPass = "all" | "base" | "effects";
type Brush = (x: number, y: number, w: number, h: number, color: string) => void;

function brush(ctx: CanvasRenderingContext2D, px: number, py: number): Brush {
  return (x, y, w, h, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(px + x / 2, py + y / 2, w / 2, h / 2);
  };
}

function shadow(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number) {
  ctx.fillStyle = "rgba(5,6,12,0.42)";
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** Light that spreads over the floor behind a prop already drawn. */
function glow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  rgb: string,
  strength: number,
) {
  ctx.save();
  ctx.globalCompositeOperation = "destination-over";
  const gradient = ctx.createRadialGradient(x, y, 1, x, y, radius);
  gradient.addColorStop(0, `rgba(${rgb},${strength.toFixed(3)})`);
  gradient.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = gradient;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  ctx.restore();
}

export function drawStairsProp(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  upstairs: boolean,
  time: number,
  pass: PropPass,
) {
  const r = brush(ctx, px, py);
  if (pass !== "effects") {
    r(0, 0, 32, 32, "#17151c");
    if (upstairs) {
      // Steps climb away from the viewer into the light.
      const steps = ["#57606c", "#6c7683", "#83909c", "#9fadb6", "#c0cdd2"];
      steps.forEach((color, index) => {
        const y = 25 - index * 5;
        r(5, y, 22, 5, color);
        r(5, y, 22, 1, "#dfe9ea");
        r(5, y + 4, 22, 1, "#343a45");
      });
      r(1, 3, 4, 28, "#4a505c");
      r(27, 3, 4, 28, "#4a505c");
      r(1, 2, 4, 3, "#a5b1b8");
      r(27, 2, 4, 3, "#a5b1b8");
      r(1, 5, 1, 26, "#7b8691");
      r(30, 5, 1, 26, "#2b2f39");
    } else {
      // Steps sink out of the light below a stone kerb.
      r(1, 2, 30, 29, "#7d7579");
      r(1, 2, 30, 1, "#b3a9a6");
      r(1, 2, 1, 29, "#a09593");
      r(30, 3, 1, 28, "#4d474e");
      r(1, 30, 30, 1, "#4d474e");
      for (const joint of [9, 17, 25]) r(joint, 2, 1, 4, "#4d474e");
      r(5, 6, 22, 22, "#07060b");
      const steps = ["#82787a", "#655d62", "#4a444b", "#332f37", "#201d25"];
      steps.forEach((color, index) => {
        const y = 6 + index * 4;
        r(5 + index, y, 22 - index * 2, 3, color);
        r(5 + index, y, 22 - index * 2, 1, index < 3 ? "#a99e9b" : "#454049");
      });
    }
  }
  if (pass !== "base") {
    const pulse = 0.5 + 0.5 * Math.sin(time * 4);
    glow(ctx, px + 8, py + 8, 15, upstairs ? "150,205,255" : "255,200,96", 0.3 + pulse * 0.25);
    // A small chevron floats over the steps to show the way.
    const bob = Math.round(pulse * 3);
    const color = upstairs ? "#dff1ff" : "#ffd766";
    for (let step = 0; step < 4; step += 1) {
      const y = upstairs ? 11 + step - bob : 18 - step + bob;
      r(15 - step, y, 2, 3, "#1a141c");
      r(15 + step, y, 2, 3, "#1a141c");
    }
    for (let step = 0; step < 4; step += 1) {
      const y = upstairs ? 11 + step - bob : 18 - step + bob;
      r(15 - step, y, 2, 2, color);
      r(15 + step, y, 2, 2, color);
    }
  }
}

export function drawChestProp(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  open: boolean,
  boss: boolean,
  time: number,
  pass: PropPass,
) {
  const r = brush(ctx, px, py);
  const metal = boss ? ["#8a5f1c", "#e2b340", "#fff0a6"] : ["#4d4a50", "#8f8a8c", "#cfc9c2"];
  if (pass !== "effects") {
    const wood = boss ? ["#3a1420", "#6f2536", "#98404a"] : ["#3b2417", "#754824", "#a06a35"];
    shadow(ctx, px + 8, py + 14.5, 8, 2.2);
    // Body
    r(3, 15, 26, 14, "#170e0c");
    r(4, 16, 24, 12, wood[1]!);
    r(4, 16, 24, 1, wood[2]!);
    r(4, 21, 24, 1, wood[0]!);
    r(4, 27, 24, 1, wood[0]!);
    if (open) {
      r(3, 2, 26, 9, "#170e0c");
      r(4, 3, 24, 7, wood[0]!);
      r(4, 3, 24, 1, wood[2]!);
      r(4, 10, 24, 7, "#0c0708");
      // Coins catch the light inside.
      for (const [x, y] of [[8, 14], [12, 13], [17, 14], [21, 13]] as const) {
        r(x, y, 4, 3, "#a87a22");
        r(x, y, 3, 1, "#ffe184");
      }
    } else {
      r(3, 7, 26, 10, "#170e0c");
      r(5, 6, 22, 1, "#170e0c");
      r(4, 8, 24, 7, wood[1]!);
      r(5, 7, 22, 2, wood[2]!);
      r(4, 13, 24, 2, wood[0]!);
      r(3, 15, 26, 1, "#170e0c");
    }
    for (const x of [6, 23]) {
      r(x, open ? 3 : 7, 3, open ? 7 : 8, metal[1]!);
      r(x, open ? 3 : 7, 1, open ? 7 : 8, metal[2]!);
      r(x, 16, 3, 12, metal[1]!);
      r(x, 16, 1, 12, metal[2]!);
      r(x + 2, 16, 1, 12, metal[0]!);
    }
    if (!open) {
      r(13, 12, 6, 8, "#170e0c");
      r(14, 13, 4, 6, metal[1]!);
      r(14, 13, 4, 1, metal[2]!);
      r(15, 15, 2, 3, "#170e0c");
    }
  }
  if (pass !== "base" && !open) {
    const pulse = 0.5 + 0.5 * Math.sin(time * 3);
    glow(ctx, px + 8, py + 9, 13 + pulse * 2, boss ? "255,120,96" : "255,214,102", 0.42);
    // A glint crosses the lock every couple of seconds.
    const glint = (time * 0.6 + px * 0.013) % 1;
    if (glint < 0.16) {
      const size = glint < 0.05 || glint > 0.11 ? 1 : 2;
      r(21 - size, 9, size * 2 + 1, 1, "#ffffff");
      r(21, 9 - size, 1, size * 2 + 1, "#ffffff");
    }
  }
}

export function drawShrineProp(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  spent: boolean,
  time: number,
  pass: PropPass,
) {
  const r = brush(ctx, px, py);
  if (pass !== "effects") {
    const stone = spent
      ? ["#1c1d22", "#383a41", "#4d5058", "#666a72"]
      : ["#23252e", "#50545f", "#777d89", "#aab2ba"];
    shadow(ctx, px + 8, py + 14.5, 8, 2.2);
    r(4, 25, 24, 5, stone[0]!);
    r(5, 25, 22, 4, stone[1]!);
    r(5, 25, 22, 1, stone[3]!);
    r(8, 19, 16, 7, stone[0]!);
    r(9, 19, 14, 6, stone[1]!);
    r(9, 19, 5, 6, stone[2]!);
    r(5, 14, 22, 6, stone[0]!);
    r(6, 14, 20, 5, stone[2]!);
    r(6, 14, 20, 1, stone[3]!);
    r(8, 16, 16, 2, spent ? "#17181c" : "#2f7f98");
    if (!spent) r(8, 16, 16, 1, "#8fe4f4");
  }
  if (pass !== "base" && !spent) {
    const pulse = 0.5 + 0.5 * Math.sin(time * 2.5);
    glow(ctx, px + 8, py + 6, 15 + pulse * 3, "120,220,255", 0.6);
    const lift = Math.round(Math.sin(time * 2.1) * 2);
    // A faceted crystal turns above the basin.
    const rows = [2, 4, 6, 8, 8, 8, 6, 6, 4, 4, 2];
    rows.forEach((width, index) => {
      const y = 1 + index + lift;
      r(15 - width / 2, y, width + 2, 1, "#123846");
      r(16 - width / 2, y, width, 1, "#4fbfe0");
      r(16 - width / 2, y, Math.max(1, width / 2 - 1), 1, "#b9f4ff");
    });
    if (Math.floor(time * 3) % 4 === 0) r(14, 3 + lift, 2, 2, "#ffffff");
    for (let mote = 0; mote < 3; mote += 1) {
      const rise = (time * 0.5 + mote / 3) % 1;
      ctx.globalAlpha = 1 - rise;
      r(9 + mote * 6 + Math.sin(time * 2 + mote) * 2, 14 - rise * 16, 1, 1, "#d7faff");
    }
    ctx.globalAlpha = 1;
  }
}

export function drawMerchantProp(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  time: number,
  pass: PropPass,
) {
  const r = brush(ctx, px, py);
  if (pass !== "base") {
    // The keeper stands behind the counter, breathing and glancing about.
    const bob = Math.sin(time * 2.4) > 0 ? 1 : 0;
    const look = Math.sin(time * 0.7) > 0.4 ? 1 : 0;
    r(9, 11 + bob, 14, 13 - bob, "#1c142c");
    r(10, 12 + bob, 12, 12 - bob, "#50407a");
    r(10, 12 + bob, 4, 11 - bob, "#6d5a9c");
    r(12, 9 + bob, 8, 3, "#50407a");
    r(12, 13 + bob, 8, 5, "#140e20");
    r(13 + look, 15 + bob, 2, 1, "#ffdf7a");
    r(17 + look, 15 + bob, 2, 1, "#ffdf7a");
    glow(ctx, px + 8, py + 9, 14, "255,206,112", 0.42);
  }
  if (pass !== "effects") {
    shadow(ctx, px + 8, py + 15, 9, 2);
    r(1, 5, 2, 24, "#3b2417");
    r(29, 5, 2, 24, "#3b2417");
    r(1, 5, 1, 24, "#8b5a2d");
    // Awning with a scalloped edge.
    r(-2, 0, 36, 9, "#1c0d10");
    for (let stripe = 0; stripe < 6; stripe += 1) {
      const light = stripe % 2 === 1;
      const x = -1 + stripe * 6 - (stripe > 2 ? 1 : 0);
      r(x, 1, 6, 6, light ? "#e6d3a3" : "#a63a42");
      r(x, 1, 6, 1, light ? "#fff3cf" : "#cf5b5b");
      r(x + 1, 7, 4, 2, light ? "#bda878" : "#7c2832");
    }
    // Counter and wares.
    r(0, 22, 32, 9, "#1f130d");
    r(1, 23, 30, 7, "#75492a");
    r(0, 21, 32, 3, "#a8713d");
    r(0, 21, 32, 1, "#d29b5c");
    for (const plank of [8, 16, 24]) r(plank, 24, 1, 6, "#4b2d1b");
    r(3, 16, 4, 5, "#a92f3c");
    r(4, 15, 2, 1, "#e9dfc8");
    r(3, 17, 1, 2, "#f08a88");
    r(25, 16, 4, 5, "#2e64ad");
    r(26, 15, 2, 1, "#e9dfc8");
    r(25, 17, 1, 2, "#91c0f0");
  }
}

export function drawFenceProp(ctx: CanvasRenderingContext2D, px: number, py: number) {
  const r = brush(ctx, px, py);
  ctx.fillStyle = "rgba(6,18,14,0.35)";
  ctx.fillRect(px, py + 14.5, TILE, 1.5);
  for (const [y, light] of [[11, "#b98f5e"], [20, "#9f7748"]] as const) {
    r(0, y - 1, 32, 6, "#2b1d15");
    r(0, y, 32, 4, "#7d5735");
    r(0, y, 32, 1, light);
  }
  for (const x of [4, 21]) {
    r(x - 1, 5, 7, 25, "#2b1d15");
    r(x, 6, 5, 23, "#8a6340");
    r(x, 6, 2, 23, "#b98f5e");
    r(x + 1, 4, 3, 2, "#c9a273");
    r(x + 2, 12, 1, 1, "#2b1d15");
    r(x + 2, 21, 1, 1, "#2b1d15");
  }
}

export function drawSignProp(ctx: CanvasRenderingContext2D, px: number, py: number) {
  const r = brush(ctx, px, py);
  shadow(ctx, px + 8, py + 15, 5, 1.4);
  r(13, 16, 6, 14, "#2b1d15");
  r(14, 16, 4, 13, "#7d5735");
  r(14, 16, 1, 13, "#b98f5e");
  r(2, 3, 28, 15, "#2b1d15");
  r(3, 4, 26, 13, "#a47a4a");
  r(3, 4, 26, 2, "#d3ab75");
  r(3, 10, 26, 1, "#7d5735");
  r(3, 16, 26, 1, "#6a4729");
  // Burnt arrow
  r(7, 9, 14, 3, "#3d281a");
  r(19, 7, 2, 7, "#3d281a");
  r(21, 8, 2, 5, "#3d281a");
  r(23, 9, 2, 3, "#3d281a");
}

const RUBBLE = { dark: "#1a171e", low: "#464049", mid: "#6e676f", high: "#a49a9c" };

function drawPillar(r: Brush, height: number) {
  r(3, 0, 26, height, RUBBLE.dark);
  r(7, 7, 18, height - 14, RUBBLE.mid);
  r(7, 7, 4, height - 14, RUBBLE.high);
  r(13, 7, 2, height - 14, "#857c83");
  r(18, 7, 2, height - 14, RUBBLE.low);
  r(22, 7, 3, height - 14, "#332e37");
  for (const y of [1, height - 7]) {
    r(4, y, 24, 6, RUBBLE.mid);
    r(4, y, 24, 2, RUBBLE.high);
    r(4, y + 5, 24, 1, RUBBLE.low);
  }
}

export function drawBossRoomProp(ctx: CanvasRenderingContext2D, prop: BossRoomProp) {
  const px = prop.x * TILE;
  const py = prop.y * TILE;
  const r = brush(ctx, px, py);
  const width = prop.w * 32;
  const height = prop.h * 32;
  shadow(ctx, px + width / 4, py + height / 2 - 1, width / 4 + 1, 2.6);
  if (prop.kind === "brazier") {
    r(12, 18, 8, 9, "#16131a");
    r(13, 18, 6, 8, "#4c454e");
    r(13, 18, 2, 8, "#81777d");
    r(7, 26, 18, 4, "#16131a");
    r(8, 26, 16, 3, "#5b525b");
    r(3, 10, 26, 9, "#16131a");
    r(4, 11, 24, 6, "#625860");
    r(4, 11, 24, 2, "#a0949a");
    r(7, 17, 18, 1, "#3a333c");
    r(7, 10, 18, 3, "#7a2c12");
    r(9, 10, 4, 2, "#ff9a3c");
    r(17, 10, 5, 2, "#ffc45e");
  } else if (prop.kind === "pillar") {
    drawPillar(r, height - 1);
  } else if (prop.kind === "broken-pillar") {
    r(5, 5, 22, 22, RUBBLE.dark);
    r(8, 8, 16, 14, RUBBLE.mid);
    r(8, 6, 6, 16, RUBBLE.high);
    r(18, 11, 6, 11, RUBBLE.low);
    r(4, 22, 24, 7, RUBBLE.dark);
    r(5, 22, 22, 5, RUBBLE.mid);
    r(5, 22, 22, 1, RUBBLE.high);
    r(24, 25, 7, 5, RUBBLE.dark);
    r(25, 25, 5, 4, RUBBLE.low);
  } else if (prop.kind === "fallen-stone") {
    r(2, 13, 18, 16, RUBBLE.dark);
    r(3, 14, 16, 13, RUBBLE.mid);
    r(3, 14, 16, 3, RUBBLE.high);
    r(3, 24, 16, 3, RUBBLE.low);
    r(17, 18, 13, 12, RUBBLE.dark);
    r(18, 19, 11, 9, RUBBLE.low);
    r(18, 19, 11, 2, "#8d8389");
    r(9, 8, 9, 7, RUBBLE.dark);
    r(10, 9, 7, 5, RUBBLE.mid);
    r(6, 14, 4, 1, "#5d7a48");
    r(20, 19, 5, 1, "#5d7a48");
  } else if (prop.kind === "statue") {
    // A cowled guardian leaning on a sword.
    const middle = width / 2;
    r(middle - 22, height - 13, 44, 12, RUBBLE.dark);
    r(middle - 21, height - 12, 42, 9, RUBBLE.mid);
    r(middle - 21, height - 12, 42, 2, RUBBLE.high);
    r(middle - 15, 14, 30, height - 27, RUBBLE.dark);
    r(middle - 14, 16, 28, height - 29, "#5d5760");
    r(middle - 14, 16, 8, height - 29, "#8d8389");
    r(middle + 7, 16, 6, height - 29, "#3d3841");
    r(middle - 9, 2, 18, 16, RUBBLE.dark);
    r(middle - 8, 3, 16, 13, RUBBLE.mid);
    r(middle - 8, 3, 5, 13, RUBBLE.high);
    r(middle - 4, 8, 9, 7, "#131016");
    r(middle - 2, 10, 2, 2, "#8fd3d8");
    r(middle + 2, 10, 2, 2, "#8fd3d8");
    r(middle - 2, 20, 4, height - 34, "#c4bcbd");
    r(middle + 1, 20, 1, height - 34, "#77707a");
    r(middle - 7, 23, 14, 3, "#a89a72");
  } else if (prop.kind === "dead-tree") {
    const middle = width / 2;
    const bark = "#5a4336";
    const lit = "#8a6b52";
    const branch = (x: number, y: number, dx: number, length: number) => {
      for (let step = 0; step < length; step += 1) {
        const thick = Math.max(2, 5 - Math.floor(step / (length / 4)));
        r(x + dx * step - 1, y - step * 0.8 - 1, thick + 2, thick + 2, "#1d1517");
      }
      for (let step = 0; step < length; step += 1) {
        const thick = Math.max(2, 5 - Math.floor(step / (length / 4)));
        r(x + dx * step, y - step * 0.8, thick, thick, bark);
        r(x + dx * step, y - step * 0.8, thick, 1, lit);
      }
    };
    branch(middle - 1, 30, -1, 24);
    branch(middle + 1, 26, 1, 22);
    branch(middle - 14, 20, -0.2, 14);
    branch(middle + 13, 18, 0.2, 14);
    r(middle - 6, 14, 12, height - 18, "#1d1517");
    r(middle - 5, 14, 10, height - 19, bark);
    r(middle - 5, 14, 3, height - 19, lit);
    r(middle + 2, 14, 3, height - 19, "#3b2a24");
    r(middle - 1, 30, 4, 6, "#1d1517");
    r(middle - 11, height - 8, 22, 6, "#1d1517");
    r(middle - 10, height - 7, 20, 4, bark);
    r(middle - 10, height - 7, 7, 1, lit);
  }
}

export function drawGateProp(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  horizontal: boolean,
  open: boolean,
  time: number,
) {
  const r = brush(ctx, px, py);
  const iron = ["#15131a", "#4b4954", "#8b8a96"];
  if (horizontal) {
    // Posts either side, bars between them that lift when the gate opens.
    if (!open) {
      r(3, 2, 26, 28, "rgba(6,5,10,0.6)");
      for (let x = 5; x <= 25; x += 5) {
        r(x - 1, 2, 5, 28, iron[0]!);
        r(x, 2, 3, 27, iron[1]!);
        r(x, 2, 1, 27, iron[2]!);
        r(x, 28, 2, 3, iron[2]!);
      }
      for (const y of [8, 20]) {
        r(3, y, 26, 4, iron[0]!);
        r(3, y, 26, 3, "#a37b36");
        r(3, y, 26, 1, "#e0bd6a");
      }
    } else {
      r(3, 2, 26, 7, iron[0]!);
      for (let x = 5; x <= 25; x += 5) {
        r(x, 5, 3, 6, iron[1]!);
        r(x, 5, 1, 6, iron[2]!);
      }
      r(3, 2, 26, 3, "#a37b36");
      r(3, 2, 26, 1, "#e0bd6a");
    }
    for (const x of [0, 28]) {
      r(x, 0, 4, 32, iron[0]!);
      r(x + 1, 0, 2, 31, "#7b7275");
      r(x + 1, 0, 1, 31, "#aa9d99");
    }
  } else {
    if (!open) {
      r(8, 1, 16, 30, "rgba(6,5,10,0.6)");
      for (let y = 3; y <= 25; y += 5) {
        r(9, y, 14, 4, iron[0]!);
        r(9, y, 14, 3, iron[1]!);
        r(9, y, 14, 1, iron[2]!);
      }
      r(14, 1, 4, 30, iron[0]!);
      r(14, 1, 3, 30, "#a37b36");
      r(14, 1, 1, 30, "#e0bd6a");
    } else {
      r(9, 1, 14, 6, iron[0]!);
      r(9, 2, 14, 3, iron[1]!);
      r(9, 2, 14, 1, iron[2]!);
    }
    for (const y of [0, 28]) {
      r(7, y, 18, 4, iron[0]!);
      r(8, y, 16, 3, "#7b7275");
      r(8, y, 16, 1, "#aa9d99");
    }
  }
  if (open) return;
  const pulse = 0.65 + 0.35 * Math.sin(time * 2);
  r(12, 12, 8, 9, iron[0]!);
  r(13, 13, 6, 7, "#c39238");
  r(13, 13, 6, 1, "#ffe08a");
  ctx.globalAlpha = pulse;
  r(15, 15, 2, 4, "#fff3bd");
  ctx.globalAlpha = 1;
}
