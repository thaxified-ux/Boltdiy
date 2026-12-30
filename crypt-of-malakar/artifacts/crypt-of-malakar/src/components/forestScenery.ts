type MapGrid = {
  w: number; h: number; tiles: Uint8Array;
  scenery: Uint8Array;
  spawn: { x: number; y: number };
};

// Visual-only IDs: 1 water, 2 fence, 3 sign, 4 flowers.
export function decorateForest(lv: MapGrid) {
  const { w, h, tiles, scenery } = lv;
  const start = lv.spawn.y * w + lv.spawn.x;
  // Ponds replace only already-solid tree clusters, never walkable ground.
  let ponds = 0;
  for (let y = 2; y < h - 3 && ponds < 5; y++) {
    for (let x = 2; x < w - 4 && ponds < 5; x++) {
      let clear = true;
      for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 4; dx++) {
        const i = (y + dy) * w + x + dx;
        if (tiles[i] !== 1 || scenery[i]) clear = false;
      }
      if (!clear) continue;
      for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 4; dx++)
        scenery[(y + dy) * w + x + dx] = 1;
      ponds++;
    }
  }
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    if (tiles[i] === 1 && !scenery[i] && tiles[i + w] !== 1) {
      // Short fence runs along existing blocked boundaries.
      if (Math.floor(x / 5) % 3 === 0 && y % 3 === 0) scenery[i] = 2;
    }
    if ((tiles[i] === 0 || tiles[i] === 3) &&
      ((Math.floor(x / 3) * 7 + Math.floor(y / 2) * 11) % 13 < 2)) scenery[i] = 4;
  }
  // Signs stand on solid ground next to the entrance and merchant, not in the trail.
  const anchors = [start, ...Array.from(tiles.keys()).filter(i => tiles[i] === 7)];
  for (const anchor of anchors) {
    let found = false;
    const ax = anchor % w, ay = Math.floor(anchor / w);
    for (let radius = 1; radius < 8 && !found; radius++) {
      for (let dy = -radius; dy <= radius && !found; dy++) for (let dx = -radius; dx <= radius; dx++) {
        const x = ax + dx, y = ay + dy, i = y * w + x;
        if (x < 1 || y < 1 || x >= w - 1 || y >= h - 1) continue;
        if (tiles[i] === 1 && scenery[i] !== 1 && tiles[i + w] !== 1) {
          scenery[i] = 3; found = true; break;
        }
      }
    }
  }
  if (!scenery.includes(3)) {
    for (let i = w; i < tiles.length - w; i++) {
      if (tiles[i] === 1 && scenery[i] !== 1 && tiles[i + w] !== 1) {
        scenery[i] = 3; break;
      }
    }
  }
  // Guarantee a few coherent fence sections even on very open layouts.
  let fenceRuns = 0;
  for (let y = 1; y < h - 1 && fenceRuns < 3; y++) {
    for (let x = 1; x < w - 3 && fenceRuns < 3; x++) {
      const i = y * w + x;
      if ([0, 1, 2].every(dx => tiles[i + dx] === 1 && !scenery[i + dx] && tiles[i + dx + w] !== 1)) {
        for (let dx = 0; dx < 3; dx++) scenery[i + dx] = 2;
        fenceRuns++; x += 5;
      }
    }
  }
}
