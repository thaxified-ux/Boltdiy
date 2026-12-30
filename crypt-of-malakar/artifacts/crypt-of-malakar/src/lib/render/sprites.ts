import { artKeyFor, drawItemArt, type IconItem } from "../../components/itemIcons";
import { PAL, snapToScenePixel } from "./constants";
import { enemyHitFlashFilter, isHeroHitFlashFrame } from "./effects";
import type {
  SpriteDirection,
  SpriteEnemy,
  SpriteItem,
  SpriteRarity,
  VillageNpcSpriteInput,
} from "./types";
import { drawMalakar, drawThornlord } from "./bosses";
import { getBossPose } from "./bossPose";
import { WARRIOR_SKILL_FRAMES } from "./warriorSkillData";
import { drawBossSprite, drawBossSpriteOrFallback } from "./bossSprites";
import type { PlayerClassId } from "../playerClasses";
import {
  drawCharacterCell,
  getCharacterSpriteSheet,
  getHeroWalkFrame,
  HERO_SHADOW_RADIUS_X,
  HERO_SHADOW_RADIUS_Y,
  HERO_SPRITE_HEIGHT,
  getVillagerSpriteCell,
  VILLAGER_SPRITE_HEIGHT,
} from "./characterSprites";
import { drawHeroPaperDoll, getHeroLayerSheet } from "./heroPaperDoll";
import { drawRangerHeroLayers, getRangerAnimationSelection, type RangerAction } from "./rangerSprites";
import {
  drawBaseHeroLayers,
  getBaseHeroHairSheet,
  isBaseHeroAnimation,
} from "./baseHeroSprites";
import { drawHeroWeapon } from "./heroWeapon";
import { drawWarriorHeroLayers } from "./warriorSprites";
import {
  drawArcanistHeroLayers,
  type ArcanistAnimation,
} from "./arcanistSprites";
import {
  getHeroAnimationSelection,
  getHeroAnimationSheet,
  HERO_ANIMATION_DURATIONS,
} from "./heroAnimations";
import { drawHeroAnimationShadow } from "./heroAnimationShadows";
import {
  drawEnemyAtlasAnimation,
  getEnemyAtlasAnimation,
} from "./enemyAtlases";

const ARMOR_LOOK: Record<string, [string, string, string]> = {
  rags: ["#4a3524", "#7a5a36", "#a07d4c"],
  leather: ["#3a2616", "#7a5230", "#a97a45"],
  chain: ["#3a3f47", "#7d8590", "#b8c0c9"],
  scale: ["#2c3f57", "#5b7fa8", "#9dc0e0"],
  plate: ["#4c5158", "#9aa2ab", "#dfe5ea"],
  cryptplate: ["#332043", "#6a4a8f", "#b48ce0"],
};

const HELM_LOOK: Record<string, [string, string, string]> = {
  hood: ["#3a2616", "#6b4a2a", "#96703f"],
  cap: ["#3a2616", "#7a5230", "#a97a45"],
  helm: ["#4c5158", "#9aa2ab", "#dfe5ea"],
  greathelm: ["#3f444b", "#8d959f", "#d3dae0"],
  horned: ["#4a3f52", "#8d7fa0", "#ded0ea"],
  crown: ["#8a6a12", "#e0b330", "#fff0a8"],
};

const WEAPON_LOOK: Record<string, { len: number; head: "none" | "axe" | "mace"; wide: boolean }> = {
  dagger: { len: 4, head: "none", wide: false },
  sword: { len: 6, head: "none", wide: false },
  falchion: { len: 6, head: "none", wide: true },
  greatsword: { len: 8, head: "none", wide: true },
  axe: { len: 6, head: "axe", wide: false },
  mace: { len: 5, head: "mace", wide: false },
};

const RARITY_GLOW: Record<SpriteRarity, string | null> = {
  common: null,
  magic: "90,139,214",
  rare: "224,179,48",
  epic: "157,92,255",
  legendary: "255,126,48",
};

