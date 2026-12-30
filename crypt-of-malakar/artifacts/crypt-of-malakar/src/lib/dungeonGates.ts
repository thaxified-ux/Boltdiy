import { LOOT_PICKUP_RADIUS } from "./worldLoot";

export const GATE_CLOSED = 13;
export const GATE_OPEN = 14;
export const GATE_SWITCH = 15;
export const GATE_SWITCH_USED = 16;
export const RUNE_SUN = 17;
export const RUNE_EYE = 18;
export const RUNE_MOON = 19;

export type CryptRune = "sun" | "eye" | "moon";

export type GuardianChamber = {
  spawnIndex: number;
  tileIndices: number[];
};

export type GateControl = {
  gateIndex: number;
  switchIndex: number;
  runeIndices: number[];
  runeOrder: CryptRune[];
  runeClueIndices?: number[];
  runeClueTexts?: string[];
  runeClueRead?: boolean[];
  progress: number;
  rewardIndex: number;
  guardianChamber?: GuardianChamber;
  orientation: "horizontal" | "vertical";
  floorTile: 0 | 3;
  open: boolean;
  chestTrapStarted?: boolean;
  chestTrapElitesDefeated?: number;
  chestTrapCleared?: boolean;
};

const RUNE_CLUE_EPITHETS: Record<CryptRune, string> = {
  sun: "THE SUN MARK",
  eye: "THE EYE MARK",
  moon: "THE MOON MARK",
};

const WILDS_RUNE_CLUE_LINES: readonly ((rune: CryptRune) => string)[] = [
  (rune) => `FIRST: WHERE OLD ROOTS DRINK, SEEK ${RUNE_CLUE_EPITHETS[rune]}.`,
  (rune) => `THEN: CROWN THE THORN, SEEK ${RUNE_CLUE_EPITHETS[rune]}.`,
  (rune) => `LAST: LEAVE ONE COAL, SEEK ${RUNE_CLUE_EPITHETS[rune]}.`,
];

/**
 * Adds three reachable inscription fragments to a Wilds rune route. The
 * fragments reveal the order only when explored and read, rather than putting
 * the complete solution in the HUD.
 */
export function addWildsRuneClues(
  tiles: Uint8Array,
  width: number,
  height: number,
  spawn: { x: number; y: number },
  gate: GateControl,
  random: () => number,
): boolean {
  const reached = getReachableTiles(tiles, width, height, spawn.y * width + spawn.x);
  const excluded = new Set([
    gate.gateIndex,
    gate.switchIndex,
    gate.rewardIndex,
    ...gate.runeIndices,
    ...(gate.guardianChamber?.tileIndices ?? []),
  ]);
  const switchX = gate.switchIndex % width;
  const switchY = Math.floor(gate.switchIndex / width);
  const candidates: number[] = [];
  for (let index = 0; index < tiles.length; index += 1) {
    if (!reached[index] || excluded.has(index) || !isFloor(tiles[index])) continue;
    const distance = Math.abs(index % width - switchX) +
      Math.abs(Math.floor(index / width) - switchY);
    if (distance >= 2 && distance <= 14) candidates.push(index);
  }
  // Mix equally near and far positions so the fragments form a short
  // exploration route instead of clustering beside the switch.
  const distanceFromSwitch = (index: number) =>
    Math.abs(index % width - switchX) +
    Math.abs(Math.floor(index / width) - switchY);
  candidates.sort((a, b) => {
    return distanceFromSwitch(a) - distanceFromSwitch(b);
  });
  // Shuffle candidates at the same distance with the supplied seeded source.
  for (let index = candidates.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [candidates[index], candidates[swap]] = [candidates[swap]!, candidates[index]!];
  }
  candidates.sort((a, b) => distanceFromSwitch(a) - distanceFromSwitch(b));
  const selected: number[] = [];
  for (const candidate of candidates) {
    if (selected.every((index) =>
      Math.abs(index % width - candidate % width) +
      Math.abs(Math.floor(index / width) - Math.floor(candidate / width)) >= 4
    )) selected.push(candidate);
    if (selected.length === 3) break;
  }
  if (selected.length < 3) {
    for (const candidate of candidates) {
      if (!selected.includes(candidate)) selected.push(candidate);
      if (selected.length === 3) break;
    }
  }
  if (selected.length !== 3) return false;

  gate.runeClueIndices = selected;
  gate.runeClueTexts = gate.runeOrder.map(
    (rune, index) => WILDS_RUNE_CLUE_LINES[index](rune),
  );
  gate.runeClueRead = [false, false, false];
  return true;
}

