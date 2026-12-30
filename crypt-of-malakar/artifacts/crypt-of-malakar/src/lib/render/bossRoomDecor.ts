import type { BossRoomRecord, BossRoomStyle, FloorLevel, TeleportPitRecord } from "../floorHistory";
import { bossRoomProps } from "../bossRoomDetails";
import { GBA_H, getGameViewWidth, TILE } from "./constants";
import type { CameraPosition } from "./types";

function roomOf(level: FloorLevel): BossRoomRecord | undefined {
  return level.bossRoom;
}

function drawStar(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const angle = -Math.PI / 2 + i * Math.PI / 5;
    const r = i % 2 ? radius * 0.42 : radius;
    const px = x + Math.cos(angle) * r;
    const py = y + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

function drawCryptProps(
  ctx: CanvasRenderingContext2D,
  room: BossRoomRecord,
  style: BossRoomStyle,
) {
  const x = room.x * TILE;
  const y = room.y * TILE;
  const w = room.w * TILE;
  const h = room.h * TILE;
  const cx = room.bossSpawn.x * TILE + TILE / 2;
  const cy = room.bossSpawn.y * TILE + TILE / 2;

  // Dark rear masonry, hanging chains and torn banners.
  ctx.fillStyle = "#171018";
  ctx.fillRect(x + TILE, y + 2, w - TILE * 2, TILE * 2);
  ctx.fillStyle = "#39212d";
  for (let row = 0; row < 3; row += 1) {
    ctx.fillRect(x + TILE, y + 5 + row * 7, w - TILE * 2, 1);
    for (let column = 0; column < room.w - 2; column += 2) {
      ctx.fillRect(x + TILE + column * TILE + (row % 2 ? 6 : 0), y + 6 + row * 7, 1, 5);
    }
  }
  ctx.fillStyle = "#777078";
  for (const chainX of [x + TILE * 4, x + w - TILE * 4]) {
    for (let link = 0; link < 5; link += 1) {
      ctx.fillRect(chainX + (link % 2), y + 3 + link * 4, 2, 2);
    }
  }
  for (const bannerX of [x + TILE * 2, x + w - TILE * 3]) {
    ctx.fillStyle = "#601c2d";
    ctx.fillRect(bannerX, y + 4, 7, 23);
    ctx.fillRect(bannerX + 2, y + 27, 5, 4);
    ctx.fillRect(bannerX + 4, y + 31, 3, 3);
    ctx.fillStyle = "#9a3142";
    ctx.fillRect(bannerX + 2, y + 7, 2, 14);
  }

  // A broad, low-contrast ritual seal and its five-point star are static;
  // only the restrained glow pulse is drawn in the animated pass.
  ctx.strokeStyle = "rgba(116,68,171,0.45)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(cx, cy, Math.min(w, h) * 0.29, Math.min(w, h) * 0.29, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = "rgba(89,51,138,0.5)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(cx, cy, Math.min(w, h) * 0.23, Math.min(w, h) * 0.23, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "rgba(139,87,190,0.22)";
  drawStar(ctx, cx, cy, Math.min(w, h) * 0.22);

  // Cracks, blood, bones, cobwebs and candle bases are deliberately flat
  // pixel shapes so the cached layer remains crisp and cheap to copy.
  ctx.fillStyle = "rgba(120,43,62,0.35)";
  ctx.fillRect(x + TILE * 3, y + h - TILE * 4, TILE * 2, 3);
  ctx.fillRect(x + TILE * 3 + 4, y + h - TILE * 4 + 3, TILE + 5, 2);
  ctx.fillStyle = "#67505a";
  for (const [bx, by] of [
    [x + TILE * 2, y + TILE * 6],
    [x + w - TILE * 3, y + TILE * 7],
    [x + TILE * 4, y + h - TILE * 3],
  ]) {
    ctx.fillRect(bx, by, 7, 2);
    ctx.fillRect(bx + 2, by - 2, 3, 2);
    ctx.fillRect(bx + 5, by + 2, 4, 2);
    ctx.fillStyle = "#c0b5ae";
    ctx.fillRect(bx + 1, by - 1, 2, 2);
    ctx.fillRect(bx + 6, by + 1, 2, 2);
    ctx.fillStyle = "#67505a";
  }
  for (const corner of [
    { x: x + 1, y: y + 1, sx: 1, sy: 1 },
    { x: x + w - 1, y: y + 1, sx: -1, sy: 1 },
  ]) {
    ctx.strokeStyle = "rgba(180,174,183,0.38)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(corner.x, corner.y);
    ctx.lineTo(corner.x + corner.sx * 22, corner.y);
    ctx.lineTo(corner.x + corner.sx * 22, corner.y + corner.sy * 15);
    ctx.moveTo(corner.x, corner.y + corner.sy * 5);
    ctx.lineTo(corner.x + corner.sx * 16, corner.y + corner.sy * 5);
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(139,87,190,0.42)";
  ctx.lineWidth = 1;
  for (const [sx, sy] of [
    [x + TILE * 4, y + TILE * 4],
    [x + w - TILE * 3, y + h - TILE * 4],
    [x + TILE * 2, y + h - TILE * 6],
  ]) {
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + 5, sy + 4);
    ctx.lineTo(sx + 2, sy + 10);
    ctx.lineTo(sx + 9, sy + 16);
    ctx.stroke();
  }
  if (style !== "malakar") return;
}

function drawForestProps(
  ctx: CanvasRenderingContext2D,
  room: BossRoomRecord,
) {
  const x = room.x * TILE;
  const y = room.y * TILE;
  const w = room.w * TILE;
  const h = room.h * TILE;
  const cx = room.bossSpawn.x * TILE + TILE / 2;
  const cy = room.bossSpawn.y * TILE + TILE / 2;

  // Vines over the stone boundary, then dead root marks along the floor edge.
  ctx.strokeStyle = "#263b2c";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x + 8, y + 20);
  ctx.bezierCurveTo(x + w * 0.25, y + 42, x + w * 0.22, y + 12, x + w * 0.42, y + 35);
  ctx.moveTo(x + w - 8, y + 22);
  ctx.bezierCurveTo(x + w * 0.75, y + 44, x + w * 0.78, y + 14, x + w * 0.58, y + 38);
  ctx.stroke();
  ctx.strokeStyle = "#342a24";
  ctx.lineWidth = 3;
  for (const rootY of [y + TILE * 3, y + h - TILE * 4]) {
    ctx.beginPath();
    ctx.moveTo(x + 3, rootY);
    ctx.lineTo(x + TILE * 3, rootY + 6);
    ctx.lineTo(x + TILE * 4, rootY + 2);
    ctx.moveTo(x + w - 3, rootY + 2);
    ctx.lineTo(x + w - TILE * 3, rootY + 8);
    ctx.lineTo(x + w - TILE * 4, rootY + 3);
    ctx.stroke();
  }
  // The stone/mushroom ring is a static landmark around the arena centre.
  ctx.strokeStyle = "rgba(125,161,106,0.38)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(cx, cy, Math.min(w, h) * 0.3, Math.min(w, h) * 0.3, 0, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 12; i += 1) {
    const angle = i * Math.PI / 6;
    const mx = cx + Math.cos(angle) * Math.min(w, h) * 0.3;
    const my = cy + Math.sin(angle) * Math.min(w, h) * 0.3;
    ctx.fillStyle = i % 2 ? "#526b45" : "#7d6945";
    ctx.fillRect(mx - 3, my - 2, 6, 4);
    ctx.fillStyle = i % 2 ? "#9bb982" : "#c2a66c";
    ctx.fillRect(mx - 2, my - 3, 4, 2);
  }
  for (const [px, py] of [
    [x + TILE * 5, y + TILE * 6],
    [x + w - TILE * 6, y + h - TILE * 6],
    [x + TILE * 4, y + h - TILE * 4],
  ]) {
    ctx.fillStyle = "#173b2a";
    ctx.fillRect(px, py, 18, 9);
    ctx.fillRect(px + 3, py - 3, 12, 4);
    ctx.fillStyle = "#3f8051";
    ctx.fillRect(px + 4, py + 2, 10, 3);
  }
}

