import { GBA_H, getGameViewWidth, snapToScenePixel, TILE } from "./constants";
import { formatVt323Text, setCanvasUiFont } from "./uiText";
import type { Theme } from "./types";
import {
  drawBiomeLightAndVignette,
  drawVillageLights,
} from "./lighting";
import { drawMinimap } from "./minimap";
import { appendVillageMapDrawables, type VillageDrawable } from "./villageMap";
import {
  drawBossProjectiles,
  drawEnemyAttackTelegraphs,
  drawGuardianTelegraph,
} from "./bosses";
import { drawEnemySprite, drawHero, getHeroSkillPose } from "./sprites";
import { drawFallenBoss, preloadBossSpriteSheets } from "./bossSprites";
import { getFallenBosses } from "./bossPose";
import {
  drawArcanistBurn,
  drawArcanistWorldEffects,
} from "./arcanistSprites";
import { getEnemyAtlasDeathProgress, isAtlasedEnemyKind } from "./enemyAtlases";
import {
  drawEnemyAura,
  drawEnemyOverlays,
  drawParticlesMotesAndFloatingText,
  drawFloatingCombatText,
  drawSkillEffects,
} from "./effects";
import { layoutChampionLabels } from "./championLabels";
import { drawLootAndTomas } from "./objects";
import {
  drawContextualMessages,
  drawGameHud,
  drawScreenOverlay,
  type HudDomOverlayRefs,
} from "./hud";
import { drawWorldTiles } from "./worldTiles";
import {
  drawPaintedFloorAtmosphere,
  type PaintedWallTorch,
} from "./paintedFloorBackground";
import type { SpriteShot } from "./types";
import {
  drawAnimatedBossRoomAndPit,
  drawTeleportPitJumpOverlay,
} from "./bossRoomDecor";
import { getWorldTargetCue, getTargetArrowPosition } from "./targetArrow";
import { DEATH_SCREEN_FADE_SECONDS, HERO_ANIMATION_DURATIONS } from "./heroAnimations";
import { getPendingWarlockSeal } from "../progression/relicSeal";
import { getAshfenStoryGuideTarget } from "../village/villageRuntime";
import { getBellwaterGuideTarget } from "../bellwaterVillage";

export type GameSceneRenderOptions = {
  theme: Theme;
  shakeEnabled: boolean;
  touchActionsEnabled: boolean;
  showFps?: boolean;
  fps?: number;
  hudDomOverlay?: HudDomOverlayRefs;
  guardianSlamWindup: number;
  guardianSlamRadius: number;
  isBossRoomSealed: (state: any) => boolean;
  getBossRoomGatePosition: (level: any) => { x: number; y: number };
  playerHitOpacity: (protectionRemaining: number, nowMs: number) => number;
  villageBackgroundVisible?: boolean;
  villageCharactersOnBackground?: boolean;
  paintedFloorBackgroundVisible?: boolean;
  paintedFloorTorches?: readonly PaintedWallTorch[];
  overlayMessage?: string;
  deathAnimation?: boolean;
  landscapeLayout?: boolean;
};

const drawLists = new WeakMap<HTMLCanvasElement, VillageDrawable[]>();
const EMPTY_PAINTED_TORCHES: readonly PaintedWallTorch[] = [];

function drawStairTargetArrow(
  ctx: CanvasRenderingContext2D,
  state: any,
  cameraX: number,
  cameraY: number,
) {
  const level = state.level;
  if (
    !level?.stairsEliteRequired ||
    level.stairsUnlocked
  ) return;
  const hero = state.hero;
  const pendingSeal = getPendingWarlockSeal(state);
  if (pendingSeal) {
    const viewWidth = getGameViewWidth();
    const cue = getWorldTargetCue({
      heroX: hero.x,
      heroY: hero.y,
      targetX: pendingSeal.x,
      targetY: pendingSeal.y,
      cameraX,
      cameraY,
      viewWidth,
      viewHeight: GBA_H,
      margin: 8,
      topInset: 25,
    });
    if (cue?.type === "marker") {
      drawWarlockSealMarker(ctx, cue.x, cue.y);
      return;
    }
    if (cue?.type === "edge-arrow") drawDirectionArrow(ctx, cue, "#68dce0");
    return;
  }
  if ((level.stairsKillGoal ?? 0) - (level.stairsKillCount ?? 0) > 2) return;
  const nearest = (state.enemies ?? [])
    .filter((enemy: any) => enemy.hp > 0 && !enemy.boss)
    .sort((a: any, b: any) =>
      Math.hypot(a.x - hero.x, a.y - hero.y) -
      Math.hypot(b.x - hero.x, b.y - hero.y)
    )[0];
  if (!nearest) return;
  const point = getTargetArrowPosition({
    heroX: hero.x,
    heroY: hero.y,
    targetX: nearest.x,
    targetY: nearest.y,
    cameraX,
    cameraY,
    viewWidth: getGameViewWidth(),
    viewHeight: GBA_H,
    topInset: 25,
  });
  if (!point) return;
  drawDirectionArrow(ctx, point, "#ffd24a");
}

