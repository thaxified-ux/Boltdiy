export type RuneControl = {
  gate: {
    progress: number;
    runeOrder: string[];
    gateIndex: number;
    rewardIndex: number;
    open: boolean;
  } | null;
  runeOrderIndex: number;
  runeIndex: number;
};

export type RuneClueControl = {
  gate: {
    runeClueIndices?: number[];
    runeClueTexts?: string[];
    runeClueRead?: boolean[];
    open: boolean;
  };
  clueIndex: number;
  clueText: string;
  cluePosition: number;
  distance: number;
};

export function findNearbyCryptRuneClue(
  state: any,
  level: any,
  tileSize: number,
): RuneClueControl | null {
  const hero = state.hero;
  if (!hero || !Array.isArray(level.gates)) return null;
  const range = tileSize * 1.2;
  let nearest: RuneClueControl | null = null;
  for (const gate of level.gates) {
    if (gate.open || !Array.isArray(gate.runeClueIndices) ||
        !Array.isArray(gate.runeClueTexts)) continue;
    for (let cluePosition = 0; cluePosition < gate.runeClueIndices.length; cluePosition += 1) {
      if (gate.runeClueRead?.[cluePosition]) continue;
      const clueIndex = gate.runeClueIndices[cluePosition];
      const distance = Math.hypot(
        hero.x - ((clueIndex % level.w) + 0.5) * tileSize,
        hero.y - (Math.floor(clueIndex / level.w) + 0.5) * tileSize,
      );
      if (distance > range || (nearest && distance >= nearest.distance)) continue;
      const clueText = gate.runeClueTexts[cluePosition];
      if (typeof clueText !== "string" || clueText.length === 0) continue;
      nearest = { gate, clueIndex, clueText, cluePosition, distance };
    }
  }
  return nearest;
}

export function readCryptRuneClue(
  state: any,
  clue: RuneClueControl | null | undefined,
  dependencies: {
    tileSize: number;
    writeSave: (state: any) => void;
    spawnParticles: (state: any, x: number, y: number, color: string, count: number) => void;
  },
): boolean {
  if (!clue || state.puzzleAttackLatch || clue.gate.open) return false;
  const { gate, cluePosition } = clue;
  if (!Array.isArray(gate.runeClueRead)) {
    gate.runeClueRead = Array(gate.runeClueIndices?.length ?? 0).fill(false);
  }
  if (gate.runeClueRead[cluePosition]) return false;
  state.puzzleAttackLatch = true;
  gate.runeClueRead[cluePosition] = true;
  state.msg = clue.clueText;
  state.msgT = 3.2;
  const x = ((clue.clueIndex % state.level.w) + 0.5) * dependencies.tileSize;
  const y = (Math.floor(clue.clueIndex / state.level.w) + 0.5) * dependencies.tileSize;
  state.floats.push({
    x,
    y: y - 8,
    life: 1.1,
    text: "READ",
    color: "#a5e4b8",
  });
  dependencies.spawnParticles(state, x, y, "#8de5df", 5);
  dependencies.writeSave(state);
  return true;
}