function drawStaticProps(
  ctx: CanvasRenderingContext2D,
  room: BossRoomRecord,
  style: BossRoomStyle,
) {
  for (const prop of bossRoomProps(room, style)) {
    const px = prop.x * TILE;
    const py = prop.y * TILE;
    if (prop.kind === "brazier") {
      ctx.fillStyle = "#211b21";
      ctx.fillRect(px + 2, py + 10, 12, 5);
      ctx.fillStyle = "#63515a";
      ctx.fillRect(px + 3, py + 7, 10, 4);
      ctx.fillRect(px + 5, py + 5, 6, 3);
      ctx.fillStyle = "#100d11";
      ctx.fillRect(px + 5, py + 6, 6, 3);
    } else if (prop.kind === "pillar") {
      ctx.fillStyle = "#15131a";
      ctx.fillRect(px + 1, py + 1, 14, prop.h * TILE - 1);
      ctx.fillStyle = "#5e5964";
      ctx.fillRect(px + 4, py + 2, 8, prop.h * TILE - 5);
      ctx.fillStyle = "#89818b";
      ctx.fillRect(px + 3, py + 2, 10, 3);
      ctx.fillStyle = "#342d38";
      ctx.fillRect(px + 2, py + prop.h * TILE - 4, 12, 3);
    } else if (prop.kind === "broken-pillar" || prop.kind === "fallen-stone") {
      ctx.fillStyle = "#241f29";
      ctx.fillRect(px + 1, py + 6, 14, 8);
      ctx.fillStyle = "#756d79";
      ctx.fillRect(px + 2, py + 4, 9, 7);
      ctx.fillRect(px + 10, py + 7, 4, 5);
      ctx.fillStyle = "#423b48";
      ctx.fillRect(px + 3, py + 11, 9, 2);
    } else if (prop.kind === "statue") {
      ctx.fillStyle = "#26232e";
      ctx.fillRect(px + 2, py + 2, prop.w * TILE - 4, prop.h * TILE - 2);
      ctx.fillStyle = "#777381";
      ctx.fillRect(px + 6, py + 4, 19, prop.h * TILE - 9);
      ctx.fillRect(px + 4, py + 13, 23, 8);
      ctx.fillStyle = "#b0a8ad";
      ctx.fillRect(px + 11, py + 4, 9, 3);
      ctx.fillStyle = "#17151c";
      ctx.fillRect(px + 10, py + 2, 11, 4);
    } else if (prop.kind === "dead-tree") {
      ctx.fillStyle = "#251e22";
      ctx.fillRect(px + 12, py + 7, 7, 23);
      ctx.fillRect(px + 4, py + 13, 24, 4);
      ctx.fillRect(px + 3, py + 7, 4, 10);
      ctx.fillRect(px + 22, py + 4, 4, 12);
      ctx.fillStyle = "#4f3a35";
      ctx.fillRect(px + 13, py + 8, 3, 20);
      ctx.fillRect(px + 6, py + 14, 19, 2);
    }
  }
}

