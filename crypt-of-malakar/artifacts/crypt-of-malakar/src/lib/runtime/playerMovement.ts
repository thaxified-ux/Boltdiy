export type MovementPoint = { x: number; y: number };

export type MovementHero = MovementPoint & {
  step: number;
  dir: "up" | "down" | "left" | "right";
  walkedDistance?: number;
  moving?: boolean;
};

export type MovementState = {
  level: any;
  hero: MovementHero;
  villageOpen?: boolean;
  walkableVillage?: boolean;
  villageArrivalT?: number;
  villageConversationOpen?: boolean;
  villagePromptOpen?: boolean;
  ashfenQuests?: { malakarDefeated?: boolean };
};

export type PlayerMovementInput = { x: number; y: number };

export type PlayerMovementDependencies = {
  tileSize: number;
  hitStopped: boolean;
  speed: number;
  isSolid: (level: any, tileX: number, tileY: number) => boolean;
  isVillagePositionBlocked?: (x: number, y: number, malakarDefeated: boolean) => boolean;
};

/** Recover an overlapping saved/interacted position to the nearest open footprint. */
export function recoverBlockedHeroPosition(
  state: MovementState,
  dependencies: Pick<PlayerMovementDependencies, "tileSize" | "isSolid" | "isVillagePositionBlocked">,
): boolean {
  const { hero, level } = state;
  const { tileSize, isSolid, isVillagePositionBlocked } = dependencies;
  const blocked = (x: number, y: number) => {
    if (state.villageOpen && state.walkableVillage && isVillagePositionBlocked) {
      return isVillagePositionBlocked(x, y, Boolean(state.ashfenQuests?.malakarDefeated));
    }
    return [-4, 4].some((dx) => [-4, 4].some((dy) =>
      isSolid(level, Math.floor((x + dx) / tileSize), Math.floor((y + dy) / tileSize)),
    ));
  };
  if (!blocked(hero.x, hero.y)) return false;
  const originX = hero.x;
  const originY = hero.y;
  const limit = Math.max(level.w ?? 40, level.h ?? 30) * tileSize;
  // Search concentric rings, preserving the nearest safe location rather than
  // teleporting back to the village entrance or resetting progression.
  for (let radius = 1; radius <= limit; radius += 1) {
    const samples = Math.max(16, Math.ceil(2 * Math.PI * radius));
    for (let index = 0; index < samples; index += 1) {
      const angle = index * 2 * Math.PI / samples;
      const x = originX + Math.cos(angle) * radius;
      const y = originY + Math.sin(angle) * radius;
      if (!blocked(x, y)) {
        hero.x = x;
        hero.y = y;
        return true;
      }
    }
  }
  return false;
}

/** Move an entity along each axis separately, preserving wall sliding and village collision. */
export function moveEntityWithCollision(
  state: MovementState,
  entity: MovementPoint,
  nextX: number,
  nextY: number,
  radius: number,
  dependencies: Pick<PlayerMovementDependencies, "tileSize" | "isSolid" | "isVillagePositionBlocked">,
): void {
  const { tileSize, isSolid, isVillagePositionBlocked } = dependencies;
  const level = state.level;
  const currentX = entity.x;
  const currentY = entity.y;
  const villageBlocked = (x: number, y: number) =>
    Boolean(state.villageOpen && state.walkableVillage && isVillagePositionBlocked?.(
      x,
      y,
      Boolean(state.ashfenQuests?.malakarDefeated),
    ));

  const tileX = Math.floor((nextX + Math.sign(nextX - currentX) * radius) / tileSize);
  const tileYA = Math.floor((currentY - radius + 1) / tileSize);
  const tileYB = Math.floor((currentY + radius - 1) / tileSize);
  if (!isSolid(level, tileX, tileYA) && !isSolid(level, tileX, tileYB) && !villageBlocked(nextX, currentY)) {
    entity.x = nextX;
  }

  const tileY = Math.floor((nextY + Math.sign(nextY - currentY) * radius) / tileSize);
  const tileXA = Math.floor((entity.x - radius + 1) / tileSize);
  const tileXB = Math.floor((entity.x + radius - 1) / tileSize);
  if (!isSolid(level, tileXA, tileY) && !isSolid(level, tileXB, tileY) && !villageBlocked(entity.x, nextY)) {
    entity.y = nextY;
  }
}

/** Apply normalized directional input to the hero, including facing and walk animation. */
export function movePlayerForFrame(
  state: MovementState,
  input: PlayerMovementInput,
  dt: number,
  dependencies: PlayerMovementDependencies,
): boolean {
  const { hero } = state;
  recoverBlockedHeroPosition(state, dependencies);
  const magnitude = Math.hypot(input.x, input.y);
  const villageLocked = Boolean(
    state.villageOpen &&
    state.walkableVillage &&
    (state.villageArrivalT! > 0 || state.villageConversationOpen || state.villagePromptOpen),
  );
  if (magnitude <= 0.05 || dependencies.hitStopped || villageLocked) {
    hero.moving = false;
    return false;
  }

  const axisX = input.x / Math.max(1, magnitude);
  const axisY = input.y / Math.max(1, magnitude);
  const { tileSize, speed, isSolid, isVillagePositionBlocked } = dependencies;
  const previousX = hero.x;
  const previousY = hero.y;
  moveEntityWithCollision(
    state,
    hero,
    hero.x + axisX * speed * dt,
    hero.y + axisY * speed * dt,
    5,
    { tileSize, isSolid, isVillagePositionBlocked },
  );
  hero.step += dt * 8;
  const movedX = Math.abs(hero.x - previousX);
  const movedY = Math.abs(hero.y - previousY);
  const walked = Math.hypot(movedX, movedY);
  hero.moving = walked > 0.0001;
  if (walked > 0.0001) hero.walkedDistance = (hero.walkedDistance ?? 0) + walked;
  if (Math.abs(axisX) > 0.05 && Math.abs(axisY) > 0.05) {
    hero.dir = axisX > 0 ? "right" : "left";
  } else if (Math.abs(axisX) > Math.abs(axisY)) {
    hero.dir = axisX > 0 ? "right" : "left";
  } else {
    hero.dir = axisY > 0 ? "down" : "up";
  }
  return true;
}
