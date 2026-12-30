#!/usr/bin/env python3
"""Paints the floor, wall and forest art in public/painted-tiles.

Usage: python3 scripts/build_painted_tiles.py [output folder]

One world tile is 32 by 32 pixels. Floors are 256-pixel sheets that repeat
without a seam, so their pattern spans eight tiles. Everything comes from fixed
seeds: running the script again gives the same images.
"""
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image

OUT = Path(sys.argv[1] if len(sys.argv) > 1 else Path(__file__).parent.parent / "public/painted-tiles")
TILE = 32
SHEET = 256


def noise(rng, size, cells):
    """Smooth noise from 0 to 1 that wraps around at every edge."""
    grid = rng.random((cells, cells))
    axis = np.arange(size) * cells / size
    low = axis.astype(int)
    t = axis - low
    t = t * t * (3 - 2 * t)
    high = (low + 1) % cells
    top = grid[low][:, low] * (1 - t) + grid[low][:, high] * t
    bottom = grid[high][:, low] * (1 - t) + grid[high][:, high] * t
    return top * (1 - t[:, None]) + bottom * t[:, None]


def ramp(values, colors):
    """Maps 0..1 onto a short list of colours, keeping hard pixel-art steps."""
    palette = np.array(colors, dtype=float)
    index = np.clip((values * len(palette)).astype(int), 0, len(palette) - 1)
    return palette[index]


def hexes(text):
    return [tuple(int(c[i:i + 2], 16) for i in (0, 2, 4)) for c in text.split()]


def save(name, pixels, alpha=None):
    data = np.clip(pixels, 0, 255).astype(np.uint8)
    if alpha is not None:
        data = np.dstack([data, np.clip(alpha, 0, 255).astype(np.uint8)])
    Image.fromarray(data).save(OUT / f"{name}.png", optimize=True)


def crack(rng, value, x, y, length, bounds, depth):
    x0, y0, x1, y1 = bounds
    angle = rng.random() * math.tau
    for _ in range(length):
        if not (x0 + 2 <= x < x1 - 2 and y0 + 2 <= y < y1 - 2):
            return
        value[int(y) % SHEET, int(x) % SHEET] -= depth
        value[(int(y) + 1) % SHEET, int(x) % SHEET] += depth * 0.35
        angle += rng.normal(0, 0.5)
        x += math.cos(angle)
        y += math.sin(angle)


def slab(rng, value, x0, y0, x1, y1, tone, bevel):
    """One paving stone with a lit upper edge, a dark lower edge and worn corners."""
    ys = np.arange(y0, y1 - 1) % SHEET
    xs = np.arange(x0, x1 - 1) % SHEET
    value[np.ix_(ys, xs)] = tone
    value[ys[0], xs] = tone + bevel
    value[ys, xs[0]] = tone + bevel * 0.7
    value[ys[-1], xs] = tone - bevel
    value[ys, xs[-1]] = tone - bevel * 0.8
    for cy, cx in ((0, 0), (0, -1), (-1, 0), (-1, -1)):
        value[ys[cy], xs[cx]] = 0.05
        if rng.random() < 0.3:
            value[ys[cy], xs[1 if cx == 0 else -2]] = 0.12


def crypt_floor():
    rng = np.random.default_rng(11)
    value = np.full((SHEET, SHEET), 0.06)
    y = 0
    while y < SHEET:
        height = 32 if rng.random() < 0.62 or y + 32 >= SHEET else 16
        height = min(height, SHEET - y)
        x = start = int(rng.integers(0, 4)) * 8
        while x < start + SHEET:
            width = int(rng.choice([24, 32, 32, 40, 48]))
            if start + SHEET - x - width < 24:
                width = start + SHEET - x
            pieces = [(y, y + height)]
            if height == 32 and width <= 32 and rng.random() < 0.28:
                pieces = [(y, y + 16), (y + 16, y + 32)]
            for top, bottom in pieces:
                tone = 0.50 + rng.normal(0, 0.045)
                slab(rng, value, x, top, x + width, bottom, tone, 0.15)
                if rng.random() < 0.22:
                    crack(rng, value, x + width / 2, (top + bottom) / 2, int(rng.integers(8, 26)),
                          (x, top, x + width, bottom), 0.24)
            x += width
        y += height
    value += (noise(rng, SHEET, 8) - 0.5) * 0.14
    value += (noise(rng, SHEET, 64) - 0.5) * 0.12
    pits = rng.random((SHEET, SHEET))
    value[pits < 0.006] -= 0.16
    value[pits > 0.994] += 0.10
    save("crypt_floor", ramp(value, hexes(
        "2e2c33 3b383f 4a464d 5b565c 6a6469 776f73 847b7d 918788 a09595 b1a6a2")))