function isFloor(tile: number) {
  return tile === 0 || tile === 3;
}

function getReachableTiles(
  tiles: Uint8Array,
  width: number,
  height: number,
  start: number,
  blockedIndex = -1,
) {
  const reached = new Uint8Array(tiles.length);
  if (
    start < 0 || start >= tiles.length ||
    tiles[start] === 1 || tiles[start] === GATE_CLOSED ||
    start === blockedIndex
  ) {
    return reached;
  }
  const queue = [start];
  reached[start] = 1;
  for (let head = 0; head < queue.length; head++) {
    const index = queue[head];
    const x = index % width;
    const y = Math.floor(index / width);
    const neighbors = [
      y > 0 ? index - width : -1,
      x + 1 < width ? index + 1 : -1,
      y + 1 < height ? index + width : -1,
      x > 0 ? index - 1 : -1,
    ];
    for (const next of neighbors) {
      if (
        next < 0 ||
        next === blockedIndex ||
        reached[next] ||
        tiles[next] === 1 ||
        tiles[next] === GATE_CLOSED
      ) continue;
      reached[next] = 1;
      queue.push(next);
    }
  }
  return reached;
}

function farthestRewardTile(
  tiles: Uint8Array,
  width: number,
  gateIndex: number,
  reachable: Uint8Array,
) {
  let rewardIndex = -1;
  let farthestDistance = -1;
  const gateX = gateIndex % width;
  const gateY = Math.floor(gateIndex / width);
  for (let index = 0; index < tiles.length; index++) {
    if (!reachable[index] || !isFloor(tiles[index])) continue;
    const x = index % width;
    const y = Math.floor(index / width);
    const distance = Math.hypot(x - gateX, y - gateY) * 16;
    if (distance <= LOOT_PICKUP_RADIUS || distance <= farthestDistance) continue;
    rewardIndex = index;
    farthestDistance = distance;
  }
  return rewardIndex;
}

function makeGuardianChamber(
  tiles: Uint8Array,
  width: number,
  gateIndex: number,
  rewardIndex: number,
  reachable: Uint8Array,
): GuardianChamber | null {
  const rewardX = rewardIndex % width;
  const rewardY = Math.floor(rewardIndex / width);
  const gateX = gateIndex % width;
  const gateY = Math.floor(gateIndex / width);
  const spawnCandidates: Array<{ index: number; distance: number }> = [];

  for (let index = 0; index < tiles.length; index++) {
    if (!reachable[index] || !isFloor(tiles[index]) || index === rewardIndex) continue;
    const x = index % width;
    const y = Math.floor(index / width);
    const distance = Math.hypot(x - rewardX, y - rewardY);
    if (distance > Math.SQRT2 || Math.hypot(x - gateX, y - gateY) <= 1.5) continue;
    spawnCandidates.push({ index, distance });
  }
  spawnCandidates.sort((a, b) => a.distance - b.distance);
  const spawnIndex = spawnCandidates[0]?.index;
  if (spawnIndex === undefined) return null;

  const spawnX = spawnIndex % width;
  const spawnY = Math.floor(spawnIndex / width);
  const tileIndices: number[] = [];
  for (let index = 0; index < tiles.length; index++) {
    if (!reachable[index] || !isFloor(tiles[index])) continue;
    const x = index % width;
    const y = Math.floor(index / width);
    if (
      Math.hypot(x - spawnX, y - spawnY) <= Math.SQRT2 &&
      Math.hypot(x - gateX, y - gateY) > 1.5
    ) tileIndices.push(index);
  }
  return tileIndices.length >= 2 && tileIndices.includes(spawnIndex)
    ? { spawnIndex, tileIndices }
    : null;
}

