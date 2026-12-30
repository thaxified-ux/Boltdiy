export type ArcanistCastAnimation = "attack" | "walk-attack" | "fireball" | "blink" | "grave-wave";
export type ArcanistCombatEvent =
  | { type: "orb"; damage: number; direction: string }
  | { type: "fireball"; damage: number; direction: string }
  | { type: "blink"; direction: string }
  | { type: "grave-wave"; damage: number; direction: string }
  | { type: "refund-mp"; amount: number };

const CAST_SECONDS: Record<ArcanistCastAnimation, number> = {
  attack: 0.36,
  "walk-attack": 0.36,
  fireball: 0.6,
  blink: 0.5,
  "grave-wave": 0.85,
};
const RELEASE_FRACTION: Record<ArcanistCastAnimation, number> = {
  attack: 4 / 8,
  "walk-attack": 3 / 6,
  fireball: 4 / 10,
  blink: 4 / 8,
  "grave-wave": 8 / 14,
};

export type ArcanistBurnTimer = {
  remaining: number;
  untilTick: number;
  ticksLeft: number;
  damage: number;
  animationTime: number;
};

export function createArcanistBurnState(
  damage: number,
  previousAnimationTime = 0,
): ArcanistBurnTimer {
  return {
    remaining: 2.4,
    untilTick: 0.6,
    ticksLeft: 4,
    damage,
    animationTime: previousAnimationTime,
  };
}

export function advanceArcanistBurn(
  burn: ArcanistBurnTimer,
  dt: number,
  isAlive: () => boolean,
  applyTick: (damage: number) => void,
) {
  if (!isAlive()) return false;
  burn.remaining -= Math.max(0, dt);
  burn.untilTick -= Math.max(0, dt);
  while (burn.untilTick <= 0 && burn.ticksLeft > 0 && isAlive()) {
    applyTick(burn.damage);
    burn.ticksLeft -= 1;
    burn.untilTick += 0.6;
  }
  return burn.remaining > 0 && burn.ticksLeft > 0 && isAlive();
}
const DIRECTION_ANGLE: Record<string, number> = {
  right: 0,
  down: Math.PI / 2,
  left: Math.PI,
  up: -Math.PI / 2,
};

export function arcanistDirectionVector(direction: string) {
  return {
    x: direction === "left" ? -1 : direction === "right" ? 1 : 0,
    y: direction === "up" ? -1 : direction === "down" ? 1 : 0,
  };
}

export function selectArcanistAimTarget(
  x: number,
  y: number,
  direction: string,
  enemies: Array<{ id: number; x: number; y: number; hp: number }>,
  range: number,
  coneDegrees = 25,
) {
  const facing = DIRECTION_ANGLE[direction] ?? 0;
  const candidates = enemies.flatMap((enemy) => {
    if (enemy.hp <= 0) return [];
    const dx = enemy.x - x;
    const dy = enemy.y - y;
    const distance = Math.hypot(dx, dy);
    const delta = Math.atan2(Math.sin(Math.atan2(dy, dx) - facing), Math.cos(Math.atan2(dy, dx) - facing));
    const angle = Math.abs(delta);
    return distance <= range && angle <= coneDegrees * Math.PI / 180
      ? [{ id: enemy.id, angle, distance, targetAngle: Math.atan2(dy, dx) }]
      : [];
  });
  candidates.sort((a, b) => a.angle - b.angle || a.distance - b.distance);
  const target = candidates[0];
  return target ? { id: target.id, angle: target.targetAngle } : null;
}

export function createGraveWaveSpikes(
  x: number,
  y: number,
  direction: string,
  tileSize: number,
) {
  const forward = arcanistDirectionVector(direction);
  const side = { x: -forward.y, y: forward.x };
  const centerTileX = Math.floor(x / tileSize);
  const centerTileY = Math.floor(y / tileSize);
  const rows = [1, 3, 5, 5];
  return rows.flatMap((count, rowIndex) => {
    const distance = rowIndex + 1;
    return Array.from({ length: count }, (_, index) => {
      const lateral = index - (count - 1) / 2;
      const tileX = centerTileX + forward.x * distance + side.x * lateral;
      const tileY = centerTileY + forward.y * distance + side.y * lateral;
      return {
        x: tileX * tileSize + tileSize / 2,
        y: tileY * tileSize + tileSize / 2,
        tileX,
        tileY,
        delay: rowIndex * 0.07 + Math.abs(lateral) * 0.02,
      };
    });
  });
}

export function startArcanistCast(
  hero: any,
  animation: ArcanistCastAnimation,
  damage = 0,
  mpRefund = 0,
) {
  if (hero.classId !== "arcanist" || hero.hp <= 0 || hero.arcanistCast) return false;
  hero.arcanistCast = {
    animation,
    elapsed: 0,
    duration: CAST_SECONDS[animation],
    releaseAt: CAST_SECONDS[animation] * RELEASE_FRACTION[animation],
    damage,
    mpRefund,
    direction: hero.dir ?? "down",
    released: false,
  };
  hero.attackDir = hero.dir ?? "down";
  hero.attacking = animation === "attack" ? CAST_SECONDS.attack : Math.max(hero.attacking ?? 0, CAST_SECONDS[animation]);
  return true;
}

export function advanceArcanistCombat(hero: any, dt: number): ArcanistCombatEvent[] {
  const cast = hero.arcanistCast;
  if (!cast || hero.classId !== "arcanist") return [];
  const events: ArcanistCombatEvent[] = [];
  const interruptedFireball =
    cast.animation === "fireball" &&
    !cast.released &&
    (hero.hp <= 0 || (hero.hurtT ?? 0) > 0);
  if (interruptedFireball || hero.hp <= 0) {
    if (cast.animation === "fireball" && !cast.released && cast.mpRefund > 0) {
      hero.mp = Math.min(hero.maxMp ?? hero.mp, hero.mp + cast.mpRefund);
      events.push({ type: "refund-mp", amount: cast.mpRefund });
    }
    hero.arcanistCast = null;
    return events;
  }

  const previous = cast.elapsed;
  cast.elapsed = Math.min(cast.duration, cast.elapsed + Math.max(0, dt));
  if (!cast.released && previous < cast.releaseAt && cast.elapsed >= cast.releaseAt) {
    cast.released = true;
    if (cast.animation === "attack" || cast.animation === "walk-attack") {
      events.push({ type: "orb", damage: cast.damage, direction: cast.direction });
    } else if (cast.animation === "fireball") {
      events.push({ type: "fireball", damage: cast.damage, direction: cast.direction });
    } else if (cast.animation === "blink") {
      events.push({ type: "blink", direction: cast.direction });
    } else {
      events.push({ type: "grave-wave", damage: cast.damage, direction: cast.direction });
    }
  }
  if (cast.elapsed >= cast.duration) hero.arcanistCast = null;
  return events;
}

export function getArcanistCastAnimation(hero: any) {
  return hero?.classId === "arcanist" ? hero.arcanistCast ?? null : null;
}
