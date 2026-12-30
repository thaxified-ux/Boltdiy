import type { AshfenQuestEvent } from "../ashfenVillage";

export type ShrineBlessing = {
  id: string;
  name: string;
  color: string;
  dur: number;
};

export const SHRINE_SAFE_RADIUS = 120;

export function hasNearbyShrineThreat(
  state: { hero?: { x: number; y: number }; enemies?: readonly { x: number; y: number; hp: number }[] },
  radius = SHRINE_SAFE_RADIUS,
): boolean {
  const hero = state.hero;
  if (!hero) return false;
  return (state.enemies ?? []).some((enemy) =>
    enemy.hp > 0 && Math.hypot(enemy.x - hero.x, enemy.y - hero.y) <= radius
  );
}

export function activateShrine(
  state: any,
  tileX: number,
  tileY: number,
  blessings: readonly ShrineBlessing[],
  dependencies: {
    tileSize: number;
    random: () => number;
    recordVillageQuestEvent: (state: any, event: AshfenQuestEvent) => void;
    spawnParticles: (state: any, x: number, y: number, color: string, count: number) => void;
    playLevelSound: () => void;
    writeSave: (state: any) => void;
  },
) {
  if (hasNearbyShrineThreat(state)) {
    return { pending: true as const, text: "" };
  }
  const level = state.level;
  const hero = state.hero;
  level.tiles[tileY * level.w + tileX] = 6;
  dependencies.recordVillageQuestEvent(state, "shrine");
  const availableBlessings = blessings.filter((blessing) => {
    if (blessing.id === "heal") return (hero.potHp ?? 0) < 5;
    if (blessing.id === "mana") return (hero.potMp ?? 0) < 5;
    return true;
  });
  const blessing = availableBlessings[
    Math.floor(dependencies.random() * availableBlessings.length)
  ];
  let blessingText = blessing.name;
  dependencies.playLevelSound();
  state.shake = Math.max(state.shake ?? 0, 0.2);
  const centerX = tileX * dependencies.tileSize + dependencies.tileSize / 2;
  const centerY = tileY * dependencies.tileSize + dependencies.tileSize / 2;
  for (let i = 0; i < 34; i++) {
    const angle = dependencies.random() * Math.PI * 2;
    const speed = 15 + dependencies.random() * 55;
    state.particles.push({
      x: centerX,
      y: centerY,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 25,
      life: 0.4 + dependencies.random() * 0.6,
      color: dependencies.random() < 0.5 ? "#9fe8ff" : blessing.color,
    });
  }
  if (blessing.id === "heal") {
    hero.potHp = (hero.potHp ?? 0) + 1;
    blessingText = "FLASK +1";
  } else if (blessing.id === "mana") {
    hero.potMp = (hero.potMp ?? 0) + 1;
    blessingText = "ETHER +1";
  } else {
    hero.bless = {
      id: blessing.id,
      t: blessing.dur,
      max: blessing.dur,
      name: blessing.name,
      color: blessing.color,
    };
  }
  state.floats.push({
    x: hero.x,
    y: hero.y - 14,
    life: 1.4,
    text: blessingText,
    color: blessing.color,
  });
  state.msg = blessingText;
  state.msgT = 1.4;
  state.shrinePrompt = true;
  dependencies.writeSave(state);
  return { blessing, text: blessingText };
}