function drawVillageStoryGuideCue(
  ctx: CanvasRenderingContext2D,
  state: any,
  cameraX: number,
  cameraY: number,
  time: number,
) {
  const target = state.villageOpen && state.villageTownId === "bellwater"
    ? getBellwaterGuideTarget(state)
    : getAshfenStoryGuideTarget(state);
  if (!target) return;
  const cue = getWorldTargetCue({
    heroX: state.hero.x,
    heroY: state.hero.y,
    targetX: target.x,
    targetY: target.y,
    cameraX,
    cameraY,
    viewWidth: getGameViewWidth(),
    viewHeight: GBA_H,
    margin: 8,
    topInset: 26,
  });
  if (!cue) return;
  if (cue.type === "edge-arrow") {
    const viewWidth = getGameViewWidth();
    const readablePoint = cue.y <= 28
      ? {
          ...cue,
          // The top-left edge is occupied by the HP/MP bars and objective.
          // Keep a north-pointing guide in the clear gap before the minimap.
          x: Math.max(cue.x, Math.min(viewWidth - 48, 150)),
        }
      : cue;
    drawDirectionArrow(ctx, readablePoint, "#f6d64e");
    return;
  }
  if (state.nearbyVillageTarget === target.id) return;

  const x = snapToScenePixel(cue.x);
  const y = snapToScenePixel(cue.y - 18 + Math.sin(time * 5) * 1.25);
  ctx.save();
  ctx.fillStyle = "rgba(18, 12, 5, 0.9)";
  ctx.fillRect(x - 3, y - 5, 6, 7);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  setCanvasUiFont(ctx, 4);
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#21170a";
  ctx.strokeText("!", x, y - 1);
  ctx.fillStyle = "#f6d64e";
  ctx.fillText("!", x, y - 1);
  ctx.restore();
}

