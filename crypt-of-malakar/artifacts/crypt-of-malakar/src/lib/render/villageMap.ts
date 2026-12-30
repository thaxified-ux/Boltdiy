import { setCanvasUiFont } from "./uiText";
import {
  ASHFEN_BUILDING_DEPTHS,
  ASHFEN_LEGACY_BUILDING_DEPTHS,
  ASHFEN_LEGACY_VILLAGE_OBJECTS,
  ASHFEN_VILLAGE_OBJECTS,
  drawAshfenVillageObject,
} from "../ashfenVillageArt";
import {
  ASHFEN_LANDMARKS,
  ASHFEN_LEGACY_VILLAGE_SAVE_VERSION,
  ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION,
  getAshfenVillagers,
} from "../ashfenWalkableVillage";
import { drawAshfenVillageNpc } from "./sprites";
import { getAshfenQuestEntries, normalizeAshfenQuestProgress } from "../ashfenVillage";
import { shouldShowElderQuestMarker } from "../village/questPresentation";

export type VillageDrawable = {
  y: number;
  fn: () => void;
};

export function appendVillageMapDrawables(
  ctx: CanvasRenderingContext2D,
  state: any,
  cameraX: number,
  cameraY: number,
  time: number,
  drawables: VillageDrawable[],
  villagersOnSeparateLayer = false,
) {
  // Bellwater draws its own map and residents; these are Ashfen's.
  if (state.villageOpen && state.walkableVillage && state.villageTownId !== "bellwater") {
    const villageVersion = state.walkableVillageVersion ?? ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION;
    const legacy = villageVersion === ASHFEN_LEGACY_VILLAGE_SAVE_VERSION;
    const paintedMap = villageVersion === ASHFEN_WALKABLE_VILLAGE_SAVE_VERSION;
    if (!paintedMap) {
      const objects = legacy ? ASHFEN_LEGACY_VILLAGE_OBJECTS : ASHFEN_VILLAGE_OBJECTS;
      const depths = legacy ? ASHFEN_LEGACY_BUILDING_DEPTHS : ASHFEN_BUILDING_DEPTHS;
      for (const objectId of objects) {
        const depthKey = objectId === "borderWoods" ? "northWoods" : objectId;
        const y = depths[depthKey as keyof typeof depths] ?? 0;
        drawables.push({
          y,
          fn: () => drawAshfenVillageObject(ctx, objectId, cameraX, cameraY, time, villageVersion),
        });
      }
    }
    const ghostVisible = Boolean(state.ashfenQuests?.malakarDefeated);
    for (const villager of getAshfenVillagers(villageVersion)) {
      if (villager.id === "ghost" && !ghostVisible) continue;
      const npc = { id: villager.id, x: villager.x, y: villager.y, dir: villager.direction };
      const drawMarker = () => {
        if (state.nearbyVillageTarget !== villager.id) return;
        if (villager.id === "elder") {
          const progress = normalizeAshfenQuestProgress(state.ashfenQuests);
          if (!shouldShowElderQuestMarker(getAshfenQuestEntries(progress), progress.acceptedQuestIds)) return;
        }
        ctx.save();
        ctx.textAlign = "center";
        setCanvasUiFont(ctx, 4);
        ctx.lineWidth = 2;
        ctx.strokeStyle = "#21170a";
        ctx.strokeText("!", villager.x - cameraX, villager.y - cameraY - 19);
        ctx.fillStyle = "#f6d64e";
        ctx.fillText("!", villager.x - cameraX, villager.y - cameraY - 19);
        ctx.restore();
      };
      if (villagersOnSeparateLayer) {
        if (state.nearbyVillageTarget === villager.id) {
          drawables.push({ y: villager.y, fn: drawMarker });
        }
      } else {
        drawables.push({
          y: villager.y,
          fn: () => {
            const alpha = villager.id === "ghost"
              ? 0.62 + 0.15 * Math.sin(time * 2.5)
              : 1;
            drawAshfenVillageNpc(ctx, npc, cameraX, cameraY, time, alpha);
            drawMarker();
          },
        });
      }
    }
    if (paintedMap) {
      const bench = ASHFEN_LANDMARKS.find((landmark) => landmark.id === "craftingBench");
      if (bench) {
        drawables.push({
          y: bench.y,
          fn: () => {
            const x = bench.x - cameraX;
            const y = bench.y - cameraY;
            ctx.save();
            ctx.imageSmoothingEnabled = false;
            ctx.fillStyle = "#17110b";
            ctx.fillRect(x - 8, y + 2, 16, 3);
            ctx.fillStyle = "#634322";
            ctx.fillRect(x - 8, y - 3, 16, 4);
            ctx.fillStyle = "#a77a42";
            ctx.fillRect(x - 7, y - 4, 14, 2);
            ctx.fillStyle = "#392518";
            ctx.fillRect(x - 6, y + 1, 2, 5);
            ctx.fillRect(x + 4, y + 1, 2, 5);
            ctx.fillStyle = "#d2ad61";
            ctx.fillRect(x - 2, y - 2, 2, 1);
            ctx.fillRect(x + 2, y - 2, 2, 1);
            ctx.restore();
          },
        });
      }
      for (const landmark of ASHFEN_LANDMARKS) {
        if (state.nearbyVillageTarget !== landmark.id) continue;
        drawables.push({
          y: landmark.y,
          fn: () => {
            const markerY = landmark.y - cameraY - 16 + Math.sin(time * 5) * 1.5;
            ctx.save();
            ctx.textAlign = "center";
            setCanvasUiFont(ctx, 4);
            ctx.lineWidth = 2;
            ctx.strokeStyle = "#21170a";
            ctx.strokeText("!", landmark.x - cameraX, markerY);
            ctx.fillStyle = "#f6d64e";
            ctx.fillText("!", landmark.x - cameraX, markerY);
            ctx.restore();
          },
        });
      }
    }
  }
}