function placeCarvedSideChamber(
  tiles: Uint8Array,
  width: number,
  height: number,
  spawn: { x: number; y: number },
  random: () => number,
  protectedIndices: readonly number[] = [],
): GateControl | null {
  const spawnIndex = spawn.y * width + spawn.x;
  const protectedTiles = new Set(protectedIndices);
  protectedTiles.add(spawnIndex);
  const reachableFromSpawn = getReachableTiles(tiles, width, height, spawnIndex);
  const safeFloorIndices: number[] = [];
  for (let index = 0; index < tiles.length; index += 1) {
    if (reachableFromSpawn[index] && isFloor(tiles[index]) && !protectedTiles.has(index)) {
      safeFloorIndices.push(index);
    }
  }

  const candidates: Array<{ x: number; y: number; score: number }> = [];
  for (let y = 1; y <= height - 6; y += 1) {
    for (let x = 2; x <= width - 6; x += 1) {
      let clearFloor = true;
      for (let dy = 0; dy < 5 && clearFloor; dy += 1) {
        for (let dx = 0; dx < 5; dx += 1) {
          const index = (y + dy) * width + x + dx;
          if (!isFloor(tiles[index]) || protectedTiles.has(index)) {
            clearFloor = false;
            break;
          }
        }
      }
      const switchIndex = (y + 2) * width + x - 1;
      if (!clearFloor || !reachableFromSpawn[switchIndex]) continue;
      const distanceFromSpawn = Math.hypot(x + 2 - spawn.x, y + 2 - spawn.y);
      if (distanceFromSpawn < 6) continue;
      candidates.push({ x, y, score: distanceFromSpawn + random() * 2 });
    }
  }
  candidates.sort((a, b) => b.score - a.score);

  const runeOrders: CryptRune[][] = [
    ["sun", "eye", "moon"],
    ["sun", "moon", "eye"],
    ["eye", "sun", "moon"],
    ["eye", "moon", "sun"],
    ["moon", "sun", "eye"],
    ["moon", "eye", "sun"],
  ];
  const runeTiles: Record<CryptRune, number> = {
    sun: RUNE_SUN,
    eye: RUNE_EYE,
    moon: RUNE_MOON,
  };

  for (const candidate of candidates) {
    const { x, y } = candidate;
    const gateIndex = (y + 2) * width + x;
    const switchIndex = gateIndex - 1;
    const runeIndices = [switchIndex];
    const runeCandidates = safeFloorIndices
      .filter((index) => {
        const rx = index % width;
        const ry = Math.floor(index / width);
        return rx < x || rx > x + 4 || ry < y || ry > y + 4;
      })
      .sort((a, b) => {
        const distanceA = Math.abs(a % width - x) + Math.abs(Math.floor(a / width) - y - 2);
        const distanceB = Math.abs(b % width - x) + Math.abs(Math.floor(b / width) - y - 2);
        return distanceA - distanceB;
      });
    for (const minimumSpacing of [2, 1, 0]) {
      for (const index of runeCandidates) {
        if (runeIndices.length >= 3) break;
        if (runeIndices.some((selected) =>
          Math.abs(selected % width - index % width) +
          Math.abs(Math.floor(selected / width) - Math.floor(index / width)) < minimumSpacing
        )) continue;
        if (!runeIndices.includes(index)) runeIndices.push(index);
      }
      if (runeIndices.length >= 3) break;
    }
    if (runeIndices.length < 3) continue;

    const trial = tiles.slice();
    for (let dy = 0; dy < 5; dy += 1) {
      for (let dx = 0; dx < 5; dx += 1) {
        const index = (y + dy) * width + x + dx;
        const isBoundary = dx === 0 || dx === 4 || dy === 0 || dy === 4;
        trial[index] = isBoundary ? 1 : 0;
      }
    }
    const floorTile = tiles[gateIndex] as 0 | 3;
    trial[gateIndex] = GATE_CLOSED;
    const startReachable = getReachableTiles(trial, width, height, spawnIndex);
    if (
      !runeIndices.every((index) => startReachable[index]) ||
      protectedIndices.some((index) => index !== spawnIndex && !startReachable[index])
    ) continue;

    const rewardIndex = (y + 3) * width + x + 3;
    if (startReachable[rewardIndex]) continue;
    const chamberReachable = getReachableTiles(trial, width, height, rewardIndex);
    const guardianChamber = makeGuardianChamber(
      trial, width, gateIndex, rewardIndex, chamberReachable,
    );
    if (!guardianChamber) continue;

    const runeOrder = runeOrders[Math.floor(random() * runeOrders.length)];
    for (let index = 0; index < runeIndices.length; index += 1) {
      trial[runeIndices[index]] = runeTiles[runeOrder[index]];
    }
    tiles.set(trial);
    return {
      gateIndex,
      switchIndex,
      runeIndices,
      runeOrder,
      progress: 0,
      rewardIndex,
      guardianChamber,
      orientation: "horizontal",
      floorTile,
      open: false,
    };
  }
  return null;
}