export function drawStaticBossRoomDecor(ctx: CanvasRenderingContext2D, level: FloorLevel) {
  const room = roomOf(level);
  const style = level.bossRoomStyle;
  if (!room || !style) return;
  if (style === "thornlord") drawForestProps(ctx, room);
  else drawCryptProps(ctx, room, style);
  drawStaticProps(ctx, room, style);
}

export function drawStaticTeleportPit(ctx: CanvasRenderingContext2D, pit?: TeleportPitRecord) {
  if (!pit) return;
  const x = pit.x * TILE;
  const y = pit.y * TILE;
  const width = pit.width * TILE;
  const height = pit.height * TILE;
  const forest = pit.style === "wilds";
  const stone = forest ? "#3c4738" : "#554a52";
  ctx.fillStyle = "#100c12";
  ctx.fillRect(x - 2, y - 2, width + 4, height + 4);
  ctx.fillStyle = stone;
  ctx.fillRect(x, y, width, height);
  ctx.fillStyle = forest ? "#151d13" : "#120d17";
  ctx.fillRect(x + 3, y + 3, width - 6, height - 6);
  ctx.fillStyle = forest ? "#71745c" : "#92838b";
  ctx.fillRect(x, y, width, 2);
  ctx.fillRect(x, y + height - 2, width, 2);
  ctx.fillRect(x, y, 2, height);
  ctx.fillRect(x + width - 2, y, 2, height);
  for (let col = 1; col < pit.width; col += 1) {
    ctx.fillStyle = forest ? "#4d593f" : "#766b72";
    ctx.fillRect(x + col * TILE, y, 1, 3);
    ctx.fillRect(x + col * TILE, y + height - 3, 1, 3);
  }
  if (pit.open) {
    ctx.fillStyle = forest ? "rgba(61,109,17,0.5)" : "rgba(86,55,138,0.55)";
    ctx.fillRect(x + 3, y + 3, width - 6, height - 6);
  }
}

