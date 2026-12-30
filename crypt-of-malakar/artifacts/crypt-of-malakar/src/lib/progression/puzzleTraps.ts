export type PuzzleTrapDependencies = {
  tileSize: number;
  staticWorldSeed: number;
  gateClosed: number;
  gateOpen: number;
  randomSeed: (seed: number) => () => number;
  rollEnemyKind: (depth: number, random: () => number, mapCatalogVersion: number) => string;
  rollChampionAffix: (random: () => number) => any;
  getEnemyStats: (kind: string, combatDepth: number, affix: any) => { hp: number; dmg: number };
  getEnemyCombatDepth: (depth: number, mapCatalogVersion: number) => number;
  getEnemyMoveSpeed: (kind: string, affix: any) => number;
  isInGuardianChamber: (level: any, indices: number[], x: number, y: number) => boolean;
  isSolid: (level: any, tileX: number, tileY: number) => boolean;
  spawnParticles: (state: any, x: number, y: number, color: string, count: number) => void;
  writeSave: (state: any) => void;
  stairKillGoalForDepth: (depth: number) => number;
};

export function spawnPuzzleTrapElites(
  state: any,
  gate: any,
  count: number,
  dependencies: PuzzleTrapDependencies,
) {
  const level = state.level;
  const chamber = gate.guardianChamber;
  if (!chamber || count <= 0) return 0;

  const heroTile =
    Math.floor(state.hero.y / dependencies.tileSize) * level.w +
    Math.floor(state.hero.x / dependencies.tileSize);
  const occupied = new Set(
    state.enemies
      .filter((enemy: any) => enemy.hp > 0)
      .map((enemy: any) =>
        Math.floor(enemy.y / dependencies.tileSize) * level.w +
        Math.floor(enemy.x / dependencies.tileSize),
      ),
  );
  const candidates = chamber.tileIndices
    .filter((index: number) =>
      index !== gate.gateIndex &&
      index !== gate.rewardIndex &&
      index !== heroTile &&
      (level.tiles[index] === 0 || level.tiles[index] === 3) &&
      !occupied.has(index),
    )
    .map((index: number) => ({
      index,
      x: index % level.w,
      y: Math.floor(index / level.w),
    }));
  if (candidates.length < count) return 0;

  const heroX = Math.floor(state.hero.x / dependencies.tileSize);
  const heroY = Math.floor(state.hero.y / dependencies.tileSize);
  const positions: typeof candidates = [];
  while (positions.length < count) {
    let bestIndex = 0;
    let bestScore = -Infinity;
    for (let i = 0; i < candidates.length; i++) {
      const candidate = candidates[i];
      const fromHero = Math.abs(candidate.x - heroX) + Math.abs(candidate.y - heroY);
      const fromOthers = positions.length
          ? Math.min(...positions.map((other: { x: number; y: number }) =>
            Math.abs(candidate.x - other.x) + Math.abs(candidate.y - other.y),
          ))
        : 0;
      const score = fromHero * 2 + fromOthers * 3;
      if (score > bestScore) {
        bestScore = score;
        bestIndex = i;
      }
    }
    positions.push(candidates.splice(bestIndex, 1)[0]);
  }

  const random = dependencies.randomSeed(
    (state.seed ?? dependencies.staticWorldSeed) +
      state.depth * 1543 + gate.gateIndex * 17,
  );
  for (const position of positions) {
    const kind = dependencies.rollEnemyKind(
      state.depth,
      random,
      state.mapCatalogVersion,
    );
    const affix = dependencies.rollChampionAffix(random);
    const stats = dependencies.getEnemyStats(
      kind,
      dependencies.getEnemyCombatDepth(state.depth, state.mapCatalogVersion),
      affix,
    );
    const x = position.x * dependencies.tileSize + dependencies.tileSize / 2;
    const y = position.y * dependencies.tileSize + dependencies.tileSize / 2;
    state.enemies.push({
      id: state.lastId++,
      kind,
      x,
      y,
      hp: stats.hp,
      maxHp: stats.hp,
      dmg: stats.dmg,
      spd: dependencies.getEnemyMoveSpeed(kind, affix),
      atkCd: 0,
      hurtT: 0,
      dir: "down",
      xp: (6 + state.depth * 2) * 3,
      gold: (3 + Math.floor(random() * 6) + state.depth) * 3,
      elite: affix,
      guardian: true,
      puzzleElite: true,
      puzzleGateIndex: gate.gateIndex,
      guardianChamber: chamber.tileIndices,
      guardianHome: { x, y },
    });
  }
  return positions.length;
}