export function activateRuneSequence(
  state: any,
  puzzleControl: RuneControl | null | undefined,
  dependencies: {
    tileSize: number;
    gateOpen: number;
    placePuzzleChest: (level: any, gate: any) => boolean;
    findWalkableLootPosition: (
      level: any,
      x: number,
      y: number,
      tileSize: number,
      excluded?: number[],
    ) => { x: number; y: number };
    spawnParticles: (state: any, x: number, y: number, color: string, count: number) => void;
    writeSave: (state: any) => void;
    wildsStoryBeat?: boolean;
  },
): boolean {
  const gate = puzzleControl?.gate ?? null;
  if (!gate || !puzzleControl || state.puzzleAttackLatch) return false;
  state.puzzleAttackLatch = true;
  const level = state.level;
  const correctRune = puzzleControl.runeOrderIndex === gate.progress;
  const runeX = (puzzleControl.runeIndex % level.w) * dependencies.tileSize +
    dependencies.tileSize / 2;
  const runeY = Math.floor(puzzleControl.runeIndex / level.w) * dependencies.tileSize +
    dependencies.tileSize / 2;
  if (correctRune) {
    const symbol = gate.runeOrder[gate.progress].toUpperCase();
    gate.progress++;
    state.puzzleProgress[String(state.depth)] = gate.progress;
    state.floats.push({
      x: runeX,
      y: runeY - 8,
      life: 0.9,
      text: `${symbol} OK`,
      color: "#a5e4b8",
    });
    dependencies.spawnParticles(state, runeX, runeY, "#8de5df", 6);
    if (gate.progress === gate.runeOrder.length) {
      gate.open = true;
      level.tiles[gate.gateIndex] = dependencies.gateOpen;
      state.solvedPuzzles.push(state.depth);
      delete state.puzzleProgress[String(state.depth)];
      dependencies.placePuzzleChest(level, gate);
      const rewardX =
        ((gate.rewardIndex % level.w) + 0.5) * dependencies.tileSize;
      const rewardY =
        (Math.floor(gate.rewardIndex / level.w) + 0.5) * dependencies.tileSize;
      const rewardPosition = dependencies.findWalkableLootPosition(
        level,
        rewardX,
        rewardY,
        dependencies.tileSize,
        [gate.rewardIndex],
      );
      state.loot.push({
        id: state.lastId++,
        ...rewardPosition,
        kind: "relic",
        amount: 25 + state.depth * 5,
        bob: 0,
        puzzleDepth: state.depth,
      });
      const gateX = (gate.gateIndex % level.w) * dependencies.tileSize +
        dependencies.tileSize / 2;
      const gateY = Math.floor(gate.gateIndex / level.w) * dependencies.tileSize +
        dependencies.tileSize / 2;
      state.msg = dependencies.wildsStoryBeat
        ? "ROOTBOUND WAY OPEN. RELIC STIRS."
        : "RUNE SEAL OPEN — CHEST AHEAD";
      state.msgT = 2.2;
      state.floats.push({
        x: gateX,
        y: gateY - 8,
        life: 1,
        text: "OPEN",
        color: "#a5e4b8",
      });
      dependencies.spawnParticles(state, gateX, gateY, "#e3bd67", 12);
    } else {
      state.msg = `RUNE ${gate.progress}/3`;
      state.msgT = 1.1;
    }
    dependencies.writeSave(state);
    return true;
  }

  if (dependencies.wildsStoryBeat) {
    // The Wilds route is clue-led exploration: a mistaken mark gives feedback
    // but never erases already awakened runes.
    state.msg = "THAT MARK STAYS COLD — NO MARK LOST";
    state.msgT = 1.8;
    state.floats.push({
      x: runeX,
      y: runeY - 8,
      life: 1,
      text: "TRY AGAIN",
      color: "#d7ad5f",
    });
    dependencies.spawnParticles(state, runeX, runeY, "#d7ad5f", 5);
  } else {
    gate.progress = 0;
    delete state.puzzleProgress[String(state.depth)];
    state.msg = "WRONG RUNE — ORDER RESET";
    state.msgT = 1.4;
    state.floats.push({
      x: runeX,
      y: runeY - 8,
      life: 1,
      text: "RESET",
      color: "#ff806c",
    });
    dependencies.spawnParticles(state, runeX, runeY, "#ff684d", 8);
  }
  dependencies.writeSave(state);
  return false;
}

export function findNearbyCryptRune(
  state: any,
  level: any,
  tileSize: number,
) {
  const hero = state.hero;
  const range = tileSize * 1.15;
  let nearest: {
    gate: any;
    runeIndex: number;
    runeOrderIndex: number;
    distance: number;
  } | null = null;
  for (const gate of level.gates) {
    if (gate.open) continue;
    for (let runeOrderIndex = 0; runeOrderIndex < gate.runeIndices.length; runeOrderIndex++) {
      const runeIndex = gate.runeIndices[runeOrderIndex];
      const runeX = (runeIndex % level.w) * tileSize + tileSize / 2;
      const runeY = Math.floor(runeIndex / level.w) * tileSize + tileSize / 2;
      const distance = Math.hypot(hero.x - runeX, hero.y - runeY);
      if (distance > range || (nearest && distance >= nearest.distance)) continue;
      nearest = { gate, runeIndex, runeOrderIndex, distance };
    }
  }
  return nearest;
}