function drawDirectionArrow(
  ctx: CanvasRenderingContext2D,
  point: { x: number; y: number; angle: number },
  color: string,
) {
  ctx.save();
  ctx.translate(snapToScenePixel(point.x), snapToScenePixel(point.y));
  ctx.rotate(point.angle);
  ctx.globalAlpha = 0.9;
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "#17100a";
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(5, 0);
  ctx.lineTo(-4, -3.5);
  ctx.lineTo(-2, 0);
  ctx.lineTo(-4, 3.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawWarlockSealMarker(
  ctx: CanvasRenderingContext2D,
  screenX: number,
  screenY: number,
) {
  const x = snapToScenePixel(screenX);
  const y = snapToScenePixel(screenY);
  ctx.save();
  ctx.globalAlpha = 0.92;
  ctx.strokeStyle = "#102325";
  ctx.fillStyle = "#68d8dc";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, y - 2);
  ctx.lineTo(x - 4, y - 8);
  ctx.lineTo(x - 1, y - 8);
  ctx.lineTo(x - 1, y - 14);
  ctx.lineTo(x + 1, y - 14);
  ctx.lineTo(x + 1, y - 8);
  ctx.lineTo(x + 4, y - 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export type SceneCamera = {
  cameraX: number;
  cameraY: number;
};

export function getGameSceneCamera(state: any, shakeEnabled: boolean): SceneCamera {
  const shakeAmount = shakeEnabled ? state.shake : 0;
  const shakeX = (Math.random() - 0.5) * shakeAmount;
  const shakeY = (Math.random() - 0.5) * shakeAmount;
  return {
    cameraX: snapToScenePixel(state.cam.x + shakeX),
    cameraY: snapToScenePixel(state.cam.y + shakeY),
  };
}

export function drawGameScene(
  canvas: HTMLCanvasElement,
  state: any,
  options: GameSceneRenderOptions,
  cameraOverride?: SceneCamera,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const viewWidth = getGameViewWidth();
  const theme = options.theme;
  const time = state.t as number;
  // The canvas may hold several device pixels per logical pixel. Everything
  // below keeps drawing in logical coordinates.
  ctx.setTransform(canvas.width / viewWidth, 0, 0, canvas.height / GBA_H, 0, 0);
  ctx.imageSmoothingEnabled = false;
  const paintedAshfen = Boolean(
    state.villageOpen &&
    state.walkableVillage &&
    state.walkableVillageVersion === 3,
  );
  const villageCharactersOnBackground = Boolean(
    paintedAshfen && options.villageCharactersOnBackground,
  );
  canvas.dataset.characterLayer = villageCharactersOnBackground
    ? "sharp-village"
    : "game-canvas";
  const paintedFloorBackgroundVisible = Boolean(
    options.paintedFloorBackgroundVisible && !paintedAshfen && !state.villageOpen,
  );
  if (
    (paintedAshfen && options.villageBackgroundVisible) ||
    paintedFloorBackgroundVisible
  ) {
    ctx.clearRect(0, 0, viewWidth, GBA_H);
  } else {
    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, viewWidth, GBA_H);
  }

  const { cameraX, cameraY } = cameraOverride ??
    getGameSceneCamera(state, options.shakeEnabled);

  if (state.enemies.some((enemy: any) => enemy.kind === "malakar" || enemy.kind === "thornlord" || enemy.kind === "reaper")) {
    preloadBossSpriteSheets();
  }

  drawWorldTiles(ctx, state, cameraX, cameraY, time, theme, {
    isBossRoomSealed: options.isBossRoomSealed,
    getBossRoomGatePosition: options.getBossRoomGatePosition,
    paintedFloor: paintedFloorBackgroundVisible,
  });
  if (paintedFloorBackgroundVisible && !state.level?.bossRoom) {
    drawPaintedFloorAtmosphere(
      ctx,
      theme,
      cameraX,
      cameraY,
      time,
      options.paintedFloorTorches ?? EMPTY_PAINTED_TORCHES,
    );
  }
  const specialEffectsTime = state.pitEffectsTime ?? time;
  drawAnimatedBossRoomAndPit(ctx, state, cameraX, cameraY, specialEffectsTime);

  drawEnemyAttackTelegraphs(ctx, state.enemies, cameraX, cameraY, time);
  drawLootAndTomas(ctx, state, cameraX, cameraY, time);
  drawVillageLights(ctx, state, cameraX, cameraY, time);

  // Static buildings and people share the same y-sort as the player.
  let drawables = drawLists.get(canvas);
  if (!drawables) {
    drawables = [];
    drawLists.set(canvas, drawables);
  }
  drawables.length = 0;
  appendVillageMapDrawables(
    ctx,
    state,
    cameraX,
    cameraY,
    time,
    drawables,
    villageCharactersOnBackground,
  );
  setCanvasUiFont(ctx, 4);
  const championLabelPositions = layoutChampionLabels(
    state.enemies
      .filter((enemy: any) => enemy.hp > 0 && enemy.elite && !enemy.boss)
      .map((enemy: any) => ({
        id: enemy.id,
        x: enemy.x - cameraX,
        baselineY: enemy.y - cameraY - 16,
        width: ctx.measureText(formatVt323Text(enemy.elite)).width + 4,
      })),
  );
  for (const enemy of state.enemies) {
    if (enemy.boss && options.isBossRoomSealed(state)) continue;
    const enemyScreenX = enemy.x - cameraX;
    const enemyScreenY = enemy.y - cameraY;
    if (
      enemyScreenX < -36 || enemyScreenX > viewWidth + 36 ||
      enemyScreenY < -40 || enemyScreenY > GBA_H + 40
    ) continue;
    drawables.push({
      y: enemy.y,
      fn: () => {
        const screenEnemy = {
          ...enemy,
          x: enemy.x - cameraX,
          y: enemy.y - cameraY,
        };
        if (enemy.hp <= 0) {
          const death = getEnemyAtlasDeathProgress(enemy, state.t);
          if (death?.active) {
            drawEnemySprite(
              ctx,
              screenEnemy,
              state.t,
              Infinity,
              death.opacity,
              enemy,
            );
          }
          return;
        }
        if (enemy.guardian) {
          drawGuardianTelegraph(
            ctx,
            enemy,
            cameraX,
            cameraY,
            state.t,
            options.guardianSlamWindup,
            options.guardianSlamRadius,
          );
        }
        drawEnemyAura(ctx, enemy, screenEnemy.x, screenEnemy.y, state.t);
        const animationTime = enemy.kind === "malakar" || enemy.kind === "thornlord" || enemy.kind === "reaper"
          ? state.t
          : isAtlasedEnemyKind(enemy.kind)
          ? state.t
          : enemy.animT ?? state.t;
        drawEnemySprite(
          ctx,
          screenEnemy,
          animationTime,
          Math.hypot(enemy.x - state.hero.x, enemy.y - state.hero.y),
          1,
          enemy,
          state.hero.x - enemy.x,
        );
        drawArcanistBurn(
          ctx,
          enemy,
          state.arcanistBurns,
          cameraX,
          cameraY,
        );
        drawEnemyOverlays(
          ctx,
          enemy,
          screenEnemy.x,
          screenEnemy.y,
          cameraX,
          cameraY,
          championLabelPositions.get(enemy.id),
        );
      },
    });
  }
  for (const boss of getFallenBosses(time, state.level)) {
    drawables.push({
      y: boss.y,
      fn: () => drawFallenBoss(ctx, boss, time, cameraX, cameraY),
    });
  }
  const hero = state.hero;
  const jumpProgress = typeof state.pitJumpT === "number"
    ? Math.min(1, state.pitJumpT / 0.82)
    : 0;
  drawables.push({
    y: hero.y,
    fn: () =>
      drawHero(
        ctx,
        snapToScenePixel(hero.x - cameraX),
        snapToScenePixel(hero.y - cameraY + jumpProgress * 11),
          hero.attacking > 0 && hero.attackDir
            ? hero.attackDir
            : hero.dir,
        hero.step,
        hero.attacking > 0,
        hero.hurtT,
        hero.equip,
        hero.animT ?? time,
        options.playerHitOpacity(hero.hitProtectionT ?? 0, state.t * 1000) * (1 - jumpProgress),
        hero.classId ?? "warrior",
        hero.walkedDistance ?? 0,
        Boolean(hero.moving),
        !villageCharactersOnBackground,
          Boolean(state.villageOpen && state.walkableVillage),
          {
            classChosen: Boolean(state.classChosen),
            running: Boolean(
              hero.dashT > 0 ||
              (hero.bless?.id === "speed" && hero.bless?.t > 0) ||
              (
                hero.floorBlessingType === "swift" &&
                hero.floorBlessingDepth === state.depth
              ),
            ),
            dead: Boolean(options.deathAnimation),
            deathT: hero.deathT ?? 0,
            attackRemaining: hero.attacking,
            ...getHeroSkillPose(hero),
          },
      ),
  });
  drawables.sort((a, b) => a.y - b.y);
  for (const drawable of drawables) drawable.fn();

  drawBossProjectiles(ctx, (state.shots ?? []) as SpriteShot[], cameraX, cameraY, time);
  drawArcanistWorldEffects(ctx, state, cameraX, cameraY);
  drawSkillEffects(ctx, hero, cameraX, cameraY, time);
  drawParticlesMotesAndFloatingText(
    ctx,
    state,
    cameraX,
    cameraY,
    time,
    theme.mote,
    false,
  );
  drawBiomeLightAndVignette(ctx, hero, cameraX, cameraY, time, theme, state);
  // The short white impact must remain white rather than being swallowed by
  // the crypt's darkness. Reuse the existing sprite/transparent-pixel filter.
  for (const enemy of state.enemies) {
    if (enemy.hp <= 0 || (enemy.hitFlashT ?? 0) <= 0) continue;
    drawEnemySprite(
      ctx,
      { ...enemy, x: enemy.x - cameraX, y: enemy.y - cameraY },
      state.t,
      Math.hypot(enemy.x - hero.x, enemy.y - hero.y),
      1,
      enemy,
      hero.x - enemy.x,
    );
  }
  drawFloatingCombatText(ctx, state, cameraX, cameraY);
  drawStairTargetArrow(ctx, state, cameraX, cameraY);
  drawVillageStoryGuideCue(ctx, state, cameraX, cameraY, time);
  drawMinimap(ctx, state, options.isBossRoomSealed);
  drawGameHud(ctx, state, {
    touchActionsEnabled: options.touchActionsEnabled,
    bossRoomSealed: options.isBossRoomSealed,
    showFps: options.showFps,
    fps: options.fps,
    domOverlay: options.hudDomOverlay,
    drawBars: true,
  });
  drawContextualMessages(ctx, state, {
    bossRoomSealed: options.isBossRoomSealed,
    cameraX,
    cameraY,
  });
  if (options.overlayMessage) {
    // The hero falls in plain sight before the screen darkens.
    const strength = options.deathAnimation
      ? ((hero.deathT ?? 0) - HERO_ANIMATION_DURATIONS.death) / DEATH_SCREEN_FADE_SECONDS
      : 1;
    drawScreenOverlay(ctx, options.overlayMessage, strength);
  }
  drawTeleportPitJumpOverlay(ctx, state.pitJumpT);
}
