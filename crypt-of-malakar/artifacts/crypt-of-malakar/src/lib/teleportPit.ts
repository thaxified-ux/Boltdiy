import type { FloorLevel, TeleportPitRecord } from "./floorHistory";

export type TeleportPitResult =
  | "not-nearby"
  | "not-ready"
  | "needs-relic"
  | "relic-prompt"
  | "opened"
  | "jumping";

export function syncTeleportPitRelicState(state: any): boolean {
  const pit = state.level?.teleportPit as TeleportPitRecord | undefined;
  if (!pit?.requiresRelic || !state.malakarGateOpen) return false;
  pit.open = true;
  pit.relicConsumed = true;
  pit.awaitingRelicConfirmation = false;
  return true;
}

export function getArenaDeathRetryDepth(
  depth: number,
  mapCatalogVersion: number,
  hp: number | undefined,
  savedStage: string | undefined,
  isTeleportLayout: (version: number) => boolean,
  isBossDepth: (depth: number, version: number) => boolean,
): number | null {
  return hp === 0 &&
    savedStage === "arena" &&
    isTeleportLayout(mapCatalogVersion) &&
    isBossDepth(depth, mapCatalogVersion)
    ? Math.max(1, depth - 1)
    : null;
}

export function installTeleportPit(
  level: FloorLevel,
  options: {
    destinationDepth: number;
    style: "crypt" | "wilds";
    requiresRelic: boolean;
  },
): TeleportPitRecord {
  const width = 4 as const;
  const height = 2 as const;
  const center = level.stairs;
  const bounds = (x: number, y: number) => x > 0 && y > 0 &&
    x + width < level.w && y + height < level.h;
  const offsets = [
    [0, 0], [0, -2], [0, 2], [-2, 0], [2, 0], [-2, -2], [2, -2], [-2, 2], [2, 2],
  ] as const;
  const position = offsets.map(([dx, dy]) => ({
    x: Math.max(1, Math.min(level.w - width - 1, center.x - 2 + dx)),
    y: Math.max(1, Math.min(level.h - height - 1, center.y - 1 + dy)),
  })).find(({ x, y }) =>
    bounds(x, y) &&
    !level.gates.some((gate) => {
        const gateX = gate.gateIndex % level.w;
        const gateY = Math.floor(gate.gateIndex / level.w);
        return gateX >= x && gateX < x + width && gateY >= y && gateY < y + height;
      }) &&
    !(level.spawn.x >= x && level.spawn.x < x + width &&
      level.spawn.y >= y && level.spawn.y < y + height)
  ) ?? { x: Math.max(1, Math.min(level.w - width - 1, center.x - 2)), y: Math.max(1, Math.min(level.h - height - 1, center.y - 1)) };
  const { x, y } = position;
  const pit: TeleportPitRecord = {
    x,
    y,
    width,
    height,
    style: options.style,
    destinationDepth: options.destinationDepth,
    requiresRelic: options.requiresRelic,
    open: false,
    awaitingRelicConfirmation: false,
    relicConsumed: false,
  };

  // The 4x2 pit replaces the normal down-stair tile at the same landmark.
  for (let py = y; py < y + height; py += 1) {
    for (let px = x; px < x + width; px += 1) {
      level.tiles[py * level.w + px] = 0;
      level.scenery[py * level.w + px] = 0;
    }
  }
  level.teleportPit = pit;

  // Move one of this floor's existing restorative shrines beside the pit,
  // without adding a duplicate shrine or changing its effect.
  const oldShrines: Array<{ x: number; y: number; distance: number }> = [];
  for (let index = 0; index < level.tiles.length; index += 1) {
    if (level.tiles[index] !== 5) continue;
    const sx = index % level.w;
    const sy = Math.floor(index / level.w);
    oldShrines.push({
      x: sx,
      y: sy,
      distance: Math.hypot(sx - center.x, sy - center.y),
    });
  }
  oldShrines.sort((a, b) => a.distance - b.distance);

  const candidates = [
    { x: x + 1, y: y - 1 },
    { x: x + 2, y: y - 1 },
    { x: x + width, y: y },
    { x: x + width, y: y + 1 },
    { x: x + 1, y: y + height },
    { x: x + 2, y: y + height },
    { x: x - 1, y: y },
    { x: x - 1, y: y + 1 },
  ];
  const shrinePosition = candidates.find(({ x: sx, y: sy }) =>
    sx > 0 && sy > 0 && sx < level.w - 1 && sy < level.h - 1 &&
    (level.tiles[sy * level.w + sx] === 0 || level.tiles[sy * level.w + sx] === 3) &&
    !(sx === level.spawn.x && sy === level.spawn.y)
  );
  if (shrinePosition) {
    const previous = oldShrines[0];
    if (previous) level.tiles[previous.y * level.w + previous.x] = 0;
    level.tiles[shrinePosition.y * level.w + shrinePosition.x] = 5;
  } else {
    const fallback = [
      { x: x + 1, y: y - 1 }, { x: x + width, y },
      { x: x + 1, y: y + height }, { x: x - 1, y },
    ].find(({ x: sx, y: sy }) =>
      sx > 0 && sy > 0 && sx < level.w - 1 && sy < level.h - 1 &&
      !(sx === level.spawn.x && sy === level.spawn.y)
    );
    if (fallback) level.tiles[fallback.y * level.w + fallback.x] = 5;
  }
  return pit;
}

