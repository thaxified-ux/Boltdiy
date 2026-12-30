import { GBA_H, getGameViewWidth } from "./constants";
import type { Theme } from "./types";
import { createRenderSurface } from "./cache";
import { bossRoomProps } from "../bossRoomDetails";
import { ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION } from "../ashfenWalkableVillage";

type RadialSurface = {
  canvas: HTMLCanvasElement;
};

const radialSurfaces = new Map<string, RadialSurface>();
const vignetteSurfaces = new WeakMap<HTMLCanvasElement, Map<string, HTMLCanvasElement>>();

function radialSurface(
  host: HTMLCanvasElement,
  radius: number,
  innerRadius: number,
  color: string,
  alpha: number,
) {
  const key = `${radius}|${innerRadius}|${color}|${alpha}`;
  let surface = radialSurfaces.get(key);
  if (!surface) {
    const created = createRenderSurface(host, radius * 2, radius * 2);
    const gradient = created.context.createRadialGradient(
      radius,
      radius,
      innerRadius,
      radius,
      radius,
      radius,
    );
    gradient.addColorStop(0, `rgba(${color},${alpha})`);
    gradient.addColorStop(1, "rgba(0,0,0,0)");
    created.context.fillStyle = gradient;
    created.context.fillRect(0, 0, radius * 2, radius * 2);
    surface = { canvas: created.canvas };
    radialSurfaces.set(key, surface);
  }
  return surface.canvas;
}

function vignetteSurface(host: HTMLCanvasElement, strength: number) {
  const viewWidth = getGameViewWidth();
  let surfaces = vignetteSurfaces.get(host);
  if (!surfaces) {
    surfaces = new Map();
    vignetteSurfaces.set(host, surfaces);
  }
  const key = `${strength}:${viewWidth}`;
  let surface = surfaces.get(key);
  if (!surface) {
    const created = createRenderSurface(host, viewWidth, GBA_H);
    const gradient = created.context.createRadialGradient(
      viewWidth / 2,
      GBA_H / 2,
      40,
      viewWidth / 2,
      GBA_H / 2,
      Math.max(viewWidth / 2, GBA_H * 0.875),
    );
    gradient.addColorStop(0, "rgba(0,0,0,0)");
    gradient.addColorStop(1, `rgba(0,0,0,${strength})`);
    created.context.fillStyle = gradient;
    created.context.fillRect(0, 0, viewWidth, GBA_H);
    surface = created.canvas;
    surfaces.set(key, surface);
  }
  return surface;
}

export function drawVillageLights(
  ctx: CanvasRenderingContext2D,
  state: any,
  cameraX: number,
  cameraY: number,
  time: number,
) {
  if (state.villageOpen && state.walkableVillage && state.villageTownId !== "bellwater") {
    if (state.walkableVillageVersion === ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION) {
      const villageLights = [
        { x: 277.4, y: 59.5, radius: 22, color: "232,128,58", power: 0.24, phase: 0.3 },
        { x: 217, y: 179.5, radius: 9, color: "255,210,104", power: 0.22, phase: 1.2 },
        { x: 222.7, y: 191.6, radius: 9, color: "255,210,104", power: 0.19, phase: 2.1 },
        { x: 121, y: 60.5, radius: 10, color: "255,218,126", power: 0.2, phase: 3.4 },
        { x: 337, y: 142.5, radius: 9, color: "255,218,126", power: 0.2, phase: 4.2 },
        { x: 192, y: 64.3, radius: 18, color: "127,119,221", power: 0.2, phase: 0 },
      ];
      for (const light of villageLights) {
        const sprite = radialSurface(ctx.canvas, light.radius, 1, light.color, 1);
        ctx.save();
        ctx.imageSmoothingEnabled = true;
        ctx.globalCompositeOperation = "lighter";
        const pulse = light.phase === 0
          ? 0.035 + Math.sin(time * 1.1) * 0.025
          : Math.sin(time * 8 + light.phase) * 0.035;
        ctx.globalAlpha = Math.max(0, light.power + pulse);
        ctx.drawImage(
          sprite,
          light.x - cameraX - light.radius,
          light.y - cameraY - light.radius,
        );
        ctx.restore();
      }
      return;
    }
    const villageLights = [
      { x: 534, y: 207, radius: 48, color: "255,132,50", power: 0.24 },
      { x: 310, y: 330, radius: 32, color: "255,198,92", power: 0.2 },
      { x: 116, y: 108, radius: 26, color: "255,188,82", power: 0.15 },
    ];
    for (const light of villageLights) {
      const sprite = radialSurface(ctx.canvas, light.radius, 2, light.color, 1);
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.globalAlpha = light.power + Math.sin(time * 8 + light.x) * 0.035;
      ctx.drawImage(
        sprite,
        light.x - cameraX - light.radius,
        light.y - cameraY - light.radius,
      );
      ctx.restore();
    }
  }
}

