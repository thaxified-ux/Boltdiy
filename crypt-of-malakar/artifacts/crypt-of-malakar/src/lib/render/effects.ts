import { ELITE_COLOR, GBA_H, getGameViewWidth, PAL } from "./constants";
import { formatVt323Text, setCanvasUiFont } from "./uiText";

function clampCenteredLabelX(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  padding = 1,
) {
  const halfWidth = ctx.measureText(text).width / 2;
  return Math.max(
    halfWidth + padding,
    Math.min(getGameViewWidth() - halfWidth - padding, x),
  );
}

type HitFlashState = {
  hurtT?: number;
  hitFlashT?: number;
};

type EffectEnemy = {
  bellwaterShrineBoss?: boolean;
  id: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  kind: string;
  elite?: string | null;
  boss?: boolean;
  guardian?: boolean;
  puzzleElite?: boolean;
  stairTarget?: boolean;
  stairsElite?: boolean;
  wolfLungeWindup?: number;
};

export function isHeroHitFlashFrame(hurtT: number) {
  return hurtT > 0 && Math.floor(hurtT * 30) % 2 === 0;
}

export function enemyHitFlashFilter(enemy: HitFlashState) {
  return (enemy.hitFlashT ?? 0) > 0 ? "brightness(0) invert(1)" : undefined;
}

