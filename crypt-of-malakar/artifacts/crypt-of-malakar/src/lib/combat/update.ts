import { updateEnemyAi, type EnemyAiContext } from "./enemyAi";
import { updateProjectiles, type ProjectileUpdateContext } from "./projectiles";

export type CombatFrameContext = EnemyAiContext & ProjectileUpdateContext;

/** Runs enemy AI and projectiles in the same order as the original game loop. */
export function updateEnemyAndBossCombat(
  state: any,
  dt: number,
  context: CombatFrameContext,
): void {
  updateEnemyAi(state, dt, context);
  updateProjectiles(state, dt, context);
}
