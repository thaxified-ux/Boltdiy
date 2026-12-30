import {
  ARCHER_WARNING_BLINK_MS,
  ARCHER_WARNING_SIZE,
  GAME_VIEWPORT_BOTTOM_INSET,
  GAME_VIEWPORT_TOP,
  getViewportEdgeWarning,
  OGRE_SLAM,
  TELEGRAPH_COLOR,
  TELEGRAPH_FILL_ALPHA,
  WOLF_SPEED_BURST,
  wolfSpeedBurstDistance,
} from "../enemyTelegraphs";
import {
  BOSS_MELEE_WARNING_RADIUS,
  BOSS_TELEGRAPH_COLOR,
} from "../bossTelegraphs";
import { GBA_H, getGameViewWidth, PAL, snapToScenePixel } from "./constants";
import type { SpriteEnemy, SpriteShot } from "./types";
import { drawRangerProjectile } from "./rangerSprites";
import { drawArcanistProjectile } from "./arcanistSprites";
import { drawBossSprite, drawBossSpriteOrFallback } from "./bossSprites";
import type { BossPose } from "./bossPose";
import { drawEyeMagicBullet, drawWarlockMagicBullet } from "./enemyAtlases";

export function drawMalakar(
  ctx: CanvasRenderingContext2D,
  enemy: SpriteEnemy,
  time: number,
  pose?: BossPose,
) {
  const flash = enemy.hurtT > 0 && Math.floor(enemy.hurtT * 30) % 2 === 0;
  drawBossSpriteOrFallback(
    () => drawBossSprite(ctx, "malakar", enemy.hp, enemy.maxHp, time, enemy.x, enemy.y, flash, pose),
    () => drawMalakarFallback(ctx, enemy, time, flash),
  );
}

function drawMalakarFallback(
  ctx: CanvasRenderingContext2D,
  enemy: SpriteEnemy,
  time: number,
  flash: boolean,
) {
  const rage = enemy.hp / enemy.maxHp < 0.45;
  const robe = flash ? "#fff" : rage ? "#6d1414" : "#3a1030";
  const robeD = flash ? "#fff" : rage ? "#420a0a" : "#230a1e";
  const bone = flash ? "#fff" : "#e8dcc0";
  const eye = rage ? "#ff5a2a" : "#ff2a2a";
  const float = Math.sin(time * 2) * 2;
  const bx = enemy.x - 10;
  const by = enemy.y - 22 + float;

  const gradient = ctx.createRadialGradient(enemy.x, enemy.y - 8 + float, 2, enemy.x, enemy.y - 8 + float, 26);
  gradient.addColorStop(0, rage ? "rgba(255,80,30,0.35)" : "rgba(160,40,200,0.3)");
  gradient.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(enemy.x - 30, enemy.y - 38 + float, 60, 60);

  ctx.fillStyle = "rgba(0,0,0,0.4)";
  ctx.fillRect(bx + 3, enemy.y + 6, 14, 3);

  ctx.fillStyle = robeD;
  ctx.fillRect(bx + 2, by + 12, 16, 14);
  ctx.fillStyle = robe;
  ctx.fillRect(bx + 4, by + 12, 12, 12);
  ctx.fillStyle = bone;
  ctx.fillRect(bx, by + 11, 4, 3);
  ctx.fillRect(bx + 16, by + 11, 4, 3);
  ctx.fillRect(bx + 1, by + 9, 2, 2);
  ctx.fillRect(bx + 17, by + 9, 2, 2);
  ctx.fillStyle = bone;
  ctx.fillRect(bx + 6, by + 3, 8, 8);
  ctx.fillStyle = "#0a0505";
  ctx.fillRect(bx + 7, by + 10, 6, 1);
  ctx.fillStyle = robeD;
  ctx.fillRect(bx + 5, by, 2, 4);
  ctx.fillRect(bx + 13, by, 2, 4);
  ctx.fillStyle = eye;
  ctx.fillRect(bx + 7, by + 6, 2, 2);
  ctx.fillRect(bx + 11, by + 6, 2, 2);
  ctx.fillStyle = "#6b4a2a";
  ctx.fillRect(bx + 19, by + 4, 2, 20);
  ctx.fillStyle = eye;
  const orbPulse = 0.6 + 0.4 * Math.sin(time * 6);
  ctx.globalAlpha = orbPulse;
  ctx.fillRect(bx + 18, by, 4, 4);
  ctx.globalAlpha = 1;
}