export function drawEnemyAura(
  ctx: CanvasRenderingContext2D,
  enemy: EffectEnemy,
  screenX: number,
  screenY: number,
  time: number,
) {
  if (!enemy.elite && !enemy.stairsElite) return;
  const color = enemy.stairsElite
    ? "#d9a94b"
    : ELITE_COLOR[enemy.elite!] ?? "#ffffff";
  const pulse = 0.5 + 0.5 * Math.sin(time * 5 + enemy.id);
  ctx.save();
  ctx.globalAlpha = 0.25 + pulse * 0.35;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(screenX, screenY + 4, 8 + pulse * 2, 4 + pulse, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 0.5;
  ctx.shadowColor = color;
  ctx.shadowBlur = 6;
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.strokeRect(screenX - 6, screenY - 10, 12, 14);
  ctx.restore();
}

export function drawEnemyOverlays(
  ctx: CanvasRenderingContext2D,
  enemy: EffectEnemy,
  screenX: number,
  screenY: number,
  cameraX: number,
  cameraY: number,
  championLabelBaseline?: number,
) {
  if (enemy.hp < enemy.maxHp && !enemy.boss && !enemy.bellwaterShrineBoss) {
    const bx = enemy.x - cameraX - 5;
    const by = enemy.y - cameraY - 12;
    ctx.fillStyle = "#000";
    ctx.fillRect(bx - 1, by - 1, 12, 3);
    ctx.fillStyle = PAL.hpDark;
    ctx.fillRect(bx, by, 10, 1);
    ctx.fillStyle = PAL.hp;
    ctx.fillRect(bx, by, Math.max(0, Math.floor((enemy.hp / enemy.maxHp) * 10)), 1);
  }
  if (enemy.kind === "wolf" && enemy.wolfLungeWindup !== undefined) {
    ctx.save();
    setCanvasUiFont(ctx, 4);
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffd24a";
    ctx.fillText(
      "!",
      clampCenteredLabelX(ctx, "!", screenX + 8),
      screenY - 19,
    );
    ctx.restore();
  }
  if (enemy.guardian && !enemy.puzzleElite) {
    setCanvasUiFont(ctx, 4);
    ctx.textAlign = "center";
    ctx.fillStyle = "#ff684d";
    ctx.fillText(
      "GUARDIAN",
      clampCenteredLabelX(ctx, "GUARDIAN", screenX),
      screenY - 15,
    );
    ctx.textAlign = "left";
  }
  // champion name tag
  if (enemy.elite && !enemy.boss) {
    const color = ELITE_COLOR[enemy.elite] ?? "#ffffff";
    setCanvasUiFont(ctx, 4);
    ctx.textAlign = "center";
    const eliteLabel = formatVt323Text(enemy.elite);
    const labelX = clampCenteredLabelX(ctx, eliteLabel, screenX, 3);
    const labelY = championLabelBaseline ?? screenY - 16;
    const labelWidth = ctx.measureText(eliteLabel).width;
    ctx.fillStyle = "rgba(8, 5, 12, 0.92)";
    ctx.fillRect(labelX - labelWidth / 2 - 2, labelY - 7, labelWidth + 4, 9);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.strokeRect(labelX - labelWidth / 2 - 2, labelY - 7, labelWidth + 4, 9);
    ctx.fillStyle = color;
    ctx.fillText(eliteLabel, labelX, labelY);
    ctx.lineWidth = 1;
    ctx.textAlign = "left";
  }
}

export function drawSkillEffects(
  ctx: CanvasRenderingContext2D,
  hero: any,
  cameraX: number,
  cameraY: number,
  time: number,
) {
  if (hero.classId !== "warrior" && hero.spinT > 0) {
    ctx.strokeStyle = "#ffd24a";
    ctx.globalAlpha = Math.min(1, hero.spinT * 2);
    for (let i = 0; i < 2; i++) {
      ctx.beginPath();
      ctx.arc(hero.x - cameraX, hero.y - cameraY - 2, 14 + i * 8 + (0.5 - hero.spinT) * 18, time * 20, time * 20 + 4);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  if (hero.classId !== "warrior" && hero.novaT > 0) {
    const prog = 1 - hero.novaT / 0.45;
    ctx.strokeStyle = "#c46cff";
    ctx.lineWidth = 2;
    ctx.globalAlpha = 1 - prog;
    ctx.beginPath();
    ctx.arc(hero.x - cameraX, hero.y - cameraY - 2, 6 + prog * 44, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.globalAlpha = 1;
  }
}

export function drawParticlesMotesAndFloatingText(
  ctx: CanvasRenderingContext2D,
  state: any,
  cameraX: number,
  cameraY: number,
  time: number,
  moteColor: string,
  drawFloats = true,
) {
  const viewWidth = getGameViewWidth();
  // particles
  for (const particle of state.particles) {
    const screenX = particle.x - cameraX;
    const screenY = particle.y - cameraY;
    if (screenX < -2 || screenX > viewWidth || screenY < -2 || screenY > GBA_H) continue;
    ctx.fillStyle = particle.color;
    ctx.fillRect(screenX | 0, screenY | 0, 2, 2);
  }

  // ambient biome motes drifting through the air
  for (let i = 0; i < 14; i++) {
    const seed = i * 37.7;
    const mx = (((seed * 13) % viewWidth) + Math.sin(time * 0.5 + i) * 14 + viewWidth) % viewWidth;
    const my = (GBA_H - ((time * (8 + (i % 5) * 3) + seed * 11) % (GBA_H + 20))) | 0;
    ctx.globalAlpha = 0.18 + 0.22 * (0.5 + 0.5 * Math.sin(time * 3 + i));
    ctx.fillStyle = moteColor;
    ctx.fillRect(mx | 0, my, 1, 1);
  }
  ctx.globalAlpha = 1;

  if (drawFloats) drawFloatingCombatText(ctx, state, cameraX, cameraY);
}

/** Draw after biome darkness so damage feedback stays legible in the crypt. */
export function drawFloatingCombatText(
  ctx: CanvasRenderingContext2D,
  state: any,
  cameraX: number,
  cameraY: number,
) {
  const viewWidth = getGameViewWidth();
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  for (const floatingText of state.floats) {
    const screenX = floatingText.x - cameraX;
    const screenY = floatingText.y - cameraY;
    if (screenX < -64 || screenX > viewWidth + 64 || screenY < -12 || screenY > GBA_H + 12) continue;
    setCanvasUiFont(ctx, floatingText.critical ? 9 : 7);
    ctx.globalAlpha = Math.min(1, floatingText.life / 0.2);
    ctx.strokeStyle = "#100c12";
    ctx.lineWidth = 2.5;
    const text = formatVt323Text(floatingText.text);
    const labelX = clampCenteredLabelX(ctx, text, screenX, 2);
    ctx.strokeText(text, labelX, screenY);
    ctx.fillStyle = floatingText.color;
    ctx.fillText(text, labelX, screenY);
  }
  ctx.restore();
}
