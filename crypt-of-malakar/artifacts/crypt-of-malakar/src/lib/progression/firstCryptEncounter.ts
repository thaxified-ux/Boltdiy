import {
  getRegularEnemyCombatStats,
  getRegularEnemyMoveSpeed,
  getRegularEnemyMoveSpeedScale,
  type RegularEnemyKind,
} from "../combatBalance";

/** Upgrade old first-floor snapshots without respawning anything or losing kills. */
export function normalizeFirstCryptEncounter(state: any): void {
  if (state.depth !== 1) return;
  for (const enemy of state.enemies as any[]) {
    if (enemy.boss || !["skeleton", "slime", "bat", "goblin", "boneArcher"].includes(enemy.kind)) continue;
    const kind = enemy.kind as RegularEnemyKind;
    const stats = getRegularEnemyCombatStats(kind, 1);
    const fraction = enemy.maxHp > 0 ? Math.max(0, enemy.hp / enemy.maxHp) : 1;
    enemy.elite = null;
    enemy.maxHp = stats.hp;
    enemy.hp = Math.ceil(stats.hp * Math.min(1, fraction));
    enemy.dmg = stats.dmg;
    enemy.spd = Math.round(getRegularEnemyMoveSpeed(kind) * getRegularEnemyMoveSpeedScale(1));
    enemy.atkCd = Math.max(enemy.atkCd ?? 0, 2.4);
  }
}
