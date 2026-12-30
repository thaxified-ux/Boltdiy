import {
  BONE_ARCHER_AIM_SECONDS,
  BONE_ARCHER_RANGE,
  BOAR_CHARGE_RANGE,
  BOAR_CHARGE_WINDUP_SECONDS,
  GUARDIAN_SLAM,
  MAX_BONE_ARCHER_ARROWS,
  OGRE_SLAM,
  shouldStartBoarCharge,
  shouldStartOgreSlam,
  shouldStartWolfSpeedBurst,
  isInsideSlam,
  WOLF_SPEED_BURST,
  wolfSpeedBurstDistance,
  wolfSpeedBurstSpeed,
  getWolfBurstDirection,
} from "../enemyTelegraphs";
import { getRegularEnemyAttackCooldown } from "../combatBalance";
import { tickProtection } from "../hitProtection";
import {
  KNIGHT_GUARD_CYCLE_SECONDS,
  KNIGHT_GUARD_DURATION_SECONDS,
} from "./knightGuard";
import type { Enemy } from "./types";
import { updateBossBehavior } from "./bossAi";
import { updateDrownedBellwarden } from "./drownedBellwarden";

export function getEnemyFacingDirection(dx: number, dy: number): Enemy["dir"] {
  if (Math.abs(dx) > Math.abs(dy)) return dx < 0 ? "left" : "right";
  return dy < 0 ? "up" : "down";
}

export type EnemyAiContext = {
  tryMove: (state: any, entity: { x: number; y: number }, x: number, y: number, radius: number) => void;
  isInGuardianChamber: (
    level: any,
    tileIndices: number[] | undefined,
    x: number,
    y: number,
  ) => boolean;
  isBossRoomSealed: (state: any) => boolean;
  isSolid: (level: any, tileX: number, tileY: number) => boolean;
  hasClearArrowLine: (
    level: any,
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
  ) => boolean;
  hurtHero: (amount: number) => boolean;
  spawnParticles: (state: any, x: number, y: number, color: string, count?: number) => void;
  playSound: (name: "guardianSlam" | "guardianCharge" | "bossProjectile") => void;
};