export function drawThornlord(
  ctx: CanvasRenderingContext2D,
  enemy: SpriteEnemy,
  time: number,
  pose?: BossPose,
) {
  const flash = enemy.hurtT > 0 && Math.floor(enemy.hurtT * 30) % 2 === 0;
  drawBossSpriteOrFallback(
    () => drawBossSprite(ctx, "thornlord", enemy.hp, enemy.maxHp, time, enemy.x, enemy.y, flash, pose),
    () => drawThornlordFallback(ctx, enemy, time, flash),
  );
}

function drawThornlordFallback(
  ctx: CanvasRenderingContext2D,
  enemy: SpriteEnemy,
  time: number,
  flash: boolean,
) {
  const rage = enemy.hp / enemy.maxHp < 0.45;
  const bark = flash ? "#fff" : rage ? "#6b3a18" : "#4a3319";
  const barkD = flash ? "#fff" : "#2a1c0c";
  const leaf = flash ? "#fff" : rage ? "#d1a33a" : "#5f9b3a";
  const float = Math.sin(time * 1.6) * 2;
  const bx = enemy.x - 12;
  const by = enemy.y - 28 + float;

  const gradient = ctx.createRadialGradient(enemy.x, enemy.y - 10 + float, 2, enemy.x, enemy.y - 10 + float, 30);
  gradient.addColorStop(0, rage ? "rgba(255,170,40,0.35)" : "rgba(120,240,120,0.3)");
  gradient.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(enemy.x - 34, enemy.y - 42 + float, 68, 68);

  ctx.fillStyle = "rgba(0,0,0,0.4)";
  ctx.fillRect(bx + 4, enemy.y + 6, 17, 3);
  ctx.fillStyle = barkD;
  ctx.fillRect(bx + 4, by + 14, 17, 18);
  ctx.fillStyle = bark;
  ctx.fillRect(bx + 6, by + 14, 13, 16);
  ctx.fillStyle = barkD;
  ctx.fillRect(bx + 5, by + 30, 4, 4);
  ctx.fillRect(bx + 16, by + 30, 4, 4);
  ctx.fillStyle = bark;
  ctx.fillRect(bx, by + 16, 6, 3);
  ctx.fillRect(bx + 19, by + 16, 6, 3);
  ctx.fillStyle = leaf;
  ctx.fillRect(bx - 2, by + 13, 4, 4);
  ctx.fillRect(bx + 24, by + 13, 4, 4);
  ctx.fillStyle = bark;
  ctx.fillRect(bx + 7, by + 4, 11, 11);
  ctx.fillStyle = leaf;
  ctx.fillRect(bx + 5, by, 15, 5);
  ctx.fillRect(bx + 3, by + 3, 4, 3);
  ctx.fillRect(bx + 18, by + 3, 4, 3);
  ctx.fillStyle = rage ? "#ff7a2a" : "#ffe14a";
  ctx.fillRect(bx + 9, by + 8, 2, 2);
  ctx.fillRect(bx + 14, by + 8, 2, 2);
  ctx.fillStyle = barkD;
  ctx.fillRect(bx + 9, by + 12, 7, 1);
}

export function drawShot(
  ctx: CanvasRenderingContext2D,
  screenX: number,
  screenY: number,
  color: string,
  time: number,
) {
  const pulse = 0.6 + 0.4 * Math.sin(time * 14);
  const gradient = ctx.createRadialGradient(screenX, screenY, 0, screenX, screenY, 7);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, "rgba(0,0,0,0)");
  ctx.globalAlpha = 0.55 * pulse;
  ctx.fillStyle = gradient;
  ctx.fillRect(screenX - 8, screenY - 8, 16, 16);
  ctx.globalAlpha = 1;
  ctx.fillStyle = color;
  ctx.fillRect(snapToScenePixel(screenX) - 2, snapToScenePixel(screenY) - 2, 4, 4);
  ctx.fillStyle = "#fff";
  ctx.fillRect(snapToScenePixel(screenX) - 1, snapToScenePixel(screenY) - 1, 2, 2);
}

export function drawArrowShot(
  ctx: CanvasRenderingContext2D,
  shot: SpriteShot,
  screenX: number,
  screenY: number,
) {
  const angle = Math.atan2(shot.vy, shot.vx);
  ctx.save();
  ctx.translate(snapToScenePixel(screenX), snapToScenePixel(screenY));
  ctx.rotate(angle);
  ctx.fillStyle = "#22170f";
  ctx.fillRect(-5, -1, 11, 2);
  ctx.fillStyle = "#f4dfb1";
  ctx.fillRect(-4, 0, 9, 1);
  ctx.fillStyle = "#f0d8a4";
  ctx.fillRect(5, -2, 1, 5);
  ctx.fillRect(6, -1, 2, 3);
  ctx.fillStyle = "#a93b24";
  ctx.fillRect(-6, -3, 2, 2);
  ctx.fillRect(-6, 1, 2, 2);
  ctx.restore();
}