function drawLegacyHero(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dir: SpriteDirection,
  step: number,
  attacking: boolean,
  hurtT: number,
  equip?: { weapon: SpriteItem | null; armor: SpriteItem | null; helmet?: SpriteItem | null },
  t = 0,
  opacity = 1,
) {
  ctx.save();
  ctx.globalAlpha *= opacity;
  const flash = isHeroHitFlashFrame(hurtT);
  const skin = flash ? "#fff" : PAL.heroSkin;

  const armor = equip?.armor ?? null;
  const weapon = equip?.weapon ?? null;
  const akey = armor ? artKeyFor(armor as IconItem) : "rags";
  const [ad, am, ahi] = ARMOR_LOOK[akey] ?? ARMOR_LOOK.rags;
  const cloakD = flash ? "#fff" : armor ? ad : PAL.heroDark;
  const cloak = flash ? "#fff" : armor ? am : PAL.hero;
  const steel = flash ? "#fff" : armor ? ahi : PAL.heroSteel;
  const steelD = flash ? "#fff" : armor ? am : PAL.heroSteelDark;

  const wkey = weapon ? artKeyFor(weapon as IconItem) : null;
  const wl = wkey ? WEAPON_LOOK[wkey] ?? WEAPON_LOOK.sword : null;
  const wRar: SpriteRarity = weapon?.rarity ?? "common";
  const wMetal = flash
    ? "#fff"
    : {
        common: "#c8ccd6",
        magic: "#8fb6ff",
        rare: "#f0cb54",
        epic: "#c79bff",
        legendary: "#ff8a42",
      }[wRar];

  const bob = Math.floor(step) % 2 === 0 ? 0 : -1;
  const bx = x - 6;
  const by = y - 10 + bob;

  const helmItem = equip?.helmet ?? null;
  const auras = [
    RARITY_GLOW[wRar],
    armor ? RARITY_GLOW[armor.rarity] : null,
    helmItem ? RARITY_GLOW[helmItem.rarity] : null,
  ].filter(Boolean) as string[];
  if (auras.length) {
    const pulse = 0.3 + 0.18 * Math.sin(t * 5);
    const gx = bx + 6;
    const gy = by + 8;
    for (const aura of auras) {
      const r = 13 + Math.sin(t * 3) * 1.5;
      const gr = ctx.createRadialGradient(gx, gy, 1, gx, gy, r);
      gr.addColorStop(0, `rgba(${aura},${(pulse * 0.55).toFixed(3)})`);
      gr.addColorStop(1, `rgba(${aura},0)`);
      ctx.fillStyle = gr;
      ctx.fillRect(gx - r, gy - r, r * 2, r * 2);
    }
    for (let i = 0; i < 3; i++) {
      const angle = t * 2 + (i * Math.PI * 2) / 3;
      ctx.globalAlpha = opacity * (0.5 + 0.4 * Math.sin(t * 6 + i));
      ctx.fillStyle = `rgba(${auras[i % auras.length]},1)`;
      ctx.fillRect((gx + Math.cos(angle) * 10) | 0, (gy + Math.sin(angle) * 5) | 0, 1, 1);
    }
    ctx.globalAlpha = opacity;
  }

  ctx.fillStyle = "rgba(0,0,0,0.4)";
  ctx.fillRect(bx + 1, by + 13, 10, 2);

  ctx.fillStyle = cloakD;
  ctx.fillRect(bx + 2, by + 6, 8, 7);
  ctx.fillStyle = cloak;
  ctx.fillRect(bx + 3, by + 6, 6, 5);
  if (akey === "chain") {
    ctx.fillStyle = steel;
    for (let yy = 0; yy < 5; yy += 2)
      for (let xx = 0; xx < 6; xx += 2) ctx.fillRect(bx + 3 + xx, by + 6 + yy, 1, 1);
  } else if (akey === "scale") {
    ctx.fillStyle = steel;
    ctx.fillRect(bx + 3, by + 7, 6, 1);
    ctx.fillRect(bx + 3, by + 10, 6, 1);
  } else if (akey === "plate" || akey === "cryptplate") {
    ctx.fillStyle = steel;
    ctx.fillRect(bx + 3, by + 6, 6, 1);
    ctx.fillRect(bx + 5, by + 7, 2, 4);
  }

  ctx.fillStyle = skin;
  ctx.fillRect(bx + 4, by + 2, 4, 4);
  ctx.fillStyle = akey === "plate" || akey === "cryptplate" ? steel : "#2a1a10";
  ctx.fillRect(bx + 4, by + 1, 4, 2);
  const hkey = helmItem ? artKeyFor(helmItem as IconItem) : null;
  if (dir !== "up" && (!hkey || hkey === "cap" || hkey === "crown")) {
    ctx.fillStyle = "#1a0a05";
    ctx.fillRect(bx + 4, by + 4, 1, 1);
    ctx.fillRect(bx + 7, by + 4, 1, 1);
  }

  if (hkey) {
    const [hd, hm, hl] = (HELM_LOOK[hkey] ?? HELM_LOOK.cap).map((color) =>
      flash ? "#fff" : color,
    ) as [string, string, string];
    if (hkey === "hood") {
      ctx.fillStyle = hm;
      ctx.fillRect(bx + 3, by + 1, 6, 5);
      ctx.fillStyle = hl;
      ctx.fillRect(bx + 3, by + 1, 6, 1);
      ctx.fillStyle = hd;
      ctx.fillRect(bx + 3, by + 2, 1, 4);
      ctx.fillRect(bx + 8, by + 2, 1, 4);
      ctx.fillRect(bx + 2, by + 5, 8, 3);
      if (dir !== "up") {
        ctx.fillStyle = "#0e0a06";
        ctx.fillRect(bx + 4, by + 3, 4, 2);
        ctx.fillStyle = hl;
        ctx.fillRect(bx + 4, by + 4, 1, 1);
        ctx.fillRect(bx + 7, by + 4, 1, 1);
      }
    } else if (hkey === "cap") {
      ctx.fillStyle = hm;
      ctx.fillRect(bx + 3, by + 1, 6, 2);
      ctx.fillStyle = hl;
      ctx.fillRect(bx + 3, by + 1, 6, 1);
      ctx.fillStyle = hd;
      ctx.fillRect(bx + 2, by + 3, 8, 1);
    } else if (hkey === "crown") {
      ctx.fillStyle = hm;
      ctx.fillRect(bx + 3, by + 1, 6, 2);
      ctx.fillStyle = hl;
      ctx.fillRect(bx + 3, by, 1, 1);
      ctx.fillRect(bx + 5, by - 1, 1, 2);
      ctx.fillRect(bx + 8, by, 1, 1);
      ctx.fillStyle = "#e0405a";
      ctx.fillRect(bx + 6, by + 1, 1, 1);
    } else {
      ctx.fillStyle = hm;
      ctx.fillRect(bx + 3, by + 1, 6, hkey === "greathelm" ? 6 : 5);
      ctx.fillStyle = hl;
      ctx.fillRect(bx + 3, by + 1, 6, 1);
      ctx.fillRect(bx + 5, by + 2, 2, hkey === "greathelm" ? 4 : 3);
      ctx.fillStyle = hd;
      ctx.fillRect(bx + 3, by + 1, 1, 5);
      if (dir !== "up") {
        ctx.fillStyle = "#0e0a06";
        ctx.fillRect(bx + 3, by + 3, 2, 1);
        ctx.fillRect(bx + 7, by + 3, 2, 1);
      }
      if (hkey === "horned") {
        ctx.fillStyle = flash ? "#fff" : "#e8e0cc";
        ctx.fillRect(bx + 2, by, 1, 2);
        ctx.fillRect(bx + 1, by - 2, 1, 2);
        ctx.fillRect(bx + 9, by, 1, 2);
        ctx.fillRect(bx + 10, by - 2, 1, 2);
      }
    }
  }

  ctx.fillStyle = steel;
  ctx.fillRect(bx + 2, by + 6, 2, 2);
  ctx.fillRect(bx + 8, by + 6, 2, 2);
  ctx.fillStyle = steelD;
  ctx.fillRect(bx + 2, by + 7, 2, 1);
  ctx.fillRect(bx + 8, by + 7, 2, 1);

  ctx.fillStyle = steelD;
  ctx.fillRect(bx + 3, by + 12, 2, 2);
  ctx.fillRect(bx + 7, by + 12, 2, 2);

  if (weapon && wl) {
    const swing = attacking ? 1 : 0;
    const length = wl.len;
    const thick = wl.wide ? 2 : 1;
    const wGlow = RARITY_GLOW[wRar];
    const pulseW = 0.55 + 0.45 * Math.sin(t * 8);
    const drawHead = (hx: number, hy: number) => {
      if (wl.head === "axe") {
        ctx.fillStyle = wMetal;
        ctx.fillRect(hx - 1, hy, 3, 3);
      } else if (wl.head === "mace") {
        ctx.fillStyle = wMetal;
        ctx.fillRect(hx - 1, hy, 3, 3);
        ctx.fillRect(hx, hy - 1, 1, 5);
      }
    };

    let blade: [number, number, number, number];
    let headAt: [number, number];
    let arc: [number, number, number, number];
    if (dir === "right") {
      blade = [bx + 10, by + 10 - length - swing, thick, length];
      headAt = [bx + 10, by + 9 - length - swing];
      arc = [bx + 11 + thick, by + 4, 2, 8];
    } else if (dir === "left") {
      blade = [bx + 2 - thick, by + 10 - length - swing, thick, length];
      headAt = [bx + 2 - thick, by + 9 - length - swing];
      arc = [bx - 3, by + 4, 2, 8];
    } else if (dir === "down") {
      blade = [bx + 10 + swing, by + 13 - length, thick, length];
      headAt = [bx + 10 + swing, by + 13];
      arc = [bx + 3, by + 14, 8, 2];
    } else {
      blade = [bx + 1 - swing, by + 8 - length, thick, length];
      headAt = [bx + 1 - swing, by + 6 - length];
      arc = [bx + 3, by - 1, 8, 2];
    }

    if (wGlow) {
      const cx = blade[0] + blade[2] / 2;
      const cy = blade[1] + blade[3] / 2;
      const rad = (Math.max(blade[2], blade[3]) / 2 + 5) * (0.9 + 0.15 * pulseW);
      const g = ctx.createRadialGradient(cx, cy, 0.5, cx, cy, rad);
      g.addColorStop(0, `rgba(${wGlow},${(0.5 * pulseW + 0.25).toFixed(3)})`);
      g.addColorStop(0.5, `rgba(${wGlow},${(0.22 * pulseW).toFixed(3)})`);
      g.addColorStop(1, `rgba(${wGlow},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
      ctx.globalAlpha = opacity * (0.28 + 0.22 * pulseW);
      ctx.fillStyle = `rgba(${wGlow},1)`;
      ctx.fillRect(blade[0] - 1, blade[1] - 1, blade[2] + 2, blade[3] + 2);
      ctx.globalAlpha = opacity;
    }

    ctx.fillStyle = wMetal;
    ctx.fillRect(blade[0], blade[1], blade[2], blade[3]);
    drawHead(headAt[0], headAt[1]);
    if (wGlow) {
      ctx.globalAlpha = opacity * (0.75 + 0.25 * pulseW);
      ctx.fillStyle = "#fff";
      ctx.fillRect(blade[0], blade[1], 1, blade[3]);
      ctx.globalAlpha = opacity;
    }
    if (swing) {
      ctx.fillStyle = wGlow ? `rgba(${wGlow},0.75)` : "rgba(255,255,255,0.6)";
      ctx.fillRect(arc[0], arc[1], arc[2], arc[3]);
      if (wGlow) {
        ctx.globalAlpha = opacity * 0.45;
        ctx.fillStyle = "#fff";
        ctx.fillRect(arc[0], arc[1], arc[2], arc[3]);
        ctx.globalAlpha = opacity;
      }
    }
    if (wGlow) {
      for (let i = 0; i < 2; i++) {
        const ph = (t * 1.6 + i * 0.5) % 1;
        const ex = blade[0] + (i === 0 ? 0 : blade[2] - 1);
        const ey = blade[1] + blade[3] * (1 - ph);
        ctx.globalAlpha = opacity * (1 - ph) * (0.7 + 0.3 * Math.sin(t * 9 + i));
        ctx.fillStyle = `rgba(${wGlow},1)`;
        ctx.fillRect(ex | 0, (ey - ph * 3) | 0, 1, 1);
      }
      ctx.globalAlpha = opacity;
    }
    if (wGlow && Math.floor(t * 6) % 4 === 0) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(blade[0], blade[1], 1, 1);
    }
  }
  ctx.restore();
}

function drawHeroRarityEffects(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dir: SpriteDirection,
  equip: { weapon: SpriteItem | null; armor: SpriteItem | null; helmet?: SpriteItem | null } | undefined,
  time: number,
  opacity: number,
): void {
  ctx.save();
  ctx.globalAlpha *= opacity;
  const weapon = equip?.weapon ?? null;
  const colors = [
    weapon ? RARITY_GLOW[weapon.rarity] : null,
    equip?.armor ? RARITY_GLOW[equip.armor.rarity] : null,
    equip?.helmet ? RARITY_GLOW[equip.helmet.rarity] : null,
  ].filter(Boolean) as string[];
  const centerX = x;
  const centerY = y - 11;
  for (const color of colors) {
    const radius = 15 + Math.sin(time * 3) * 1.5;
    const pulse = 0.3 + 0.18 * Math.sin(time * 5);
    const gradient = ctx.createRadialGradient(centerX, centerY, 1, centerX, centerY, radius);
    gradient.addColorStop(0, `rgba(${color},${(pulse * 0.55).toFixed(3)})`);
    gradient.addColorStop(1, `rgba(${color},0)`);
    ctx.fillStyle = gradient;
    ctx.fillRect(centerX - radius, centerY - radius, radius * 2, radius * 2);
  }

  if (colors.length) {
    for (let index = 0; index < 3; index++) {
      const angle = time * 2 + index * Math.PI * 2 / 3;
      ctx.globalAlpha = opacity * Math.max(0, 0.5 + 0.4 * Math.sin(time * 6 + index));
      ctx.fillStyle = `rgba(${colors[index % colors.length]},1)`;
      ctx.fillRect(
        snapToScenePixel(centerX + Math.cos(angle) * 10),
        snapToScenePixel(centerY + Math.sin(angle) * 5),
        1,
        1,
      );
    }
    ctx.globalAlpha = opacity;
  }

  if (weapon && RARITY_GLOW[weapon.rarity]) {
    const glow = RARITY_GLOW[weapon.rarity]!;
    const offsets: Record<SpriteDirection, [number, number]> = {
      down: [6, 1],
      left: [-9, -10],
      right: [9, -10],
      up: [-5, -16],
    };
    const [offsetX, offsetY] = offsets[dir];
    const glowX = x + offsetX;
    const glowY = y + offsetY;
    const pulse = 0.55 + 0.45 * Math.sin(time * 8);
    const radius = 5.2 + pulse * 1.4;
    const gradient = ctx.createRadialGradient(glowX, glowY, 0.5, glowX, glowY, radius);
    gradient.addColorStop(0, `rgba(${glow},${(0.65 * pulse).toFixed(3)})`);
    gradient.addColorStop(0.5, `rgba(${glow},${(0.25 * pulse).toFixed(3)})`);
    gradient.addColorStop(1, `rgba(${glow},0)`);
    ctx.fillStyle = gradient;
    ctx.fillRect(glowX - radius, glowY - radius, radius * 2, radius * 2);
    ctx.globalAlpha *= 0.5 + 0.25 * pulse;
    ctx.fillStyle = "#fff";
    ctx.fillRect(snapToScenePixel(glowX), snapToScenePixel(glowY), 1, 1);
    ctx.globalAlpha = opacity;
  }

  ctx.restore();
}

/** The cast or skill the hero is in the middle of, wherever they are drawn. */
export function getHeroSkillPose(hero: any) {
  const skill = hero.classId !== "warrior"
    ? undefined
    : hero.spinT > 0
      ? { animation: "whirlwind" as const, remaining: hero.spinT }
      : hero.warriorChargeT > 0
        ? { animation: "charge" as const, remaining: hero.warriorChargeT }
        : hero.novaT > 0
          ? { animation: "soul-nova" as const, remaining: hero.novaT }
          : undefined;
  return {
    rangerCast: hero.classId === "ranger" ? hero.rangerCast : undefined,
    arcanistCast: hero.classId === "arcanist" ? hero.arcanistCast : undefined,
    skillAnimation: skill?.animation,
    skillElapsed: skill ? WARRIOR_SKILL_FRAMES[skill.animation].seconds - skill.remaining : 0,
  };
}

export function drawHero(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dir: SpriteDirection,
  step: number,
  attacking: boolean,
  hurtT: number,
  equip?: { weapon: SpriteItem | null; armor: SpriteItem | null; helmet?: SpriteItem | null },
  t = 0,
  opacity = 1,
  classId: PlayerClassId = "warrior",
  walkedDistance = 0,
  moving = false,
  drawBody = true,
  nightTint = false,
  animationState: {
    classChosen?: boolean;
    running?: boolean;
    dead?: boolean;
    deathT?: number;
    attackRemaining?: number;
    skillAnimation?: "whirlwind" | "charge" | "soul-nova";
    skillElapsed?: number;
    rangerCast?: { animation: RangerAction; elapsed: number } | null;
    arcanistCast?: { animation: "attack" | "walk-attack" | "fireball" | "blink" | "grave-wave"; elapsed: number } | null;
  } = {},
) {
  if (classId === "ranger" && (animationState.classChosen ?? true)) {
    const selection = getRangerAnimationSelection({
      direction: dir, weapon: equip?.weapon, moving, walkedDistance, animationTime: t,
      hurtT, dead: animationState.dead, deathT: animationState.deathT,
      cast: animationState.rangerCast,
    });
    if (drawBody) drawRangerHeroLayers(ctx, {
      classId, classChosen: true, direction: dir, animation: selection.animation, frame: selection.frame,
      feetX: x, feetY: y, height: HERO_SPRITE_HEIGHT,
      weapon: equip?.weapon, armor: equip?.armor, helmet: equip?.helmet,
      alpha: opacity, nightTint, whiteFlash: isHeroHitFlashFrame(hurtT),
    });
    drawHeroRarityEffects(ctx, x, y, dir, equip, t, opacity);
    return;
  }
  if (classId === "arcanist" && (animationState.classChosen ?? true)) {
    const cast = animationState.arcanistCast;
    const selection = getHeroAnimationSelection({
      classId,
      direction: dir,
      classChosen: true,
      weapon: equip?.weapon ?? null,
      moving,
      running: false,
      attacking,
      attackRemaining: animationState.attackRemaining ?? HERO_ANIMATION_DURATIONS.attack,
      skillAnimation:
        cast && cast.animation !== "attack"
          && cast.animation !== "walk-attack"
          ? cast.animation
          : undefined,
      skillElapsed: cast?.elapsed,
      hurtT,
      dead: animationState.dead ?? false,
      deathT: animationState.deathT ?? 0,
      walkedDistance,
      animationTime: t,
    });
    if (drawBody) {
      drawArcanistHeroLayers(ctx, {
        classId,
        direction: dir,
        animation: selection.animation as ArcanistAnimation,
        frame: selection.frame,
        feetX: x,
        feetY: y,
        height: HERO_SPRITE_HEIGHT,
        weapon: equip?.weapon ?? null,
        armor: equip?.armor ?? null,
        helmet: equip?.helmet ?? null,
        alpha: opacity,
        nightTint,
        whiteFlash: isHeroHitFlashFrame(hurtT),
      });
    }
    drawHeroRarityEffects(ctx, x, y, dir, equip, t, opacity);
    return;
  }
  const image = getCharacterSpriteSheet();
  const layeredBody = getHeroLayerSheet("body");
  const selection = getHeroAnimationSelection({
    classId,
    direction: dir,
    classChosen: animationState.classChosen ?? true,
    weapon: equip?.weapon ?? null,
    moving,
    running: animationState.running ?? false,
    attacking,
    attackRemaining:
      animationState.attackRemaining ?? HERO_ANIMATION_DURATIONS.attack,
    skillAnimation: animationState.skillAnimation,
    skillElapsed: animationState.skillElapsed,
    hurtT,
    dead: animationState.dead ?? false,
    deathT: animationState.deathT ?? 0,
    walkedDistance,
    animationTime: t,
  });
  const animationSheet = getHeroAnimationSheet(
    selection.style,
    selection.animation,
  );
  const classless = selection.style === "base";
  const effectiveEquip = classless ? undefined : equip;
  if (!image && !layeredBody && !animationSheet) {
    if (drawBody) {
      drawLegacyHero(
        ctx,
        x,
        y,
        dir,
        step,
        attacking,
        hurtT,
        effectiveEquip,
        t,
        opacity,
      );
    }
    return;
  }

  ctx.save();
  if (drawBody) {
    const fallbackFrame = getHeroWalkFrame(classId, walkedDistance, moving);
    const customShadow =
      (selection.style === "unarmed" || classless) &&
      drawHeroAnimationShadow(
        ctx,
        x,
        y,
        selection.animation === "death" ? "death" : "single",
        selection.animation === "death" ? selection.frame : 0,
        HERO_SPRITE_HEIGHT,
        opacity,
      );
    const bodyOptions = {
      alpha: opacity,
      nightTint,
      whiteFlash: isHeroHitFlashFrame(hurtT),
      ...(customShadow ? {} : { shadowRadiusX: HERO_SHADOW_RADIUS_X, shadowRadiusY: HERO_SHADOW_RADIUS_Y }),
      imageSmoothing: false,
    };
    const baseDrawn =
      classless &&
      isBaseHeroAnimation(selection.animation) &&
      drawBaseHeroLayers(ctx, {
        bodySheet: animationSheet,
        fallbackSheet: image,
        hairSheet: getBaseHeroHairSheet(selection.animation),
        direction: dir,
        frame: selection.frame,
        fallbackFrame,
        feetX: x,
        feetY: y,
        height: HERO_SPRITE_HEIGHT,
        options: bodyOptions,
      });
    const warriorDrawn = selection.style === "warrior" && animationSheet
      ? drawWarriorHeroLayers(ctx, {
          classId,
          direction: dir,
          frame: selection.frame,
          frameCount: selection.frameCount,
          animation: selection.animation,
          skillElapsed: animationState.skillElapsed ?? 0,
          feetX: x,
          feetY: y,
          height: HERO_SPRITE_HEIGHT,
          bodySheet: animationSheet,
          weapon: effectiveEquip?.weapon ?? null,
          armor: effectiveEquip?.armor ?? null,
          helmet: effectiveEquip?.helmet ?? null,
          alpha: opacity,
          nightTint,
          whiteFlash: isHeroHitFlashFrame(hurtT),
        })
      : false;
    if (!baseDrawn && !warriorDrawn) drawHeroPaperDoll(ctx, image, {
      classId,
      direction: dir,
      frame: animationSheet ? selection.frame : fallbackFrame,
      fallbackFrame,
      equipmentFrame: selection.equipmentFrame,
      animation: animationSheet ? selection.animation : undefined,
      animationStyle: selection.style,
      bodySheet: animationSheet,
      feetX: x,
      feetY: y,
      height: HERO_SPRITE_HEIGHT,
      armor: effectiveEquip?.armor ?? null,
      helmet: effectiveEquip?.helmet ?? null,
      options: bodyOptions,
    });
    if (selection.style !== "warrior" && !(selection.style === "sword" && animationSheet)) {
      drawHeroWeapon(ctx, x, y, dir, effectiveEquip?.weapon, classId, {
        alpha: opacity,
        whiteFlash: isHeroHitFlashFrame(hurtT),
        nightTint,
      });
    }
  }
  drawHeroRarityEffects(ctx, x, y, dir, effectiveEquip, t, opacity);
  ctx.restore();
}

function drawBoar(ctx: CanvasRenderingContext2D, e: SpriteEnemy, t: number) {
  const flash = e.hurtT > 0 && Math.floor(e.hurtT * 30) % 2 === 0;
  const hide = flash ? "#fff" : "#87532f";
  const dark = flash ? "#fff" : "#4b2d1e";
  const x = Math.round(e.x - 8);
  const y = Math.round(e.y - 8 + Math.sin(t * 5 + e.id) * 0.5);
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.fillRect(x + 1, y + 13, 15, 2);
  ctx.fillStyle = dark;
  ctx.fillRect(x + 3, y + 4, 11, 9);
  ctx.fillStyle = hide;
  ctx.fillRect(x + 1, y + 5, 14, 7);
  ctx.fillRect(x + 10, y + 2, 6, 7);
  ctx.fillRect(x + 12, y + 1, 3, 2);
  ctx.fillStyle = "#24150f";
  ctx.fillRect(x + 13, y + 4, 1, 1);
  ctx.fillStyle = "#f0dfb3";
  ctx.fillRect(x + 9, y + 8, 2, 3);
  ctx.fillRect(x + 15, y + 8, 2, 3);
  ctx.fillStyle = dark;
  ctx.fillRect(x + 3, y + 11, 3, 4);
  ctx.fillRect(x + 10, y + 11, 3, 4);
}

function drawWolf(ctx: CanvasRenderingContext2D, e: SpriteEnemy, t: number) {
  const flash = e.hurtT > 0 && Math.floor(e.hurtT * 30) % 2 === 0;
  const fur = flash ? "#fff" : "#6b6f78";
  const furD = flash ? "#fff" : "#3c4048";
  const bx = e.x - 9;
  const by = e.y - 10;
  const step = Math.sin(t * 10) * 1;
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.fillRect(bx + 2, e.y + 5, 14, 2);
  ctx.fillStyle = fur;
  ctx.fillRect(bx + 3, by + 6, 12, 6);
  ctx.fillStyle = furD;
  ctx.fillRect(bx + 3, by + 10, 12, 2);
  ctx.fillRect(bx + 4, by + 12, 2, 3 + step);
  ctx.fillRect(bx + 12, by + 12, 2, 3 - step);
  ctx.fillRect(bx, by + 5, 4, 2);
  ctx.fillStyle = fur;
  ctx.fillRect(bx + 12, by + 2, 6, 5);
  ctx.fillStyle = furD;
  ctx.fillRect(bx + 12, by, 2, 2);
  ctx.fillRect(bx + 16, by, 2, 2);
  ctx.fillStyle = "#ffd24a";
  ctx.fillRect(bx + 14, by + 3, 1, 1);
  ctx.fillRect(bx + 16, by + 3, 1, 1);
  ctx.fillStyle = "#e8e8e8";
  ctx.fillRect(bx + 17, by + 6, 1, 1);
}

function drawWisp(ctx: CanvasRenderingContext2D, e: SpriteEnemy, t: number) {
  const flash = e.hurtT > 0 && Math.floor(e.hurtT * 30) % 2 === 0;
  const color = flash ? "#ffffff" : "#7ef0c0";
  const float = Math.sin(t * 3 + e.id) * 2;
  const cy = e.y - 6 + float;
  const gradient = ctx.createRadialGradient(e.x, cy, 0, e.x, cy, 12);
  gradient.addColorStop(0, "rgba(126,240,192,0.7)");
  gradient.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(e.x - 14, cy - 14, 28, 28);
  ctx.fillStyle = color;
  ctx.fillRect(e.x - 3, cy - 3, 6, 6);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(e.x - 1, cy - 1, 2, 2);
  ctx.fillStyle = "rgba(126,240,192,0.6)";
  ctx.fillRect(e.x - 5 + Math.sin(t * 6) * 4, cy + 4, 1, 1);
  ctx.fillRect(e.x + 4 - Math.sin(t * 5) * 4, cy - 6, 1, 1);
}

function drawOgre(ctx: CanvasRenderingContext2D, e: SpriteEnemy, t: number) {
  const flash = e.hurtT > 0 && Math.floor(e.hurtT * 30) % 2 === 0;
  const skin = flash ? "#fff" : "#6f8a45";
  const skinD = flash ? "#fff" : "#40542a";
  const bx = e.x - 9;
  const by = e.y - 20;
  const sway = Math.sin(t * 4) * 1;
  ctx.fillStyle = "rgba(0,0,0,0.4)";
  ctx.fillRect(bx + 2, e.y + 5, 15, 3);
  ctx.fillStyle = skinD;
  ctx.fillRect(bx + 4, by + 15, 4, 6);
  ctx.fillRect(bx + 11, by + 15, 4, 6);
  ctx.fillStyle = skin;
  ctx.fillRect(bx + 2, by + 6, 15, 10);
  ctx.fillStyle = skinD;
  ctx.fillRect(bx + 2, by + 13, 15, 3);
  ctx.fillStyle = "#5a3d22";
  ctx.fillRect(bx + 2, by + 12, 15, 2);
  ctx.fillStyle = skin;
  ctx.fillRect(bx + 5, by, 9, 7);
  ctx.fillStyle = "#e8e8e8";
  ctx.fillRect(bx + 6, by + 5, 2, 1);
  ctx.fillRect(bx + 11, by + 5, 2, 1);
  ctx.fillStyle = "#241a10";
  ctx.fillRect(bx + 6, by + 2, 2, 2);
  ctx.fillRect(bx + 11, by + 2, 2, 2);
  ctx.fillStyle = "#5a3d22";
  ctx.fillRect(bx + 17, by + 4 + sway, 3, 12);
  ctx.fillStyle = "#7d5730";
  ctx.fillRect(bx + 16, by + 2 + sway, 5, 5);
}

export function drawEnemySprite(
  ctx: CanvasRenderingContext2D,
  enemy: SpriteEnemy,
  time: number,
  distanceToHero = Infinity,
  opacity = 1,
  animationSource: SpriteEnemy = enemy,
  heroOffsetX = 0,
) {
  // The shrine boss is drawn sharp on Bellwater's map layer, sorted with the hero.
  if (enemy.bellwaterShrineBoss) return;
  ctx.save();
  ctx.globalAlpha *= opacity;
  const hitFlashFilter = enemyHitFlashFilter(enemy);
  if (hitFlashFilter) ctx.filter = hitFlashFilter;
  const atlasAnimation = getEnemyAtlasAnimation(
    animationSource,
    time,
    animationSource.moving ?? false,
    distanceToHero,
    heroOffsetX,
  );
  if (atlasAnimation && enemy.hp > 0) ctx.globalAlpha *= atlasAnimation.opacity;
  const atlasDrawn = atlasAnimation
    ? drawEnemyAtlasAnimation(
        ctx,
        enemy,
        atlasAnimation.animation,
        atlasAnimation.elapsed,
        atlasAnimation.facing,
        atlasAnimation.lift,
        atlasAnimation.lunge,
      )
    : false;
  const bossPose = () => getBossPose(animationSource, time, heroOffsetX);
  if (atlasDrawn) {
    // Drawn from its animation sheet.
  } else if (enemy.kind === "malakar") drawMalakar(ctx, enemy, time, bossPose());
  else if (enemy.kind === "wolf") drawWolf(ctx, enemy, time);
  else if (enemy.kind === "wisp") drawWisp(ctx, enemy, time);
  else if (enemy.kind === "ogre") drawOgre(ctx, enemy, time);
  else if (enemy.kind === "boar") drawBoar(ctx, enemy, time);
  else if (enemy.kind === "thornlord") drawThornlord(ctx, enemy, time, bossPose());
  else if (enemy.kind === "reaper") {
    drawBossSpriteOrFallback(
      () => drawBossSprite(
        ctx,
        "reaper",
        enemy.hp,
        enemy.maxHp,
        time,
        enemy.x,
        enemy.y,
        Boolean(hitFlashFilter),
        bossPose(),
      ),
      () => drawMalakar(ctx, enemy, time),
    );
  }
  ctx.restore();
}

type NpcPalette = {
  coat: string;
  coatShade: string;
  skin: string;
  hair: string;
  trim: string;
};

const NPC_PALETTES: Record<VillageNpcSpriteInput["id"], NpcPalette> = {
  elder: { coat: "#b7a67b", coatShade: "#625942", skin: "#d2a478", hair: "#d5d0bb", trim: "#e2c66f" },
  sister: { coat: "#a9c4a0", coatShade: "#526c59", skin: "#dfb28d", hair: "#493b31", trim: "#e8d9aa" },
  smith: { coat: "#8e5140", coatShade: "#4b3028", skin: "#c58b63", hair: "#292522", trim: "#d1a24d" },
  merchant: { coat: "#c2934d", coatShade: "#62432e", skin: "#d4a078", hair: "#332b29", trim: "#e1c76f" },
  ghost: { coat: "#9ed8a9", coatShade: "#4e8b70", skin: "#d5f0bf", hair: "#c6edbc", trim: "#dffff0" },
  tomas: { coat: "#42694a", coatShade: "#283a32", skin: "#d6b889", hair: "#283a32", trim: "#90d59a" },
};

function rect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.floor(x), Math.floor(y), Math.ceil(w), Math.ceil(h));
}

function drawPerson(
  ctx: CanvasRenderingContext2D,
  input: VillageNpcSpriteInput,
  sx: number,
  sy: number,
  time: number,
) {
  const p = NPC_PALETTES[input.id];
  const bob = Math.floor(Math.sin(time * 5 + input.x * 0.03) * 0.7);
  const x = Math.floor(sx - 6);
  const y = Math.floor(sy - 15 + bob);
  rect(ctx, sx - 6, sy - 1, 12, 2, "#171810");
  rect(ctx, x + 2, y, 8, 4, p.hair);
  rect(ctx, x + 1, y + 3, 10, 5, p.skin);
  rect(ctx, x + 2, y + 4, 2, 2, "#342a22");
  rect(ctx, x + 7, y + 4, 2, 2, "#342a22");
  rect(ctx, x + 1, y + 8, 10, 5, p.coat);
  rect(ctx, x + 2, y + 8, 3, 5, p.coatShade);
  rect(ctx, x + 5, y + 9, 2, 4, p.trim);
  rect(ctx, x, y + 9, 2, 4, p.coatShade);
  rect(ctx, x + 10, y + 9, 2, 4, p.coatShade);
  rect(ctx, x + 2, y + 13, 3, 2, "#34271f");
  rect(ctx, x + 7, y + 13, 3, 2, "#34271f");

  if (input.id === "elder") {
    rect(ctx, x + 1, y + 1, 10, 2, "#e2decc");
    rect(ctx, x + 4, y + 6, 4, 2, "#d7d0bc");
  } else if (input.id === "sister") {
    rect(ctx, x, y + 7, 12, 2, "#d9dfbd");
    rect(ctx, x + 4, y + 1, 4, 2, "#6f5540");
  } else if (input.id === "smith") {
    rect(ctx, x, y + 2, 12, 2, "#292522");
    rect(ctx, x + 2, y + 10, 8, 2, "#b98446");
  } else if (input.id === "merchant") {
    rect(ctx, x, y + 1, 12, 3, "#bb7d3b");
    rect(ctx, x + 3, y + 1, 6, 2, "#e0bd68");
  } else {
    rect(ctx, x + 2, y + 2, 8, 1, "#e4ffe1");
    rect(ctx, x + 2, y + 8, 8, 4, "#b7edbd");
  }

  if (input.dir === "left") rect(ctx, x, y + 5, 2, 2, p.hair);
  if (input.dir === "right") rect(ctx, x + 10, y + 5, 2, 2, p.hair);
  if (input.dir === "up") rect(ctx, x + 3, y + 2, 6, 3, p.hair);
}

export function drawAshfenVillageNpc(
  ctx: CanvasRenderingContext2D,
  input: VillageNpcSpriteInput,
  cameraX: number,
  cameraY: number,
  time: number,
  alpha = 1,
) {
  const sheet = getCharacterSpriteSheet();
  if (sheet) {
    const cell = getVillagerSpriteCell(input.id);
    const spriteWidth = VILLAGER_SPRITE_HEIGHT * 104 / 100;
    drawCharacterCell(
      ctx,
      sheet,
      cell.row,
      cell.column,
      input.x - cameraX,
      input.y - cameraY,
      VILLAGER_SPRITE_HEIGHT,
      {
        alpha: input.id === "ghost" ? 0.62 + 0.15 * Math.sin(time * 2.5) : alpha,
        nightTint: true,
        shadowRadiusX: Math.max(5.5, spriteWidth * 0.42),
        shadowRadiusY: 2.2,
      },
    );
    return;
  }
  ctx.imageSmoothingEnabled = false;
  const previousAlpha = ctx.globalAlpha;
  ctx.globalAlpha = input.id === "ghost" ? Math.max(0, Math.min(1, alpha)) : alpha;
  drawPerson(ctx, input, input.x - cameraX, input.y - cameraY, time);
  ctx.globalAlpha = previousAlpha;
}

export function drawTomasCharacter(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
): boolean {
  const sheet = getCharacterSpriteSheet();
  if (!sheet) return false;
  const cell = getVillagerSpriteCell("tomas");
  const width = VILLAGER_SPRITE_HEIGHT * 104 / 100;
  drawCharacterCell(
    ctx,
    sheet,
    cell.row,
    cell.column,
    x,
    y,
    VILLAGER_SPRITE_HEIGHT,
    {
      shadowRadiusX: Math.max(5.5, width * 0.42),
      shadowRadiusY: 2.2,
    },
  );
  return true;
}