/**
 * Adds one closed gate to a true, one-tile-wide corridor choke point.
 * The adjacent lever is selected on the spawn-reachable side, and the opposite
 * corridor tile must be unreachable while the gate is closed.
 */
export function placeCryptGate(
  tiles: Uint8Array,
  width: number,
  height: number,
  spawn: { x: number; y: number },
  random: () => number,
  options: { forceAlcove?: boolean; protectedIndices?: readonly number[] } = {},
): GateControl | null {
  const spawnIndex = spawn.y * width + spawn.x;
  const openReachable = getReachableTiles(tiles, width, height, spawnIndex);
  const candidates: Array<GateControl & { carveIndices: number[] }> = [];

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const gateIndex = y * width + x;
      if (options.forceAlcove) continue;
      if (!isFloor(tiles[gateIndex]) || !openReachable[gateIndex]) continue;

      const orientations = [
        {
          orientation: "horizontal" as const,
          before: gateIndex - 1,
          after: gateIndex + 1,
          perpendicularA: gateIndex - width,
          perpendicularB: gateIndex + width,
        },
        {
          orientation: "vertical" as const,
          before: gateIndex - width,
          after: gateIndex + width,
          perpendicularA: gateIndex - 1,
          perpendicularB: gateIndex + 1,
        },
      ];

      for (const corridor of orientations) {
        if (
          !isFloor(tiles[corridor.before]) ||
          !isFloor(tiles[corridor.after]) ||
          tiles[corridor.perpendicularA] !== 1 ||
          tiles[corridor.perpendicularB] !== 1 ||
          !openReachable[corridor.before] ||
          !openReachable[corridor.after]
        ) continue;

        const closedReachable = getReachableTiles(
          tiles,
          width,
          height,
          spawnIndex,
          gateIndex,
        );
        const safeSide = [corridor.before, corridor.after].find(
          (side) => closedReachable[side],
        );
        if (safeSide === undefined) continue;
        const farSide = safeSide === corridor.before ? corridor.after : corridor.before;
        if (closedReachable[farSide]) continue;
        const rewardReachable = getReachableTiles(
          tiles,
          width,
          height,
          farSide,
          gateIndex,
        );
        const rewardIndex = farthestRewardTile(tiles, width, gateIndex, rewardReachable);
        if (rewardIndex < 0) continue;
        const guardianChamber = makeGuardianChamber(
          tiles,
          width,
          gateIndex,
          rewardIndex,
          rewardReachable,
        );
        if (!guardianChamber) continue;

        candidates.push({
          gateIndex,
          switchIndex: safeSide,
          runeIndices: [],
          runeOrder: [],
          progress: 0,
          rewardIndex,
          guardianChamber,
          orientation: corridor.orientation,
          floorTile: tiles[gateIndex] as 0 | 3,
          open: false,
          carveIndices: [],
        });
      }
    }
  }

  // Some generated layouts have no natural one-tile choke point (rooms can
  // overlap and create loops). In that case, make a short optional side crypt
  // behind a sealed wall, with its lever on the already reachable corridor.
  if (!candidates.length) {
    const alcoves: Array<GateControl & { carveIndices: number[] }> = [];
    const orientations = [
      { orientation: "horizontal" as const, dx: 1, dy: 0, px: 0, py: 1 },
      { orientation: "vertical" as const, dx: 0, dy: 1, px: 1, py: 0 },
    ];
    for (let y = 2; y < height - 2; y++) {
      for (let x = 2; x < width - 2; x++) {
        const gateIndex = y * width + x;
        if (tiles[gateIndex] !== 1 || Math.hypot(x - spawn.x, y - spawn.y) < 4) continue;

        for (const corridor of orientations) {
          const perpA = (y - corridor.py) * width + x - corridor.px;
          const perpB = (y + corridor.py) * width + x + corridor.px;
          if (tiles[perpA] !== 1 || tiles[perpB] !== 1) continue;

          for (const safeDirection of [-1, 1]) {
            const safeX = x + corridor.dx * safeDirection;
            const safeY = y + corridor.dy * safeDirection;
            const farDirection = -safeDirection;
            const safeIndex = safeY * width + safeX;
            if (!isFloor(tiles[safeIndex]) || !openReachable[safeIndex]) continue;

            const farX = x + corridor.dx * farDirection;
            const farY = y + corridor.dy * farDirection;
            const roomCells: number[] = [];
            let roomIsClear = true;
            for (let depth = 2; depth <= 4; depth++) {
              for (let span = -1; span <= 1; span++) {
                const roomX = x + corridor.dx * farDirection * depth + corridor.px * span;
                const roomY = y + corridor.dy * farDirection * depth + corridor.py * span;
                const roomIndex = roomY * width + roomX;
                if (roomX < 1 || roomY < 1 || roomX >= width - 1 || roomY >= height - 1 ||
                    tiles[roomIndex] !== 1) {
                  roomIsClear = false;
                  break;
                }
                roomCells.push(roomIndex);
              }
              if (!roomIsClear) break;
            }
            const farIndex = farY * width + farX;
            if (!roomIsClear || tiles[farIndex] !== 1) continue;

            // Keep the optional chamber isolated except for its gate doorway.
            for (let depth = 1; depth <= 5 && roomIsClear; depth++) {
              for (let span = -2; span <= 2; span++) {
                const ringX = x + corridor.dx * farDirection * depth + corridor.px * span;
                const ringY = y + corridor.dy * farDirection * depth + corridor.py * span;
                const ringIndex = ringY * width + ringX;
                const isRoom = roomCells.includes(ringIndex);
                const isDoorway = ringIndex === farIndex;
                if (ringX < 1 || ringY < 1 || ringX >= width - 1 || ringY >= height - 1) {
                  roomIsClear = false;
                  break;
                }
                if (!isRoom && !isDoorway && tiles[ringIndex] !== 1) {
                  roomIsClear = false;
                  break;
                }
              }
            }
            if (!roomIsClear) continue;

            let rewardIndex = -1;
            let farthestDistance = -1;
            const gateX = gateIndex % width;
            const gateY = Math.floor(gateIndex / width);
            for (const roomIndex of roomCells) {
              const distance = Math.hypot(
                roomIndex % width - gateX,
                Math.floor(roomIndex / width) - gateY,
              ) * 16;
              if (distance > LOOT_PICKUP_RADIUS && distance > farthestDistance) {
                rewardIndex = roomIndex;
                farthestDistance = distance;
              }
            }
            if (rewardIndex < 0) continue;

            alcoves.push({
              gateIndex,
              switchIndex: safeIndex,
              runeIndices: [],
              runeOrder: [],
              progress: 0,
              rewardIndex,
              guardianChamber: {
                spawnIndex: (y + corridor.dy * farDirection * 3) * width +
                  x + corridor.dx * farDirection * 3,
                tileIndices: roomCells,
              },
              orientation: corridor.orientation,
              floorTile: 0,
              open: false,
              carveIndices: [farIndex, ...roomCells],
            });
          }
        }
      }
    }
    candidates.push(...alcoves);
  }

  if (!candidates.length) {
    return options.forceAlcove
      ? placeCarvedSideChamber(
          tiles, width, height, spawn, random, options.protectedIndices,
        )
      : null;
  }
  const viableCandidates: Array<{
    gate: GateControl & { carveIndices: number[] };
    runeIndices: number[];
  }> = [];
  for (const gate of candidates) {
    // Place the runes on the spawn-reachable side, preferring positions close
    // to the gate. Some choke points have too little space, so try another gate.
    const switchX = gate.switchIndex % width;
    const switchY = Math.floor(gate.switchIndex / width);
    const reachableFromSpawn = getReachableTiles(
      tiles,
      width,
      height,
      spawnIndex,
      gate.gateIndex,
    );
    const runeCandidates: Array<{ index: number; distance: number }> = [];
    for (let index = 0; index < tiles.length; index++) {
      if (
        index === gate.switchIndex ||
        !reachableFromSpawn[index] ||
        !isFloor(tiles[index])
      ) continue;
      const distance = Math.abs(index % width - switchX) +
        Math.abs(Math.floor(index / width) - switchY);
      runeCandidates.push({ index, distance });
    }
    runeCandidates.sort((a, b) => a.distance - b.distance);
    const runeIndices = [gate.switchIndex];
    for (const minimumSpacing of [2, 1, 0]) {
      for (const candidate of runeCandidates) {
        if (runeIndices.length >= 3) break;
        if (runeIndices.some((index) =>
          Math.abs(index % width - candidate.index % width) +
          Math.abs(Math.floor(index / width) - Math.floor(candidate.index / width)) <
            minimumSpacing
        )) continue;
        if (!runeIndices.includes(candidate.index)) runeIndices.push(candidate.index);
      }
      if (runeIndices.length >= 3) break;
    }
    if (runeIndices.length === 3) viableCandidates.push({ gate, runeIndices });
  }
  if (!viableCandidates.length) {
    return options.forceAlcove
      ? placeCarvedSideChamber(
          tiles, width, height, spawn, random, options.protectedIndices,
        )
      : null;
  }
  const selected = viableCandidates[Math.floor(random() * viableCandidates.length)];
  const gate = selected.gate;

  const runeOrders: CryptRune[][] = [
    ["sun", "eye", "moon"],
    ["sun", "moon", "eye"],
    ["eye", "sun", "moon"],
    ["eye", "moon", "sun"],
    ["moon", "sun", "eye"],
    ["moon", "eye", "sun"],
  ];
  gate.runeIndices = selected.runeIndices;
  gate.runeOrder = runeOrders[Math.floor(random() * runeOrders.length)];
  const runeTiles: Record<CryptRune, number> = {
    sun: RUNE_SUN,
    eye: RUNE_EYE,
    moon: RUNE_MOON,
  };
  for (let i = 0; i < gate.runeIndices.length; i++) {
    tiles[gate.runeIndices[i]] = runeTiles[gate.runeOrder[i]];
  }
  for (const index of gate.carveIndices) tiles[index] = 0;
  tiles[gate.gateIndex] = GATE_CLOSED;
  return gate;
}