function drawCryptPitRunes(
  ctx: CanvasRenderingContext2D,
  pit: TeleportPitRecord,
  time: number,
  camera: CameraPosition,
) {
  const cx = (pit.x + pit.width / 2) * TILE - camera.x;
  const cy = (pit.y + pit.height / 2) * TILE - camera.y;
  const forest = pit.style === "wilds";
  const color = forest ? "#5dcaa5" : "#afa9ec";
  for (let index = 0; index < 8; index += 1) {
    const angle = time * 0.65 + index * Math.PI / 4;
    const rx = pit.width * TILE * 0.34;
    const ry = pit.height * TILE * 0.33;
    const runeX = cx + Math.cos(angle) * rx;
    const runeY = cy + Math.sin(angle) * ry;
    ctx.save();
    ctx.translate(runeX, runeY);
    ctx.rotate(angle);
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.65 + Math.sin(time * 3 + index) * 0.2;
    ctx.fillRect(-2, -1, 4, 2);
    ctx.fillRect(-1, -3, 2, 6);
    ctx.restore();
  }
  if (!pit.open) return;
  for (let spark = 0; spark < 12; spark += 1) {
    const phase = (time * (0.8 + (spark % 4) * 0.08) + spark * 0.173) % 1;
    const x = cx + Math.sin(spark * 1.9 + time * 1.2) * pit.width * TILE * 0.35;
    const y = cy + pit.height * TILE * 0.36 - phase * 24;
    ctx.fillStyle = spark % 3 === 0 ? "#afa9ec" : "#e8803a";
    ctx.globalAlpha = 1 - phase;
    ctx.fillRect(Math.round(x), Math.round(y), spark % 3 === 0 ? 2 : 1, spark % 3 === 0 ? 2 : 1);
  }
  ctx.globalAlpha = 1;
  for (let flame = 0; flame < 9; flame += 1) {
    const fx = cx - pit.width * TILE * 0.34 + flame * 5;
    const height = 5 + ((Math.sin(time * 11 + flame * 1.4) + 1) * 3);
    const fy = cy + pit.height * TILE * 0.27 - height;
    ctx.fillStyle = flame % 3 === 0 ? "#afa9ec" : flame % 2 ? "#e8803a" : "#7f77dd";
    ctx.globalAlpha = 0.75 + Math.sin(time * 8 + flame) * 0.15;
    ctx.fillRect(Math.round(fx), Math.round(fy), 3, Math.round(height));
    ctx.fillStyle = "#f7cf96";
    ctx.fillRect(Math.round(fx + 1), Math.round(fy + 2), 1, Math.max(1, Math.round(height - 4)));
  }
  ctx.globalAlpha = 1;
}