export function updateNearbyTeleportPit(state: any, tileSize: number): boolean {
  const pit = state.level?.teleportPit as TeleportPitRecord | undefined;
  if (!pit) {
    state.nearbyTeleportPit = false;
    return false;
  }
  syncTeleportPitRelicState(state);
  const centerX = (pit.x + pit.width / 2) * tileSize;
  const centerY = (pit.y + pit.height / 2) * tileSize;
  state.nearbyTeleportPit =
    Math.hypot(state.hero.x - centerX, state.hero.y - centerY) <= tileSize * 2.2;
  return state.nearbyTeleportPit;
}

export function interactWithTeleportPit(
  state: any,
  dependencies: {
    spendRelic: (state: any) => boolean;
  },
): TeleportPitResult {
  const pit = state.level?.teleportPit as TeleportPitRecord | undefined;
  if (!pit || !state.nearbyTeleportPit) return "not-nearby";
  syncTeleportPitRelicState(state);
  if (!state.level.stairsUnlocked) {
    state.msg = "THE PIT IS SEALED. CLEAR THIS FLOOR FIRST.";
    state.msgT = 2.5;
    return "not-ready";
  }
  if (pit.open) {
    state.pitJumpT = 0.001;
    state.pitJumpDepth = pit.destinationDepth;
    state.nearbyTeleportPit = false;
    return "jumping";
  }

  const relicAlreadySpent = pit.requiresRelic && state.malakarGateOpen;
  if (pit.requiresRelic && !relicAlreadySpent && !pit.awaitingRelicConfirmation) {
    state.msg = "A SEALED PIT. THE RUNES WANT A RELIC.";
    state.msgT = 2.5;
    pit.awaitingRelicConfirmation = state.ancientRelics > 0;
    return pit.awaitingRelicConfirmation ? "relic-prompt" : "needs-relic";
  }

  if (pit.requiresRelic && !relicAlreadySpent) {
    if (!dependencies.spendRelic(state)) {
      pit.awaitingRelicConfirmation = false;
      state.msg = "A SEALED PIT. THE RUNES WANT A RELIC.";
      state.msgT = 2.5;
      return "needs-relic";
    }
    pit.relicConsumed = true;
  } else if (relicAlreadySpent) {
    pit.relicConsumed = true;
  }
  pit.open = true;
  pit.awaitingRelicConfirmation = false;
  state.msg = "THE PIT ROARS OPEN. JUMP IN?";
  state.msgT = 4;
  state.nearbyTeleportPit = true;
  return "opened";
}

export function teleportPitReturnPosition(
  level: FloorLevel,
  tileSize: number,
  isSolid: (level: FloorLevel, x: number, y: number) => boolean,
) {
  const pit = level.teleportPit;
  if (!pit) return null;
  const pitCenter = {
    x: (pit.x + pit.width / 2) * tileSize,
    y: (pit.y + pit.height / 2) * tileSize,
  };
  const shrineTiles: Array<{ x: number; y: number }> = [];
  for (let index = 0; index < level.tiles.length; index += 1) {
    if (level.tiles[index] !== 5) continue;
    shrineTiles.push({
      x: (index % level.w) * tileSize + tileSize / 2,
      y: Math.floor(index / level.w) * tileSize + tileSize / 2,
    });
  }
  const candidates = [
    { x: pit.x + 1, y: pit.y + pit.height },
    { x: pit.x + 2, y: pit.y + pit.height },
    { x: pit.x + 1, y: pit.y - 1 },
    { x: pit.x + 2, y: pit.y - 1 },
    { x: pit.x + pit.width, y: pit.y },
    { x: pit.x + pit.width, y: pit.y + 1 },
  ].map((tile) => ({
    ...tile,
    distanceFromPit: Math.hypot(
      tile.x * tileSize + tileSize / 2 - pitCenter.x,
      tile.y * tileSize + tileSize / 2 - pitCenter.y,
    ),
    distanceFromShrine: shrineTiles.length
      ? Math.min(...shrineTiles.map((shrine) =>
          Math.hypot(tile.x * tileSize + tileSize / 2 - shrine.x, tile.y * tileSize + tileSize / 2 - shrine.y),
        ))
      : 0,
  })).filter(({ x, y, distanceFromPit }) =>
    x > 0 && y > 0 && x < level.w - 1 && y < level.h - 1 &&
    distanceFromPit <= tileSize * 2.2 &&
    level.tiles[y * level.w + x] !== 5 &&
    !isSolid(level, x, y)
  ).sort((a, b) => b.distanceFromShrine - a.distanceFromShrine);
  const tile = candidates[0];
  return tile
    ? { x: tile.x * tileSize + tileSize / 2, y: tile.y * tileSize + tileSize / 2 }
    : null;
}