/** Updates all existing enemy types in their original per-frame order. */
export function updateEnemyAi(state: any, dt: number, context: EnemyAiContext): void {
  const h = state.hero;
  const lv = state.level;
  for (const e of state.enemies as Enemy[]) {
    if ((e.kind === "skeleton" || e.kind === "goblin") && e.hp <= 0) {
      e.moving = false;
    }
    if (e.hp <= 0) continue;
    if (e.boss && context.isBossRoomSealed(state)) continue;
    if (e.kind === "skeleton" || e.kind === "goblin") e.moving = false;
    if ((e.hitStopT ?? 0) > 0) continue;
    e.hurtT = Math.max(0, e.hurtT - dt);
    e.atkCd = Math.max(0, e.atkCd - dt);

    const moveEnemy = (x: number, y: number, radius: number) => {
      const oldX = e.x;
      const oldY = e.y;
      context.tryMove(state, e, x, y, radius);
      const destinationGate = lv.gates.find(
        (gate: any) =>
          gate.guardianChamber &&
          context.isInGuardianChamber(lv, gate.guardianChamber.tileIndices, e.x, e.y),
      );
      const allowedTrapElite =
        destinationGate?.chestTrapStarted &&
        !destinationGate.chestTrapCleared &&
        e.puzzleElite &&
        e.puzzleGateIndex === destinationGate.gateIndex;
      if (destinationGate && !allowedTrapElite) {
        e.x = oldX;
        e.y = oldY;
        if (e.kind === "skeleton" || e.kind === "goblin") e.moving = false;
        return;
      }
      if (e.guardian && !context.isInGuardianChamber(lv, e.guardianChamber, e.x, e.y)) {
        e.x = oldX;
        e.y = oldY;
      }
      if (e.kind === "skeleton" || e.kind === "goblin") {
        e.moving = Math.hypot(e.x - oldX, e.y - oldY) > 0.01;
      }
    };

    const heroInChamber = context.isInGuardianChamber(lv, e.guardianChamber, h.x, h.y);
    if (e.guardian && !heroInChamber) {
      e.guardianWindup = undefined;
      const home = e.guardianHome ?? { x: e.x, y: e.y };
      const homeDx = home.x - e.x;
      const homeDy = home.y - e.y;
      const homeDistance = Math.hypot(homeDx, homeDy);
      if (homeDistance > 2) {
        moveEnemy(
          e.x + (homeDx / homeDistance) * e.spd * dt,
          e.y + (homeDy / homeDistance) * e.spd * dt,
          5,
        );
      }
      continue;
    }
    const dx = h.x - e.x;
    const dy = h.y - e.y;
    const d = Math.hypot(dx, dy);
    e.dir = getEnemyFacingDirection(dx, dy);

    if (e.bellwaterShrineBoss) {
      updateDrownedBellwarden(e, {
        state,
        hero: h,
        dt,
        moveEnemy,
        hurtHero: context.hurtHero,
        playSound: context.playSound,
        spawnParticles: context.spawnParticles,
      });
      continue;
    }

    if (
      e.kind === "malakar" ||
      e.kind === "thornlord" ||
      e.kind === "reaper" ||
      e.kind === "warlock"
    ) {
      updateBossBehavior(e, {
        state,
        hero: h,
        level: lv,
        dt,
        dx,
        dy,
        distance: d,
        moveEnemy,
        hurtHero: context.hurtHero,
        playSound: context.playSound,
        spawnParticles: context.spawnParticles,
        isSolid: context.isSolid,
        isInGuardianChamber: context.isInGuardianChamber,
      });
      continue;
    }

    if (e.guardian) {
      if (e.guardianWindup !== undefined) {
        e.guardianWindup -= dt;
        if (e.guardianWindup <= 0) {
          e.guardianWindup = undefined;
          context.playSound("guardianSlam");
          context.spawnParticles(state, e.x, e.y, "#ff9a50", 16);
          if (
            heroInChamber &&
            Math.hypot(h.x - e.x, h.y - e.y) <= GUARDIAN_SLAM.radius
          ) {
            context.hurtHero(e.dmg + 2);
          }
        }
        continue;
      }

      if (d < GUARDIAN_SLAM.triggerDistance && e.atkCd <= 0) {
        e.atkCd = GUARDIAN_SLAM.cooldownSeconds;
        e.guardianWindup = GUARDIAN_SLAM.windupSeconds;
        context.playSound("guardianCharge");
        context.spawnParticles(state, e.x, e.y, "#ff684d", 6);
      } else if (d > 26 && d < 100) {
        const nx = dx / (d || 1);
        const ny = dy / (d || 1);
        moveEnemy(e.x + nx * e.spd * dt, e.y + ny * e.spd * dt, 5);
      }
      continue;
    }

    if (e.kind === "knight") {
      e.knightDeflectT = Math.max(0, (e.knightDeflectT ?? 0) - dt);
      e.knightGuardT = Math.max(0, (e.knightGuardT ?? 0) - dt);
      e.knightGuardCooldown = Math.max(0, (e.knightGuardCooldown ?? 2.2) - dt);
      if ((e.knightGuardT ?? 0) > 0) {
        e.moving = false;
        continue;
      }
      if ((e.knightGuardCooldown ?? 0) <= 0) {
        e.knightGuardT = KNIGHT_GUARD_DURATION_SECONDS;
        e.knightGuardCooldown = KNIGHT_GUARD_CYCLE_SECONDS;
        e.moving = false;
        continue;
      }
      if (d > 12 && d < 100) {
        moveEnemy(
          e.x + (dx / (d || 1)) * e.spd * dt,
          e.y + (dy / (d || 1)) * e.spd * dt,
          6,
        );
      } else if (d <= 12 && e.atkCd <= 0) {
        e.atkCd = getRegularEnemyAttackCooldown(state.depth, 1.6);
        context.hurtHero(e.dmg);
      }
      continue;
    }

    if (e.kind === "ogre") {
      e.ogreSlamCooldown = tickProtection(e.ogreSlamCooldown ?? 0, dt);
      e.ogreRecoverT = tickProtection(e.ogreRecoverT ?? 0, dt);
      if (e.ogreSlamT !== undefined) {
        e.ogreSlamT = tickProtection(e.ogreSlamT, dt);
        if (e.ogreSlamT <= 0) {
          e.ogreSlamT = undefined;
          e.ogreRecoverT = OGRE_SLAM.recoverySeconds;
          e.ogreSlamFlashT = OGRE_SLAM.flashSeconds;
          context.playSound("guardianSlam");
          context.spawnParticles(state, e.x, e.y, "#fff", 12);
          if (isInsideSlam({ x: e.x, y: e.y }, h)) context.hurtHero(e.dmg);
        }
        continue;
      }
      if ((e.ogreRecoverT ?? 0) > 0) continue;
      if (
        shouldStartOgreSlam(
          d,
          e.ogreSlamCooldown ?? 0,
          e.ogreSlamT,
          e.ogreRecoverT ?? 0,
        )
      ) {
        e.ogreSlamT = OGRE_SLAM.windupSeconds;
        e.ogreSlamCooldown = OGRE_SLAM.cooldownSeconds;
        context.playSound("guardianCharge");
        continue;
      }
      if (d > OGRE_SLAM.triggerDistance && d < 100) {
        const nx = dx / (d || 1);
        const ny = dy / (d || 1);
        moveEnemy(e.x + nx * e.spd * dt, e.y + ny * e.spd * dt, 7);
      }
      continue;
    }

    if (e.kind === "wolf") {
      e.wolfCooldown = tickProtection(e.wolfCooldown ?? 0, dt);
      e.wolfRecoverT = tickProtection(e.wolfRecoverT ?? 0, dt);
      if (e.wolfLungeWindup !== undefined) {
        if (!Number.isFinite(e.wolfLungeX) || !Number.isFinite(e.wolfLungeY)) {
          const lockedDirection = getWolfBurstDirection(
            { x: e.x, y: e.y },
            { x: h.x, y: h.y },
          );
          e.wolfLungeX = lockedDirection.x;
          e.wolfLungeY = lockedDirection.y;
        }
        e.wolfLungeWindup = Math.min(
          e.wolfLungeWindup,
          WOLF_SPEED_BURST.windupSeconds,
        );
        e.wolfLungeWindup = tickProtection(e.wolfLungeWindup, dt);
        if (e.wolfLungeWindup <= 0) {
          e.wolfLungeWindup = undefined;
          e.wolfLungeT = WOLF_SPEED_BURST.durationSeconds;
          e.wolfLungeDistance = 0;
          e.wolfLungeHit = false;
        }
        continue;
      }
      if (e.wolfLungeT !== undefined) {
        e.wolfLungeT = Math.min(e.wolfLungeT, WOLF_SPEED_BURST.durationSeconds);
        if (!Number.isFinite(e.wolfLungeX) || !Number.isFinite(e.wolfLungeY)) {
          const lockedDirection = getWolfBurstDirection(
            { x: e.x, y: e.y },
            { x: h.x, y: h.y },
          );
          e.wolfLungeX = lockedDirection.x;
          e.wolfLungeY = lockedDirection.y;
        }
        const speed = wolfSpeedBurstSpeed(e.spd);
        const maxDistance = wolfSpeedBurstDistance(e.spd);
        const distanceTravelled = Math.max(0, e.wolfLungeDistance ?? 0);
        const movement = Math.min(
          speed * dt,
          Math.max(0, maxDistance - distanceTravelled),
        );
        if (movement > 0) {
          moveEnemy(
            e.x + (e.wolfLungeX ?? 1) * movement,
            e.y + (e.wolfLungeY ?? 0) * movement,
            5,
          );
          e.wolfLungeDistance = distanceTravelled + movement;
        }
        e.wolfLungeT = tickProtection(e.wolfLungeT, dt);
        if ((e.wolfLungeT ?? 0) <= 0) {
          e.wolfLungeT = undefined;
          e.wolfRecoverT = WOLF_SPEED_BURST.recoverySeconds;
        }
        continue;
      }
      if ((e.wolfRecoverT ?? 0) > 0) continue;
      if (shouldStartWolfSpeedBurst(d, e.wolfCooldown ?? 0, false)) {
        e.wolfLungeWindup = WOLF_SPEED_BURST.windupSeconds;
        e.wolfCooldown = WOLF_SPEED_BURST.cooldownSeconds;
        const lockedDirection = getWolfBurstDirection(
          { x: e.x, y: e.y },
          { x: h.x, y: h.y },
        );
        e.wolfLungeX = lockedDirection.x;
        e.wolfLungeY = lockedDirection.y;
        e.wolfLungeDistance = 0;
        e.wolfLungeHit = false;
        continue;
      }
      if (d > 12 && d < 100) {
        const nx = dx / (d || 1);
        const ny = dy / (d || 1);
        moveEnemy(e.x + nx * e.spd * dt, e.y + ny * e.spd * dt, 5);
      } else if (d <= 12 && e.atkCd <= 0) {
        e.atkCd = getRegularEnemyAttackCooldown(state.depth, 0.9);
        context.hurtHero(e.dmg);
      }
      continue;
    }

    if (e.kind === "bat" && e.cathedralEye) {
      if (e.aimT !== undefined) {
        e.aimT -= dt;
        if (e.aimT <= 0) {
          const aimX = e.aimX ?? h.x;
          const aimY = e.aimY ?? h.y;
          const aimDx = aimX - e.x;
          const aimDy = aimY - e.y;
          const aimDistance = Math.hypot(aimDx, aimDy) || 1;
          e.aimT = undefined;
          e.atkCd = getRegularEnemyAttackCooldown(state.depth, 2.8);
          const eyeShots = state.shots.filter((shot: any) => shot.kind === "eye");
          if (
            eyeShots.length < 5 &&
            context.hasClearArrowLine(lv, e.x, e.y, aimX, aimY)
          ) {
            state.shots.push({
              id: state.lastId++,
              x: e.x,
              y: e.y - 4,
              vx: (aimDx / aimDistance) * 68,
              vy: (aimDy / aimDistance) * 68,
              life: 2.8,
              dmg: e.dmg,
              color: "#80d9e8",
              kind: "eye",
            });
            context.playSound("bossProjectile");
          }
        }
        continue;
      }
      if (
        e.atkCd <= 0 &&
        d <= 128 &&
        context.hasClearArrowLine(lv, e.x, e.y, h.x, h.y)
      ) {
        e.aimX = h.x;
        e.aimY = h.y;
        e.aimT = 0.55;
        continue;
      }
      if (d < 34) {
        moveEnemy(
          e.x - (dx / (d || 1)) * e.spd * dt,
          e.y - (dy / (d || 1)) * e.spd * dt,
          5,
        );
      } else if (d > 82 && d < 128) {
        moveEnemy(
          e.x + (dx / (d || 1)) * e.spd * dt,
          e.y + (dy / (d || 1)) * e.spd * dt,
          5,
        );
      }
      continue;
    }

    if (e.kind === "boneArcher") {
      if (e.aimT !== undefined) {
        e.aimT -= dt;
        if (e.aimT <= 0) {
          const aimX = e.aimX ?? h.x;
          const aimY = e.aimY ?? h.y;
          const aimDx = aimX - e.x;
          const aimDy = aimY - e.y;
          const aimDistance = Math.hypot(aimDx, aimDy) || 1;
          e.aimT = undefined;
          e.atkCd = getRegularEnemyAttackCooldown(state.depth, 2.2);
          const arrowsInFlight = state.shots.filter((shot: any) => shot.kind === "arrow").length;
          if (
            arrowsInFlight < MAX_BONE_ARCHER_ARROWS &&
            context.hasClearArrowLine(lv, e.x, e.y, aimX, aimY)
          ) {
            state.shots.push({
              id: state.lastId++,
              x: e.x,
              y: e.y - 2,
              vx: (aimDx / aimDistance) * 108,
              vy: (aimDy / aimDistance) * 108,
              life: 1.8,
              dmg: e.dmg,
              color: "#f0d8a4",
              kind: "arrow",
            });
            context.playSound("bossProjectile");
          }
        }
        continue;
      }
      const aimDistance = Math.hypot(dx, dy) || 1;
      if (d < 42) {
        moveEnemy(
          e.x - (dx / aimDistance) * e.spd * dt,
          e.y - (dy / aimDistance) * e.spd * dt,
          5,
        );
      } else if (
        d <= BONE_ARCHER_RANGE &&
        e.atkCd <= 0 &&
        state.shots.filter((shot: any) => shot.kind === "arrow").length < MAX_BONE_ARCHER_ARROWS &&
        context.hasClearArrowLine(lv, e.x, e.y, h.x, h.y)
      ) {
        e.aimX = h.x;
        e.aimY = h.y;
        e.aimT = BONE_ARCHER_AIM_SECONDS;
      }
      continue;
    }

    if (e.kind === "boar") {
      if (e.chargeWindup !== undefined) {
        e.chargeWindup -= dt;
        if (e.chargeWindup <= 0) {
          e.chargeWindup = undefined;
          e.chargeT = 0.38;
          e.chargeDistance = 0;
          e.chargeHit = false;
        }
        continue;
      }
      if (e.chargeT !== undefined) {
        const step = Math.min(e.spd * 5.8 * dt, 54 - (e.chargeDistance ?? 0));
        const oldX = e.x;
        const oldY = e.y;
        moveEnemy(
          e.x + (e.chargeX ?? 0) * step,
          e.y + (e.chargeY ?? 0) * step,
          6,
        );
        const moved = Math.hypot(e.x - oldX, e.y - oldY);
        e.chargeDistance = (e.chargeDistance ?? 0) + moved;
        e.chargeT -= dt;
        if (!e.chargeHit && Math.hypot(h.x - e.x, h.y - e.y) < 15) {
          e.chargeHit = true;
          context.hurtHero(e.dmg + 1);
        }
        if (moved + 0.5 < step || e.chargeDistance >= 54 || e.chargeT <= 0) {
          e.chargeT = undefined;
        }
        continue;
      }
      const nx = dx / (d || 1);
      const ny = dy / (d || 1);
      if (shouldStartBoarCharge(e.kind, d, e.atkCd, e.chargeWindup !== undefined)) {
        e.atkCd = BOAR_CHARGE_RANGE.cooldownSeconds;
        e.chargeX = nx;
        e.chargeY = ny;
        e.chargeWindup = BOAR_CHARGE_WINDUP_SECONDS;
        context.playSound("guardianCharge");
      } else if (d > 92 && d < 150) {
        moveEnemy(e.x + nx * e.spd * 0.8 * dt, e.y + ny * e.spd * 0.8 * dt, 6);
      } else if (d > 22 && d < 92) {
        moveEnemy(e.x + nx * e.spd * 0.45 * dt, e.y + ny * e.spd * 0.45 * dt, 6);
      } else if (d <= 22 && e.atkCd <= 0) {
        e.atkCd = getRegularEnemyAttackCooldown(state.depth, 1.05);
        context.hurtHero(e.dmg);
      }
      continue;
    }

    if (d < 100) {
      const nx = dx / (d || 1);
      const ny = dy / (d || 1);
      if (d > 12) moveEnemy(e.x + nx * e.spd * dt, e.y + ny * e.spd * dt, 5);
      else if (e.atkCd <= 0) {
        e.atkCd = getRegularEnemyAttackCooldown(state.depth, 0.9);
        context.hurtHero(e.dmg);
      }
    }
  }
}