export function drawAnimatedBossRoomAndPit(
  ctx: CanvasRenderingContext2D,
  state: any,
  cameraX: number,
  cameraY: number,
  time: number,
) {
  const pit = state.level?.teleportPit as TeleportPitRecord | undefined;
  if (pit) drawCryptPitRunes(ctx, pit, time, { x: cameraX, y: cameraY });
  const room = roomOf(state.level);
  const style = state.level?.bossRoomStyle as BossRoomStyle | undefined;
  if (!room || !style) return;
  const cx = room.bossSpawn.x * TILE + TILE / 2 - cameraX;
  const cy = room.bossSpawn.y * TILE + TILE / 2 - cameraY;
  if (cx < -100 || cx > getGameViewWidth() + 100 || cy < -100 || cy > GBA_H + 100) return;

  if (style === "malakar") {
    const pulse = 0.32 + (Math.sin(time * 1.4) + 1) * 0.11;
    ctx.save();
    ctx.strokeStyle = `rgba(164,105,229,${pulse})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 47 + Math.sin(time) * 2, 47 + Math.sin(time) * 2, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    const flameProps = bossRoomProps(room, style).filter((prop) => prop.kind === "brazier");
    flameProps.forEach((prop, index) => {
      const fx = prop.x * TILE + TILE / 2 - cameraX;
      const fy = prop.y * TILE + 7 - cameraY;
      const flicker = Math.sin(time * 12 + index * 2.1);
      ctx.fillStyle = "rgba(232,128,58,0.24)";
      ctx.fillRect(fx - 5, fy - 9 - flicker * 2, 10, 12);
      ctx.fillStyle = index % 2 ? "#ffbd56" : "#e8803a";
      ctx.fillRect(fx - 2, fy - 5 - flicker * 2, 4, 7 + flicker);
      ctx.fillStyle = "#fff0b2";
      ctx.fillRect(fx - 1, fy - 3 - flicker * 2, 2, 4);
    });
    // Candle flames and slowly falling dust are small direct pixel marks.
    for (let candle = 0; candle < 8; candle += 1) {
      const x = room.x * TILE + (3 + candle * 7 % (room.w - 6)) * TILE - cameraX;
      const y = (candle % 2 ? room.y + room.h - 3 : room.y + 3) * TILE - cameraY;
      ctx.fillStyle = "#d4513a";
      ctx.fillRect(x, y, 2, 3);
      ctx.fillStyle = candle % 2 ? "#f4b54d" : "#ffdb8a";
      ctx.fillRect(x, y - 2 - Math.sin(time * 9 + candle) * 1.4, 2, 2);
    }
    for (let mote = 0; mote < 9; mote += 1) {
      const x = room.x * TILE + ((mote * 17 + time * (5 + mote % 3)) % (room.w * TILE)) - cameraX;
      const y = room.y * TILE + ((mote * 31 + time * 13) % (room.h * TILE)) - cameraY;
      ctx.fillStyle = mote % 3 ? "rgba(186,164,179,0.42)" : "rgba(166,108,201,0.45)";
      ctx.fillRect(x, y, 1, 1);
    }
  } else if (style === "thornlord") {
    for (let mote = 0; mote < 14; mote += 1) {
      const x = room.x * TILE + ((mote * 29 + Math.sin(time * 0.7 + mote) * 9 + 20) % (room.w * TILE)) - cameraX;
      const y = room.y * TILE + ((mote * 19 - time * (4 + mote % 4) + room.h * TILE * 2) % (room.h * TILE)) - cameraY;
      ctx.fillStyle = mote % 2 ? "rgba(115,229,167,0.55)" : "rgba(153,206,231,0.55)";
      ctx.fillRect(Math.round(x), Math.round(y), 2, 2);
    }
    const flameProps = bossRoomProps(room, style).filter((prop) => prop.kind === "brazier");
    flameProps.forEach((prop, index) => {
      const fx = prop.x * TILE + TILE / 2 - cameraX;
      const fy = prop.y * TILE + 7 - cameraY;
      ctx.fillStyle = "#a6d7af";
      ctx.fillRect(fx - 2, fy - 3 - Math.sin(time * 8 + index) * 2, 4, 4);
    });
  } else {
    const pulse = 0.2 + (Math.sin(time * 1.5) + 1) * 0.08;
    ctx.save();
    ctx.strokeStyle = `rgba(77,211,222,${pulse})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 60 + Math.sin(time) * 2, 38 + Math.sin(time) * 2, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    for (let mote = 0; mote < 10; mote += 1) {
      const x = room.x * TILE + ((mote * 23 + time * (4 + mote % 3)) % (room.w * TILE)) - cameraX;
      const y = room.y * TILE + ((mote * 17 - time * (3 + mote % 4) + room.h * TILE * 2) % (room.h * TILE)) - cameraY;
      ctx.fillStyle = mote % 2 ? "rgba(81,213,223,0.45)" : "rgba(190,130,230,0.38)";
      ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
    }
  }
}

export function drawTeleportPitJumpOverlay(
  ctx: CanvasRenderingContext2D,
  jumpTime: number | null | undefined,
) {
  if (typeof jumpTime !== "number") return;
  const fade = Math.max(0, Math.min(1, (jumpTime - 0.55) / 0.4));
  if (fade <= 0) return;
  ctx.fillStyle = `rgba(126,110,218,${fade * 0.72})`;
  ctx.fillRect(0, 0, getGameViewWidth(), GBA_H);
  if (jumpTime > 0.82) {
    const flash = Math.max(0, 1 - (jumpTime - 0.82) / 0.13);
    ctx.fillStyle = `rgba(238,232,255,${flash * 0.86})`;
    ctx.fillRect(0, 0, getGameViewWidth(), GBA_H);
  }
}