def bricks(rng, course, width, tone, shade):
    """A wall face that repeats sideways; it is darker towards the floor."""
    value = np.full((TILE, TILE), 0.08)
    for row, y in enumerate(range(0, TILE, course)):
        offset = 0 if row % 2 else width // 2
        for x in range(0, TILE, width):
            brick_tone = tone + rng.normal(0, 0.05) - shade * y / TILE
            for yy in range(y, y + course - 1):
                for xx in range(x, x + width - 1):
                    edge = 0.13 if yy == y else -0.10 if yy == y + course - 2 else 0
                    edge += 0.05 if xx == x else -0.05 if xx == x + width - 2 else 0
                    value[yy, (xx + offset) % TILE] = brick_tone + edge
    value += (rng.random((TILE, TILE)) - 0.5) * 0.07
    return value


CRYPT_WALL = hexes("1b1a20 27252d 34313a 433f49 534e57 645d65 766d73 8a7f82 9f9391")


def crypt_walls():
    base = bricks(np.random.default_rng(21), 8, 16, 0.70, 0.26)
    save("crypt_wall_face", ramp(base, CRYPT_WALL))
    rng = np.random.default_rng(22)
    broken = base.copy()
    x, y = 13.0, 1.0
    while y < 30:
        broken[int(y), int(x)] = 0.02
        broken[int(y), int(x) + 1] = 0.05
        broken[int(y), int(x) + 2] += 0.12
        if rng.random() < 0.18:
            for step in range(int(rng.integers(3, 7))):
                broken[min(31, int(y) + step // 2), (int(x) + step + 2) % TILE] = 0.06
        x = min(24, max(4, x + rng.choice([-1, 0, 0, 1])))
        y += 1
    broken[16:23, 17:24] = 0.05
    broken[23, 17:24] += 0.12
    save("crypt_wall_face_crack", ramp(broken, CRYPT_WALL))
    rng = np.random.default_rng(23)
    pixels = ramp(base, CRYPT_WALL)
    moss = hexes("2b3a26 3a4f2e 4d6737 638143")
    for x in range(TILE):
        drip = int(5 + 5 * math.sin(x * 0.39) + 4 * math.sin(x * 1.18 + 1) + rng.integers(0, 4))
        for y in range(max(0, drip)):
            level = 3 if y < 2 else 2 if y < drip - 4 else 1 if y < drip - 1 else 0
            if rng.random() < 0.9:
                pixels[y, x] = moss[max(0, level - int(rng.random() < 0.3))]
    save("crypt_wall_face_moss", pixels)


def wall_top(name, seed, colors):
    """Solid rock seen from above: dark, so the lit rims outline each room."""
    rng = np.random.default_rng(seed)
    value = 0.42 + (noise(rng, 64, 4) - 0.5) * 0.5 + (noise(rng, 64, 16) - 0.5) * 0.3
    value[rng.random((64, 64)) < 0.012] += 0.3
    big = np.tile(value, (4, 4))
    save(name, ramp(big, hexes(colors)))


def cathedral_floor():
    rng = np.random.default_rng(31)
    value = np.zeros((SHEET, SHEET))
    for ty in range(SHEET // 32):
        for tx in range(SHEET // 32):
            dark = (tx + ty) % 2
            tone = (0.40 if dark else 0.62) + rng.normal(0, 0.025)
            slab(rng, value, tx * 32, ty * 32, tx * 32 + 32, ty * 32 + 32, tone, 0.10)
            inner = 0.05 if dark else -0.05
            left, top = tx * 32, ty * 32
            # An inlaid diamond on the pale stones, a plain border on the dark.
            for i in range(23):
                a, b = 4 + i, 4 + i
                value[top + 4, left + a] += inner
                value[top + 26, left + a] += inner
                value[top + b, left + 4] += inner
                value[top + b, left + 26] += inner
            if not dark:
                for y in range(32):
                    for x in range(32):
                        if abs(abs(x - 15) + abs(y - 15) - 7) < 1:
                            value[top + y, left + x] -= 0.09
            if rng.random() < 0.3:
                crack(rng, value, left + 16, top + 16, int(rng.integers(10, 28)),
                      (left, top, left + 32, top + 32), 0.18)
    veins = np.abs(noise(rng, SHEET, 16) - 0.5)
    value[veins < 0.018] += 0.05
    value += (noise(rng, SHEET, 8) - 0.5) * 0.12 + (rng.random((SHEET, SHEET)) - 0.5) * 0.04
    save("cathedral_floor", ramp(value, hexes(
        "1e2f38 283d47 344c56 415b65 4f6b74 5e7b82 6f8c91 829da0 97b0b0 afc4c1")))


CATHEDRAL_WALL = hexes("121c26 1b2934 263744 334755 425967 536c79 66808b 7c959d 97adb1")


def cathedral_walls():
    rng = np.random.default_rng(41)
    base = bricks(rng, 16, 32, 0.62, 0.22)
    # A string course and skirting tie neighbouring blocks into one wall.
    base[0:3] = 0.86
    base[3] = 0.16
    base[27:31] = 0.52
    base[27] = 0.72
    base[31] = 0.05
    save("cathedral_wall_face", ramp(base, CATHEDRAL_WALL))
    pixels = ramp(base, CATHEDRAL_WALL)
    drip = hexes("1d4a50 2b6a6c 429291 7cc6bd")
    rng = np.random.default_rng(42)
    for x, length in ((5, 17), (6, 22), (7, 14), (19, 20), (20, 26), (21, 15), (27, 12)):
        for y in range(4, 4 + length):
            pixels[y, x] = drip[2 if y < 9 else 1 if rng.random() < 0.6 else 0]
        pixels[4 + length, x] = drip[3]
    save("cathedral_wall_face_drip", pixels)
    pixels = ramp(base, CATHEDRAL_WALL)
    glass = hexes("5a2f94 8a4fd0 c08bff 3f6fc4 5fb0e0 d9b25a")
    for y in range(3, 28):
        for x in range(32):
            half = 9 if y >= 12 else 9 * math.sqrt(max(0, 1 - ((12 - y) / 9.5) ** 2))
            distance = abs(x - 15.5)
            if distance <= half + 2:
                pixels[y, x] = CATHEDRAL_WALL[8 if x < 16 else 6]
            if distance <= half:
                pixels[y, x] = CATHEDRAL_WALL[0]
            if distance <= half - 1 and y < 26:
                lead = x in (15, 16) or (y - 5) % 7 == 0 or abs(distance - (y % 7)) < 0.6
                pane = ((x // 5) * 2 + (y - 5) // 7 * 3) % 5
                pixels[y, x] = CATHEDRAL_WALL[0] if lead else glass[pane]
                if not lead and (x + y) % 9 == 0:
                    pixels[y, x] = (238, 222, 255)
    save("cathedral_wall_face_window", pixels)


def cathedral_carpet():
    rng = np.random.default_rng(51)
    colors = hexes("3d1019 561520 6d1c29 822635 b08a3e d9b766")
    index = np.full((TILE, TILE), 2)
    index[rng.random((TILE, TILE)) < 0.22] = 1
    for y in range(TILE):
        for x in range(TILE):
            distance = abs(x - 15.5) + abs(y - 15.5)
            if 9 <= distance < 10.5:
                index[y, x] = 4
            elif distance < 9:
                index[y, x] = 3
            elif distance > 27:
                index[y, x] = 3
            if distance < 3:
                index[y, x] = 5
    index[::2][index[::2] == 2] = 1
    save("cathedral_floor_runner", np.array(colors)[index])
    # Kept as a plain fallback: flooding is painted per floor so its edge can curve.
    rng = np.random.default_rng(52)
    value = 0.4 + (noise(rng, TILE, 4) - 0.5) * 0.5
    save("cathedral_floor_water", ramp(value, hexes("14323f 1b4250 235464 2f6a78")))


def grass():
    rng = np.random.default_rng(61)
    value = 0.42 + (noise(rng, SHEET, 4) - 0.5) * 0.34 + (noise(rng, SHEET, 16) - 0.5) * 0.22
    value += (rng.random((SHEET, SHEET)) - 0.5) * 0.05
    for _ in range(1500):
        x, y = rng.integers(0, SHEET, 2)
        lift = 0.10 + rng.random() * 0.12
        height = int(rng.integers(2, 5))
        for i in range(height):
            value[(y - i) % SHEET, x] += lift * (0.4 + i / height)
        value[(y + 1) % SHEET, x] -= 0.12
        if rng.random() < 0.6:
            value[(y - height + 1) % SHEET, (x + 1) % SHEET] += lift
            value[y % SHEET, (x - 1) % SHEET] -= 0.08
    save("wilds_floor_grass", ramp(value, hexes(
        "24452c 2b5031 335c36 3c683a 46753f 528245 60904c 739f56 8aae63")))
    rng = np.random.default_rng(62)
    value = 0.5 + (noise(rng, SHEET, 8) - 0.5) * 0.4 + (noise(rng, SHEET, 64) - 0.5) * 0.25
    for _ in range(260):
        x, y = rng.integers(0, SHEET, 2)
        w = int(rng.integers(1, 4))
        for i in range(w):
            value[y, (x + i) % SHEET] = 0.85
            value[(y + 1) % SHEET, (x + i) % SHEET] = 0.12
    save("wilds_path_dirt", ramp(value, hexes(
        "4a3a28 58452f 665137 745d40 826a4a 917956 a48c68")))


def ground_details():
    """Eight transparent 32-pixel stamps: tufts, ferns, flowers, stones, mushrooms."""
    strip = np.zeros((TILE, TILE * 8, 4))
    rng = np.random.default_rng(71)

    def dot(cell, x, y, color, w=1, h=1):
        for yy in range(int(y), int(y) + h):
            for xx in range(int(x), int(x) + w):
                if 0 <= xx < TILE and 0 <= yy < TILE:
                    strip[yy, cell * TILE + xx] = (*color, 255)

    greens = hexes("1f4027 2f5c34 4b8045 74a857 a2c874")

    def tuft(cell, x, y, blades, height):
        for i in range(blades):
            lean = (i - (blades - 1) / 2) * 0.55
            tall = height - abs(lean) * 1.6 + rng.random() * 2
            for step in range(int(tall)):
                level = 1 + min(3, int(step / tall * 4))
                dot(cell, x + i + lean * step / 3, y - step, greens[level])
        dot(cell, x - 1, y + 1, greens[0], blades + 2)

    for x, y in ((6, 14), (18, 25), (22, 11)):
        tuft(0, x, y, 5, 8)
    for x, y in ((8, 22), (17, 15)):
        tuft(1, x, y, 7, 11)
    for cell, petals in ((2, "f3e7b0 fff8dc"), (3, "d9718f f3a6b8"), (4, "8f86d8 bdb6f2")):
        dark, light = hexes(petals)
        for x, y in ((7, 9), (21, 7), (14, 18), (25, 21), (5, 25)):
            tuft(cell, x - 1, y + 5, 3, 4)
            dot(cell, x - 1, y, dark, 4, 2)
            dot(cell, x, y - 1, dark, 2, 4)
            dot(cell, x, y - 1, light, 1, 2)
            dot(cell, x, y, hexes("d99b3a")[0], 1, 1)
    stone = hexes("2c3a35 55645d 7b8a80 a3b0a2")
    for cell, rocks in ((5, ((6, 17, 13, 8), (20, 22, 7, 5), (17, 9, 5, 4))), (6, ((11, 12, 10, 7), (7, 22, 5, 4)))):
        for x, y, w, h in rocks:
            dot(cell, x - 1, y + h - 1, stone[0], w + 2, 2)
            dot(cell, x, y + 1, stone[1], w, h - 1)
            dot(cell, x + 1, y, stone[2], w - 2, h - 2)
            dot(cell, x + 1, y, stone[3], w // 2, 1)
            dot(cell, x + w - 3, y + 2, greens[2], 2, 1)
    for x, y, size in ((8, 16, 8), (18, 20, 6), (17, 11, 5)):
        dot(7, x + size // 2 - 1, y + 3, hexes("cbb894")[0], 2, 5)
        dot(7, x, y + 1, hexes("7c2f2c")[0], size, 3)
        dot(7, x + 1, y, hexes("b0473b")[0], size - 2, 3)
        dot(7, x + 2, y, hexes("f0ddc0")[0])
        dot(7, x + size - 3, y + 1, hexes("f0ddc0")[0])
        dot(7, x, y + 8, greens[0], size, 1)
    save("wilds_floor_flowers", strip[..., :3], strip[..., 3])


TREE_W, TREE_H = 56, 68


def trees():
    """Six trees and two bushes seen from the front, lit from the upper left."""
    sheet = np.zeros((TREE_H, TREE_W * 8, 4))
    leaves = hexes("10261f 183527 21472e 2f5d36 42763f 5f924a 86ad5a")
    pine = hexes("0e2523 15332d 1d4438 285843 387050 53895e 7ba774")
    bark = hexes("231a18 3b2b24 5a4231 7b5c42")
    for tree in range(8):
        rng = np.random.default_rng(80 + tree)
        cell = np.zeros((TREE_H, TREE_W, 4))

        def put(x, y, color):
            if 0 <= x < TREE_W and 0 <= y < TREE_H:
                cell[y, x] = (*color, 255)

        middle = TREE_W // 2
        bush = tree >= 6
        for y in range(65 if bush else 44, 65):
            half = 3 + (2 if y > 61 else 0)
            for x in range(-half, half + 1):
                tone = 0 if abs(x) == half else 3 if x < -1 and (y + x) % 3 else 2 if x < 1 else 1
                put(middle + x, y, bark[tone])
        if tree in (4, 5):
            tiers = ((6, 20, 11), (15, 33, 17), (26, 45, 22), (37, 57, 26))
            for top, bottom, width in reversed(tiers):
                for y in range(top, bottom):
                    span = (y - top + 2) / (bottom - top) * width
                    for x in range(-int(span), int(span) + 1):
                        ragged = bottom - 1 - (abs(x * 7 + tree) % 5)
                        if y > ragged:
                            continue
                        depth = (y - top) / (bottom - top)
                        light = 0.62 - x / width * 0.32 - depth * 0.28 + rng.normal(0, 0.05)
                        if (x + y * 2) % 7 == 0:
                            light -= 0.14
                        level = int(np.clip(light * 7, 1, 6))
                        if y >= ragged - 1 or abs(x) >= int(span):
                            level = 0
                        put(middle + x, y, pine[level])
        else:
            clumps = []
            center = 50 if bush else 26
            wide, tall = (16, 8) if bush else (19, 17)
            for _ in range(26 if bush else 46):
                angle, distance = rng.random() * math.tau, math.sqrt(rng.random())
                clumps.append((middle + math.cos(angle) * distance * wide,
                               center + math.sin(angle) * distance * tall,
                               rng.uniform(4.5, 6.5) if bush else rng.uniform(5.5, 8.5)))
            for cx, cy, r in clumps:
                for y in range(int(cy - r - 1), int(cy + r + 2)):
                    for x in range(int(cx - r - 1), int(cx + r + 2)):
                        if math.hypot(x - cx, y - cy) <= r + 1:
                            put(x, y, leaves[0])
            for cx, cy, r in sorted(clumps, key=lambda c: c[1] + rng.random() * 8):
                high = 0.66 - (cy - center) / tall * 0.30 - (cx - middle) / 19 * 0.18
                for y in range(int(cy - r), int(cy + r + 1)):
                    for x in range(int(cx - r), int(cx + r + 1)):
                        d = math.hypot(x - cx, (y - cy) * 1.15)
                        if d > r:
                            continue
                        light = high - ((x - cx) + (y - cy) * 1.6) / r * 0.19
                        if d > r - 1.2 and y > cy:
                            light -= 0.22
                        if rng.random() < 0.12:
                            light += rng.choice([-0.12, 0.12])
                        put(x, y, leaves[int(np.clip(light * 7, 1, 6))])
        sheet[:, tree * TREE_W:(tree + 1) * TREE_W] = cell
    save("wilds_trees", sheet[..., :3], sheet[..., 3])


def undergrowth():
    rng = np.random.default_rng(91)
    value = 0.45 + (noise(rng, SHEET, 32) - 0.5) * 0.7 + (rng.random((SHEET, SHEET)) - 0.5) * 0.15
    save("wilds_wall_top", ramp(value, hexes("0b1b19 10241f 152d25 1b382b")))
    rng = np.random.default_rng(92)
    value = 0.45 + (noise(rng, SHEET, 32) - 0.5) * 0.6 + (rng.random((SHEET, SHEET)) - 0.5) * 0.2
    save("wilds_wall_face", ramp(value, hexes("14291f 1a3526 21422c 2a4f32")))


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    crypt_floor()
    crypt_walls()
    wall_top("crypt_wall_top", 24, "15141a 1a1920 201e26 27242d")
    cathedral_floor()
    cathedral_walls()
    wall_top("cathedral_wall_top", 43, "0d151d 111b25 16222d 1c2a36")
    cathedral_carpet()
    grass()
    ground_details()
    trees()
    undergrowth()