export function drawBossProjectiles(
  ctx: CanvasRenderingContext2D,
  shots: SpriteShot[],
  cameraX: number,
  cameraY: number,
  time: number,
) {
  for (const shot of shots) {
    if (shot.kind === "hero" && drawRangerProjectile(ctx, shot, shot.x - cameraX, shot.y - cameraY)) continue;
    if (shot.kind === "hero" && drawArcanistProjectile(ctx, shot, shot.x - cameraX, shot.y - cameraY)) continue;
    if (shot.kind === "eye" && drawEyeMagicBullet(ctx, shot.x - cameraX, shot.y - cameraY, time)) continue;
    if (shot.kind === "warlock" && drawWarlockMagicBullet(ctx, shot.x - cameraX, shot.y - cameraY, time)) continue;
    if (shot.kind === "arrow") {
      // Arrows fly at bow height; the shot itself is tracked along the ground.
      drawArrowShot(ctx, shot, shot.x - cameraX, shot.y - cameraY - 5);
    }
    else drawShot(ctx, shot.x - cameraX, shot.y - cameraY, shot.color, time);
  }
}

export function drawEnemyAttackTelegraphs(
  ctx: CanvasRenderingContext2D,
  enemies: SpriteEnemy[],
  cameraX: number,
  cameraY: number,
  time: number,
) {
  for (const enemy of enemies) {
    if (enemy.hp <= 0) continue;
    if (
      enemy.bossTelegraphKind &&
      (enemy.bossTelegraphT ?? 0) > 0 &&
      enemy.bossAimX !== undefined &&
      enemy.bossAimY !== undefined
    ) {
      const sx = enemy.x - cameraX;
      const sy = enemy.y - cameraY;
      const tx = enemy.bossAimX - cameraX;
      const ty = enemy.bossAimY - cameraY;
      const blink = Math.floor(time * 10) % 2 === 0;
      ctx.save();
      const reaperSweep = enemy.bossTelegraphKind === "sweep";
      const color = enemy.kind === "reaper" || enemy.bellwaterShrineBoss ? "#62d8de" : "#b46bde";
      ctx.strokeStyle = reaperSweep || enemy.bossTelegraphKind === "ripple"
        ? color
        : BOSS_TELEGRAPH_COLOR;
      ctx.fillStyle = ctx.strokeStyle;
      ctx.globalAlpha = blink ? 0.55 : 0.3;
      ctx.lineWidth = 5;
      if (enemy.bossTelegraphKind === "melee") {
        ctx.beginPath();
        ctx.arc(tx, ty, BOSS_MELEE_WARNING_RADIUS, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = blink ? 1 : 0.65;
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 3]);
        ctx.stroke();
      } else if (enemy.bossTelegraphKind === "spikes") {
        ctx.beginPath();
        ctx.arc(tx, ty, 17, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = blink ? 1 : 0.75;
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 2]);
        ctx.stroke();
      } else if (enemy.bossTelegraphKind === "sweep") {
        const angle = Math.atan2(ty - sy, tx - sx);
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.arc(sx, sy, 48, angle - 0.95, angle + 0.95);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = blink ? 1 : 0.72;
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 2]);
        ctx.beginPath();
        ctx.arc(sx, sy, 48, angle - 0.95, angle + 0.95);
        ctx.stroke();
      } else if (enemy.bossTelegraphKind === "ripple") {
        ctx.beginPath();
        ctx.ellipse(tx, ty, 14 + (1 - (enemy.bossTelegraphT ?? 0) / 0.48) * 12,
          6 + (1 - (enemy.bossTelegraphT ?? 0) / 0.48) * 7, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(tx, ty, 6, 3, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.globalAlpha = blink ? 1 : 0.65;
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(tx, ty);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.restore();
    }
    if (enemy.aimT !== undefined && enemy.aimX !== undefined && enemy.aimY !== undefined) {
      const sx = enemy.x - cameraX;
      const sy = enemy.y - cameraY;
      const tx = enemy.aimX - cameraX;
      const ty = enemy.aimY - cameraY;
      const viewportHeight = GBA_H - GAME_VIEWPORT_TOP - GAME_VIEWPORT_BOTTOM_INSET;
      const edgeWarning = getViewportEdgeWarning(
        { x: tx, y: ty - GAME_VIEWPORT_TOP },
        { x: sx, y: sy - GAME_VIEWPORT_TOP },
        getGameViewWidth(),
        viewportHeight,
      );
      ctx.save();
      ctx.strokeStyle = TELEGRAPH_COLOR;
      ctx.fillStyle = TELEGRAPH_COLOR;
      if (edgeWarning) {
        const ex = edgeWarning.x;
        const ey = edgeWarning.y + GAME_VIEWPORT_TOP;
        ctx.globalAlpha = TELEGRAPH_FILL_ALPHA;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(ex, ey);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 2]);
        ctx.beginPath();
        ctx.moveTo(ex, ey);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.setLineDash([]);
        if (Math.floor(time * 1000 / ARCHER_WARNING_BLINK_MS) % 2 === 0) {
          ctx.translate(ex, ey);
          ctx.rotate(edgeWarning.angle);
          const size = ARCHER_WARNING_SIZE;
          ctx.globalAlpha = TELEGRAPH_FILL_ALPHA;
          ctx.beginPath();
          ctx.moveTo(size, 0);
          ctx.lineTo(-size * 0.65, -size * 0.65);
          ctx.lineTo(-size * 0.65, size * 0.65);
          ctx.closePath();
          ctx.fill();
          ctx.globalAlpha = 1;
          ctx.setLineDash([2, 1]);
          ctx.stroke();
        }
      } else {
        ctx.globalAlpha = TELEGRAPH_FILL_ALPHA;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(sx, sy - 2);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 2]);
        ctx.beginPath();
        ctx.moveTo(sx, sy - 2);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = TELEGRAPH_FILL_ALPHA;
        ctx.fillRect(snapToScenePixel(tx) - 3, snapToScenePixel(ty) - 3, 6, 6);
        ctx.globalAlpha = 1;
        ctx.strokeRect(snapToScenePixel(tx) - 3, snapToScenePixel(ty) - 3, 6, 6);
      }
      ctx.restore();
    }
    if (enemy.ogreSlamT !== undefined) {
      const progress = Math.max(0, Math.min(1, 1 - enemy.ogreSlamT / OGRE_SLAM.windupSeconds));
      const radius = Math.max(1, OGRE_SLAM.radius * progress);
      ctx.save();
      ctx.globalAlpha = TELEGRAPH_FILL_ALPHA;
      ctx.fillStyle = TELEGRAPH_COLOR;
      ctx.beginPath();
      ctx.arc(enemy.x - cameraX, enemy.y - cameraY + 2, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = TELEGRAPH_COLOR;
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 2]);
      ctx.beginPath();
      ctx.arc(enemy.x - cameraX, enemy.y - cameraY + 2, OGRE_SLAM.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    if ((enemy.ogreSlamFlashT ?? 0) > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, (enemy.ogreSlamFlashT ?? 0) / OGRE_SLAM.flashSeconds);
      const burst = 1 - Math.min(1, (enemy.ogreSlamFlashT ?? 0) / OGRE_SLAM.flashSeconds);
      const slamX = enemy.x - cameraX;
      const slamY = enemy.y - cameraY + 2;
      ctx.fillStyle = "rgba(255,244,214,0.4)";
      ctx.beginPath();
      ctx.arc(slamX, slamY, OGRE_SLAM.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#fff6dc";
      ctx.lineWidth = 3 - burst * 1.5;
      ctx.beginPath();
      ctx.arc(slamX, slamY, OGRE_SLAM.radius * (0.55 + burst * 0.5), 0, Math.PI * 2);
      ctx.stroke();
      // Cracks thrown out from the club.
      ctx.lineWidth = 1;
      for (let index = 0; index < 8; index += 1) {
        const angle = index * Math.PI / 4 + 0.3;
        const inner = OGRE_SLAM.radius * 0.25;
        const outer = OGRE_SLAM.radius * (index % 2 ? 0.75 : 0.95);
        ctx.beginPath();
        ctx.moveTo(slamX + Math.cos(angle) * inner, slamY + Math.sin(angle) * inner);
        ctx.lineTo(slamX + Math.cos(angle + 0.14) * outer, slamY + Math.sin(angle + 0.14) * outer);
        ctx.stroke();
      }
      ctx.restore();
    }
    if (enemy.kind === "wolf" && (enemy.wolfLungeWindup !== undefined || enemy.wolfLungeT !== undefined)) {
      const sx = enemy.x - cameraX;
      const sy = enemy.y - cameraY;
      ctx.save();
      const dirX = enemy.wolfLungeX ?? 1;
      const dirY = enemy.wolfLungeY ?? 0;
      if (enemy.wolfLungeWindup !== undefined) {
        const length = wolfSpeedBurstDistance(enemy.spd ?? 0);
        const endX = sx + dirX * length;
        const endY = sy + dirY * length;
        const angle = Math.atan2(dirY, dirX);
        ctx.globalAlpha = 0.72;
        ctx.strokeStyle = TELEGRAPH_COLOR;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([3, 2]);
        ctx.beginPath();
        ctx.moveTo(sx, sy + 3);
        ctx.lineTo(endX, endY + 3);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 0.82;
        ctx.fillStyle = TELEGRAPH_COLOR;
        ctx.beginPath();
        ctx.moveTo(endX, endY + 3);
        ctx.lineTo(
          endX - Math.cos(angle - Math.PI / 6) * 5,
          endY + 3 - Math.sin(angle - Math.PI / 6) * 5,
        );
        ctx.lineTo(
          endX - Math.cos(angle + Math.PI / 6) * 5,
          endY + 3 - Math.sin(angle + Math.PI / 6) * 5,
        );
        ctx.closePath();
        ctx.fill();

        const flashOn = Math.floor(
          (WOLF_SPEED_BURST.windupSeconds - enemy.wolfLungeWindup) / 0.1,
        ) % 2 === 0;
        ctx.globalAlpha = flashOn ? 0.95 : 0.38;
        ctx.strokeStyle = flashOn ? "#fff0c2" : TELEGRAPH_COLOR;
        ctx.lineWidth = flashOn ? 1.5 : 1;
        ctx.beginPath();
        ctx.arc(sx, sy + 2, flashOn ? 4 : 3, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        const backX = -dirX;
        const backY = -dirY;
        ctx.strokeStyle = "#e8d18b";
        ctx.lineWidth = 1;
        for (let i = 0; i < 3; i++) {
          const tail = 4 + i * 3;
          ctx.beginPath();
          ctx.moveTo(sx + backX * tail - backY * 2, sy + backY * tail + backX * 2);
          ctx.lineTo(sx + backX * (tail + 3) - backY * 2, sy + backY * (tail + 3) + backX * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(sx + backX * tail + backY * 2, sy + backY * tail - backX * 2);
          ctx.lineTo(sx + backX * (tail + 3) + backY * 2, sy + backY * (tail + 3) - backX * 2);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
    if (enemy.chargeWindup !== undefined && enemy.chargeX !== undefined && enemy.chargeY !== undefined) {
      const pulse = 0.58 + Math.sin(time * 20) * 0.2;
      const sx = enemy.x - cameraX;
      const sy = enemy.y - cameraY;
      const tx = sx + enemy.chargeX * 48;
      const ty = sy + enemy.chargeY * 48;
      ctx.save();
      ctx.globalAlpha = pulse;
      ctx.strokeStyle = "#ffb347";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.fillStyle = "#ff6448";
      ctx.fillRect(snapToScenePixel(tx) - 2, snapToScenePixel(ty) - 2, 4, 4);
      ctx.restore();
    }
  }
}

export function drawGuardianTelegraph(
  ctx: CanvasRenderingContext2D,
  enemy: SpriteEnemy,
  cameraX: number,
  cameraY: number,
  time: number,
  windupSeconds: number,
  radius: number,
) {
  const x = enemy.x - cameraX;
  const y = enemy.y - cameraY;
  ctx.save();
  ctx.strokeStyle = "#ff684d";
  ctx.globalAlpha = 0.8;
  ctx.beginPath();
  ctx.ellipse(x, y + 3, 9, 4, 0, 0, Math.PI * 2);
  ctx.stroke();
  if (enemy.guardianWindup !== undefined) {
    const windupProgress = Math.max(0, Math.min(1, 1 - enemy.guardianWindup / windupSeconds));
    const pulse = 0.5 + Math.sin(time * 22) * 0.5;
    ctx.globalAlpha = 0.2 + windupProgress * 0.22 + pulse * 0.12;
    ctx.fillStyle = "#ff512f";
    ctx.beginPath();
    ctx.arc(x, y + 2, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.65 + pulse * 0.25;
    ctx.strokeStyle = "#ffd06a";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y + 2, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 1;
  }
  ctx.restore();
}
