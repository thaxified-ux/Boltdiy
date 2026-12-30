#!/usr/bin/env python3
"""Rebuild the Tiny Fantasy monster sheets on a clean 64x32 grid.

The shipped "-90" sheets were made by shrinking 64x32 cells to 57.6x28.8 with
nearest-neighbour sampling. That dropped roughly every tenth row and column and
left a fractional pitch, so frames read on a whole-pixel grid slide sideways.

Every surviving pixel is put back at its original coordinate. The dropped rows
and columns fall in different places in each frame, so a dropped pixel is
recovered from another frame that shows the same local detail, and is copied
from its neighbour only when no frame matches.

Usage: restore_monster_sheets.py <dir with *-Sheet-90.png> <output dir>
"""
import sys
from collections import Counter
from pathlib import Path

import numpy as np
from PIL import Image

CELL_W, CELL_H = 64, 32
COUNTS = {
    "BasicGoblin": [6, 8, 3, 6, 6, 4, 5],
    "Skeleton": [4, 8, 3, 5, 7, 4, 13],
    "Slime": [4, 6, 3, 9, 7, 4, 9],
    "Eye": [4, 6, 7, 12, 4, 10, 4],
    "Knight": [4, 8, 3, 7, 6, 5, 5, 4, 4],
    "AdvancedGoblin": [6, 8, 3, 5, 6, 4, 10],
    "EliteGoblin": [6, 8, 3, 11, 9, 4, 8],
    "Warlock": [4, 4, 3, 5, 11, 4, 11, 4],
}


def expand(small):
    """Return (full size RGBA, mask of coordinates that survived)."""
    h, w = small.shape[:2]
    rows = round(h / 28.8)
    full_h = rows * CELL_H
    full_w = round(w / 0.9 / 32) * 32
    ys = np.floor((np.arange(h) + 0.5) * full_h / h).astype(int)
    xs = np.floor((np.arange(w) + 0.5) * full_w / w).astype(int)
    full = np.zeros((full_h, full_w, 4), np.uint8)
    known = np.zeros((full_h, full_w), bool)
    full[np.ix_(ys, xs)] = small
    known[np.ix_(ys, xs)] = True
    return full, known


def pack(rgba):
    value = rgba.astype(np.uint32)
    packed = value[..., 0] << 24 | value[..., 1] << 16 | value[..., 2] << 8 | value[..., 3]
    packed[value[..., 3] == 0] = 0
    return packed


def restore(name, source):
    full, known = expand(np.array(Image.open(source).convert("RGBA")))
    counts = COUNTS[name]
    cells = []
    for row, count in enumerate(counts):
        for column in range(count):
            area = np.s_[row * CELL_H:(row + 1) * CELL_H, column * CELL_W:(column + 1) * CELL_W]
            cells.append((row, column, pack(full[area]), known[area]))
    pad = 6
    padded = [
        (np.pad(c, pad), np.pad(k, pad, constant_values=False))
        for _, _, c, k in cells
    ]
    radius = 2
    out = np.zeros((len(counts) * CELL_H, max(counts) * CELL_W), np.uint32)
    recovered = copied = 0
    for index, (row, column, cell, mask) in enumerate(cells):
        result = cell.copy()
        own, own_known = padded[index]
        active = np.zeros_like(mask)
        ay, ax = np.nonzero(cell)
        if len(ay):
            active[max(0, ay.min() - 1):ay.max() + 2, max(0, ax.min() - 1):ax.max() + 2] = True
        for y, x in zip(*np.nonzero(~mask & active)):
            py, px = y + pad, x + pad
            window = np.s_[py - radius:py + radius + 1, px - radius:px + radius + 1]
            want, want_known = own[window], own_known[window]
            votes = Counter()
            for other, (candidate, candidate_known) in enumerate(padded):
                if other == index:
                    continue
                for dy in range(-3, 4):
                    for dx in range(-3, 4):
                        cy, cx = py + dy, px + dx
                        if not (radius <= cy < candidate.shape[0] - radius and
                                radius <= cx < candidate.shape[1] - radius):
                            continue
                        if not candidate_known[cy, cx]:
                            continue
                        area = np.s_[cy - radius:cy + radius + 1, cx - radius:cx + radius + 1]
                        both = want_known & candidate_known[area]
                        total = both.sum()
                        if total < 9:
                            continue
                        same = (want == candidate[area])[both].sum()
                        if same >= total - 1:
                            votes[int(candidate[cy, cx])] += 1 if same < total else 3
            if votes:
                result[y, x] = votes.most_common(1)[0][0]
                recovered += 1
            else:
                near = [
                    cell[ny, nx]
                    for ny, nx in ((y, x - 1), (y - 1, x), (y, x + 1), (y + 1, x), (y - 1, x - 1))
                    if 0 <= ny < CELL_H and 0 <= nx < CELL_W and mask[ny, nx]
                ]
                result[y, x] = near[0] if near else 0
                copied += 1
        out[row * CELL_H:(row + 1) * CELL_H, column * CELL_W:(column + 1) * CELL_W] = result
    rgba = np.dstack([out >> 24 & 255, out >> 16 & 255, out >> 8 & 255, out & 255]).astype(np.uint8)
    print(f"{name}: {len(cells)} frames, {recovered} pixels recovered, {copied} copied")
    return Image.fromarray(rgba, "RGBA")


def main():
    source, target = Path(sys.argv[1]), Path(sys.argv[2])
    target.mkdir(parents=True, exist_ok=True)
    names = sys.argv[3:] or list(COUNTS)
    for name in names:
        restore(name, source / f"{name}-Sheet-90.png").save(target / f"{name}.png", optimize=True)


if __name__ == "__main__":
    main()