export function drawBiomeLightAndVignette(
  ctx: CanvasRenderingContext2D,
  hero: { x: number; y: number },
  cameraX: number,
  cameraY: number,
  time: number,
  theme: Theme,
  state?: any,
) {
  // Light maps are built at logical size; smoothing hides their pixels when the
  // scene is rendered at several device pixels per logical pixel.
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  const hx = hero.x - cameraX;
  const hy = hero.y - cameraY;
  const lr = 46 + Math.sin(time * 2.5) * 4;
  const lightRadius = Math.max(1, Math.round(lr));
  const bossStyle = state?.level?.bossRoomStyle as "malakar" | "thornlord" | "reaper" | undefined;
  const heroLight = radialSurface(
    ctx.canvas,
    lightRadius,
    4,
    theme.glow,
    bossStyle ? 0.28 : 0.18,
  );
  ctx.drawImage(heroLight, hx - lightRadius, hy - lightRadius);

  const pit = state?.level?.teleportPit;
  if (pit) {
    const color = pit.style === "wilds" ? "93,202,165" : "127,119,221";
    const radius = radialSurface(ctx.canvas, 78, 3, color, 1);
    ctx.save();
    ctx.globalAlpha = pit.open ? 0.34 : 0.2;
    ctx.drawImage(
      radius,
      (pit.x + pit.width / 2) * 16 - cameraX - 78,
      (pit.y + pit.height / 2) * 16 - cameraY - 78,
    );
    ctx.restore();
  }

  const room = state?.level?.bossRoom;
  if (room && bossStyle) {
    const isForest = bossStyle === "thornlord";
    const color = isForest ? "93,202,165" : bossStyle === "reaper" ? "72,207,218" : "155,102,221";
    const center = radialSurface(ctx.canvas, 76, 5, color, 1);
    ctx.save();
    ctx.globalAlpha = isForest ? 0.17 : 0.2;
    ctx.drawImage(
      center,
      room.bossSpawn.x * 16 - cameraX - 68,
      room.bossSpawn.y * 16 - cameraY - 68,
    );
    ctx.restore();
    for (const prop of bossRoomProps(room, bossStyle)) {
      if (prop.kind !== "brazier") continue;
      const fire = radialSurface(
        ctx.canvas,
        isForest ? 34 : 42,
        1,
        isForest ? "153,205,165" : "232,128,58",
        1,
      );
      ctx.save();
      ctx.globalAlpha = 0.17 + Math.sin(time * 11 + prop.x) * 0.025;
      ctx.drawImage(
        fire,
        (prop.x + 0.5) * 16 - cameraX - (isForest ? 34 : 42),
        (prop.y + 0.45) * 16 - cameraY - (isForest ? 34 : 42),
      );
      ctx.restore();
    }
  }

  // Keep the ordinary biome vignette unchanged; boss arenas are deliberately
  // darker so only the hero, the ritual/rot, and local fires remain readable.
  ctx.drawImage(vignetteSurface(ctx.canvas, bossStyle ? 0.77 : 0.55), 0, 0);
  ctx.restore();
}