export function keepPuzzleChambersClear(
  state: any,
  dependencies: PuzzleTrapDependencies,
) {
  const level = state.level;
  for (const gate of level.gates) {
    if (
      gate.chestTrapStarted &&
      !gate.chestTrapCleared &&
      level.tiles[gate.rewardIndex] !== 9
    ) {
      gate.chestTrapStarted = false;
      gate.chestTrapElitesDefeated = 0;
      gate.open = true;
      if (level.tiles[gate.gateIndex] === dependencies.gateClosed) {
        level.tiles[gate.gateIndex] = dependencies.gateOpen;
      }
    }
  }
  const needsCleanup = state.enemies.some((enemy: any) => {
    const gate = level.gates.find(
      (candidate: any) =>
        candidate.guardianChamber &&
        dependencies.isInGuardianChamber(
          level,
          candidate.guardianChamber.tileIndices,
          enemy.x,
          enemy.y,
        ),
    );
    return Boolean(
      gate &&
      !(
        gate.chestTrapStarted &&
        !gate.chestTrapCleared &&
        enemy.puzzleElite &&
        enemy.puzzleGateIndex === gate.gateIndex
      ),
    );
  });
  if (!needsCleanup) return;

  const chamberTiles = new Set<number>(
    level.gates.flatMap((gate: any) => gate.guardianChamber?.tileIndices ?? []),
  );
  const occupied = new Set<number>(
    state.enemies
      .filter((enemy: any) => enemy.hp > 0)
      .map((enemy: any) =>
        Math.floor(enemy.y / dependencies.tileSize) * level.w +
        Math.floor(enemy.x / dependencies.tileSize),
      ),
  );

  let removedQuotaEnemies = 0;
  state.enemies = state.enemies.filter((enemy: any) => {
    const gate = level.gates.find(
      (candidate: any) =>
        candidate.guardianChamber &&
        dependencies.isInGuardianChamber(
          level,
          candidate.guardianChamber.tileIndices,
          enemy.x,
          enemy.y,
        ),
    );
    if (!gate) return true;
    if (
      gate.chestTrapStarted &&
      !gate.chestTrapCleared &&
      enemy.puzzleElite &&
      enemy.puzzleGateIndex === gate.gateIndex
    ) return true;

    if (enemy.boss) {
      const oldX = Math.floor(enemy.x / dependencies.tileSize);
      const oldY = Math.floor(enemy.y / dependencies.tileSize);
      occupied.delete(oldY * level.w + oldX);
      let bestIndex = -1;
      let bestDistance = Infinity;
      for (let index = 0; index < level.tiles.length; index += 1) {
        const x = index % level.w;
        const y = Math.floor(index / level.w);
        if (chamberTiles.has(index) || occupied.has(index) ||
          dependencies.isSolid(level, x, y)) continue;
        const distance = Math.abs(x - oldX) + Math.abs(y - oldY);
        if (distance < bestDistance) {
          bestDistance = distance;
          bestIndex = index;
        }
      }
      if (bestIndex >= 0) {
        enemy.x = (bestIndex % level.w) * dependencies.tileSize + dependencies.tileSize / 2;
        enemy.y = Math.floor(bestIndex / level.w) * dependencies.tileSize + dependencies.tileSize / 2;
        occupied.add(bestIndex);
      }
      return true;
    }
    if (!enemy.guardian && !enemy.puzzleElite) removedQuotaEnemies += 1;
    return false;
  });
  if (removedQuotaEnemies > 0) {
    level.stairsKillGoal = Math.max(
      level.stairsKillCount ?? 0,
      (level.stairsKillGoal ?? 0) - removedQuotaEnemies,
    );
    if (
      !level.stairsUnlocked &&
      (level.stairsKillCount ?? 0) >= level.stairsKillGoal &&
      level.stairsTargetKilled
    ) {
      level.stairsUnlocked = true;
      const stairsIndex = level.stairs.y * level.w + level.stairs.x;
      if (level.tiles[stairsIndex] !== dependencies.gateClosed &&
        level.tiles[stairsIndex] !== 4) level.tiles[stairsIndex] = 2;
    }
  }
}

export function ensurePuzzleTrapElites(
  state: any,
  dependencies: PuzzleTrapDependencies,
) {
  const level = state.level;
  for (const gate of level.gates) {
    if (!gate.chestTrapStarted || gate.chestTrapCleared) continue;
    gate.chestTrapElitesDefeated ??= 0;
    const alive = state.enemies.filter(
      (enemy: any) => enemy.hp > 0 && enemy.puzzleGateIndex === gate.gateIndex,
    ).length;
    const remaining = Math.max(0, 2 - gate.chestTrapElitesDefeated - alive);
    if (remaining > 0 &&
      spawnPuzzleTrapElites(state, gate, remaining, dependencies) !== remaining) {
      gate.chestTrapCleared = true;
      level.tiles[gate.gateIndex] = dependencies.gateOpen;
      state.msg = "CHEST TRAP RESET — GATE OPEN";
      state.msgT = 2;
    }
  }
}

export function startPuzzleChestTrap(
  state: any,
  gate: any,
  dependencies: PuzzleTrapDependencies,
) {
  const level = state.level;
  if (
    !gate.open ||
    gate.chestTrapStarted ||
    gate.chestTrapCleared ||
    !gate.guardianChamber ||
    level.tiles[gate.rewardIndex] !== 9
  ) return false;

  keepPuzzleChambersClear(state, dependencies);
  gate.chestTrapStarted = true;
  gate.chestTrapElitesDefeated = 0;
  gate.chestTrapCleared = false;
  if (spawnPuzzleTrapElites(state, gate, 2, dependencies) !== 2) {
    gate.chestTrapStarted = false;
    gate.chestTrapElitesDefeated = 0;
    gate.chestTrapCleared = false;
    return false;
  }

  level.tiles[gate.gateIndex] = dependencies.gateClosed;
  state.msg = "CHEST TRAP! DEFEAT 2 ELITES";
  state.msgT = 2.4;
  const x = (gate.rewardIndex % level.w) * dependencies.tileSize + dependencies.tileSize / 2;
  const y = Math.floor(gate.rewardIndex / level.w) * dependencies.tileSize + dependencies.tileSize / 2;
  dependencies.spawnParticles(state, x, y, "#ff684d", 18);
  dependencies.writeSave(state);
  return true;
}
