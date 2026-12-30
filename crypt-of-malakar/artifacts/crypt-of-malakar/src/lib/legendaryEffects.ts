export type EventideKillResult = {
  mp: number;
  cooldowns: number[];
};

export function resolveMalakarsEdgeHit(
  damage: number,
  hitCount: number,
  equipped: boolean,
): { damage: number; hitCount: number; triggered: boolean } {
  const nextHitCount = equipped ? Math.max(0, Math.floor(hitCount)) + 1 : hitCount;
  const triggered = equipped && nextHitCount > 0 && nextHitCount % 5 === 0;
  return {
    damage: triggered ? damage * 2 : damage,
    hitCount: nextHitCount,
    triggered,
  };
}

export function malakarsEdgeHeal(maxHp: number): number {
  return Math.max(1, Math.round(Math.max(0, maxHp) * 0.03));
}

export function bulwarkDamageReductionPercent(
  equipped: boolean,
  hp: number,
  maxHp: number,
): number {
  return equipped && maxHp > 0 && hp / maxHp < 0.3 ? 0.25 : 0;
}

export function shouldStaffSpellBeFree(equipped: boolean, random: () => number): boolean {
  return equipped && random() < 0.2;
}

export function windpiercerTargetCount(baseTargets: number, equipped: boolean): number {
  return Math.max(1, Math.floor(baseTargets)) + (equipped ? 1 : 0);
}

export function applyDuskwatcherBonus(damage: number, bonusIsReady: boolean): number {
  return bonusIsReady ? Math.round(damage * 1.4) : damage;
}

export function applyEventideKillRestore(
  mp: number,
  maxMp: number,
  cooldowns: readonly number[],
  equipped: boolean,
): EventideKillResult {
  if (!equipped) return { mp, cooldowns: [...cooldowns] };
  return {
    mp: Math.min(maxMp, mp + 5),
    cooldowns: cooldowns.map((seconds) => seconds * 0.9),
  };
}
