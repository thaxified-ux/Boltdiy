#!/usr/bin/env python3
"""Assemble the shipped monster sheets.

Input is the output of restore_monster_sheets.py plus the original big-monster
sheets (monster-ogre.png and friends, as first imported). It removes the text
labels, repairs broken frames and builds the bone archer from the skeleton.

Usage: build_monster_sheets.py <restored dir> <original monster-*.png dir> <public dir>
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

from restore_monster_sheets import CELL_H, CELL_W, COUNTS

OUTLINE = (28, 24, 23, 255)
BOW_LIGHT = (185, 138, 82, 255)
BOW_DARK = (122, 82, 48, 255)
STRING = (228, 224, 212, 255)
ARROW = (240, 216, 164, 255)
GLINT = (255, 246, 214, 255)
# Frames that hold the tail end of the swing drawn in the frame before.
SPILLED_FRAMES = {
    "EliteGoblin": ((3, 8), (3, 9), (3, 10), (4, 6), (4, 7)),
    "Slime": ((4, 4), (4, 5)),
}
SLIME_DEATH_FRAMES = 8  # the ninth cell only holds the word "DEATH"


def load(path):
    return np.array(Image.open(path).convert("RGBA"))


def save(array, path):
    Image.fromarray(array, "RGBA").save(path, optimize=True)


def cell(sheet, row, column, width=CELL_W, height=CELL_H):
    return sheet[row * height:(row + 1) * height, column * width:(column + 1) * width]


def shifted(frame, dx, dy):
    out = np.zeros_like(frame)
    h, w = frame.shape[:2]
    out[max(0, dy):h + min(0, dy), max(0, dx):w + min(0, dx)] = \
        frame[max(0, -dy):h - max(0, dy), max(0, -dx):w - max(0, dx)]
    return out


def tidy(name, sheet):
    counts = list(COUNTS[name])
    if name == "Slime":
        counts[6] = SLIME_DEATH_FRAMES
    for row, count in enumerate(counts):
        sheet[row * CELL_H:(row + 1) * CELL_H, count * CELL_W:] = 0
    if name == "Eye":
        # The row labels start inside the last frame of these rows.
        for row in (3, 4, 5):
            cell(sheet, row, counts[row] - 1)[:, 52:] = 0
    for row, column in SPILLED_FRAMES.get(name, ()):
        cell(sheet, row, column)[:, :8] = 0
    return sheet


# ----- bone archer ---------------------------------------------------------

BOW = {-6: 0, -5: 1, -4: 1, -3: 2, -2: 2, -1: 2, 0: 2, 1: 2, 2: 2, 3: 2, 4: 1, 5: 1, 6: 0}


def put(frame, x, y, color):
    if 0 <= y < frame.shape[0] and 0 <= x < frame.shape[1]:
        frame[y, x] = color


def draw_bow(frame, x, y, pull=0, arrow=False, glint=False, recoil=False):
    wood = [(x + dx, y + dy) for dy, dx in BOW.items()]
    for bx, by in wood:
        for nx, ny in ((bx + 1, by), (bx - 1, by), (bx, by + 1), (bx, by - 1)):
            if 0 <= ny < CELL_H and 0 <= nx < CELL_W and frame[ny, nx, 3] == 0:
                put(frame, nx, ny, OUTLINE)
    for bx, by in wood:
        put(frame, bx, by, BOW_DARK if abs(by - y) in (0, 1, 6) else BOW_LIGHT)
    reach = -1 if recoil else pull
    for dy in range(-5, 6):
        put(frame, x - round(reach * (1 - abs(dy) / 5.5)), y + dy, STRING)
    if arrow:
        for ax in range(x - pull, x + 7):
            put(frame, ax, y, ARROW)
            if frame[y + 1, ax, 3] == 0:
                put(frame, ax, y + 1, OUTLINE)
        put(frame, x + 7, y, GLINT if glint else STRING)
        put(frame, x + 6, y - 1, STRING)
        put(frame, x + 6, y + 1, STRING)
        if glint:
            put(frame, x + 8, y - 1, GLINT)
            put(frame, x + 9, y - 2, GLINT)


def disarm(frame, fallback):
    """Remove the sword. Returns (frame, grip position)."""
    frame = frame.copy()
    r, g, b, a = (frame[..., i].astype(int) for i in range(4))
    red = (a > 0) & (r > g + 35) & (r > b + 35)
    red[:22] &= np.arange(CELL_W) > 37
    red[:, :36] = False
    columns = red.sum(axis=0)
    ys, _ = np.nonzero(red)
    if columns.max(initial=0) >= 3 and columns.max() < 7:
        guard = int(np.argmax(columns >= 3))
        grip = (guard - 1, int(round(np.nonzero(red[:, guard])[0].mean())))
    else:
        grip = fallback
    frame[max(0, grip[1] - 6):, grip[0]:] = 0
    return frame, grip


def bone_archer(skeleton):
    counts = {0: 4, 1: 8, 2: 3, 5: 4, 6: 13}
    out = np.zeros_like(skeleton)
    grip = (37, 26)
    bare = {}
    for row, count in counts.items():
        grip = (37, 26)
        for column in range(count):
            body, grip = disarm(cell(skeleton, row, column), grip)
            bare[row, column] = (body.copy(), grip)
            if row == 6 and column >= 8:
                # The bow slips from its hand and lies beside the bones.
                gx = 40
                for bx in range(gx, gx + 12):
                    put(body, bx, 30, BOW_LIGHT if 1 < bx - gx < 10 else BOW_DARK)
                    put(body, bx, 31, OUTLINE)
                    put(body, bx, 29, OUTLINE)
                put(body, gx - 1, 30, OUTLINE)
                put(body, gx + 12, 30, OUTLINE)
            else:
                draw_bow(body, grip[0], min(24, grip[1]))
            cell(out, row, column)[:] = body
    aim = [
        dict(), dict(pull=1, arrow=True), dict(pull=3, arrow=True), dict(pull=4, arrow=True),
        dict(pull=5, arrow=True, glint=True), dict(recoil=True), dict(),
    ]
    for column, options in enumerate(aim):
        body, grip = bare[0, 0]
        body = body.copy()
        y = grip[1] - (1 if 1 <= column <= 5 else 0)
        draw_bow(body, grip[0], min(24, y), **options)
        if column == 5:
            body = shifted(body, -1, 0)
        cell(out, 3, column)[:] = body
        cell(out, 4, column)[:] = body
    return out


# ----- big monsters --------------------------------------------------------

def clean_fringe(sheet):
    """Replace leftover purple/green chroma-key pixels with the outline colour."""
    r, g, b, a = (sheet[..., i].astype(int) for i in range(4))
    purple = (a > 0) & (b > g + 18) & (r > g + 8)
    green = (a > 0) & (g > r + 34) & (g > b + 34)
    sheet[purple | green] = (52, 48, 50, 255)
    return sheet


def ogre(sheet):
    w, h = 68, 72
    sheet = clean_fringe(sheet)
    get = lambda row, column: cell(sheet, row, column, w, h).copy()

    def put_cell(row, column, frame):
        cell(sheet, row, column, w, h)[:] = frame

    # Facing the camera the club jumped between hands: keep it in one.
    for column in (3, 5, 6):
        put_cell(0, column, get(0, column)[:, ::-1].copy())
    # The legs hardly moved: rebuild an eight-frame stride from one clean pose.
    lift = [(0, 0), (2, 0), (3, 0), (1, 0), (0, 0), (0, 2), (0, 3), (0, 1)]
    bob = [0, 1, 1, 0, 0, 1, 1, 0]
    for row in (0, 2):
        base = get(row, 0)
        legs_y = 63
        body_columns = np.nonzero(base[70, :, 3])[0]
        middle = int(round((body_columns.min() + body_columns.max()) / 2))
        outside = np.ones(w, bool)
        outside[body_columns.min():body_columns.max() + 1] = False
        for column in range(8):
            frame = np.zeros_like(base)
            legs = base.copy()
            legs[:legs_y] = 0
            legs[:, outside] = 0
            left, right = legs.copy(), legs.copy()
            left[:, middle:] = 0
            right[:, :middle] = 0
            for part, up in ((left, lift[column][0]), (right, lift[column][1])):
                part = shifted(part, 0, -up)
                frame = np.where(part[..., 3:] > 0, part, frame)
            top = base.copy()
            top[legs_y:] = 0
            # The club hangs beside the legs and belongs to the upper body.
            side = np.zeros_like(base)
            side[legs_y:] = base[legs_y:]
            side[:, ~outside] = 0
            top = np.where(side[..., 3:] > 0, side, top)
            top = shifted(top, 0, bob[column])
            frame = np.where(top[..., 3:] > 0, top, frame)
            put_cell(row, column, frame)
    base = get(1, 0)
    legs_y = 63
    stride = [0, 2, 4, 2, 0, -1, -2, -1]
    for column in range(8):
        legs = base.copy()
        legs[:legs_y] = 0
        filled = np.nonzero(legs[..., 3].any(axis=0))[0]
        middle = int((filled.min() + filled.max()) / 2)
        back, front = legs.copy(), legs.copy()
        back[:, middle:] = 0
        front[:, :middle] = 0
        frame = np.zeros_like(base)
        for part, dx, dy in (
            (back, stride[column], -1 if 1 <= column <= 3 else 0),
            (front, -stride[column], -1 if 5 <= column <= 7 else 0),
        ):
            part = shifted(part, dx, dy)
            frame = np.where(part[..., 3:] > 0, part, frame)
        top = base.copy()
        top[legs_y + 1:] = 0
        top = shifted(top, 0, -1 if column in (2, 3, 6, 7) else 0)
        frame = np.where(top[..., 3:] > 0, top, frame)
        put_cell(1, column, frame)
    # One attack frame had been cut in two: put the club back in the hands.
    body, club = get(3, 3), get(3, 4)
    club = shifted(club, 21, -12)
    merged = np.where(body[..., 3:] > 0, body, club)
    put_cell(3, 3, merged)
    put_cell(3, 4, get(3, 5))
    put_cell(3, 5, get(3, 6))
    put_cell(3, 6, np.zeros_like(body))
    # A second ogre was stacked above this flinch.
    flinch = get(4, 1)
    flinch[:38] = 0
    put_cell(4, 1, flinch)
    return sheet


def reorder(sheet, row, order, width, height):
    frames = [cell(sheet, r, c, width, height).copy() for r, c in order]
    sheet[row * height:(row + 1) * height] = 0
    for column, frame in enumerate(frames):
        cell(sheet, row, column, width, height)[:] = frame
    return sheet


def main():
    restored, original, public = (Path(value) for value in sys.argv[1:4])
    tiny = public / "enemies" / "tiny-fantasy"
    for name in COUNTS:
        sheet = tidy(name, load(restored / f"{name}.png"))
        save(sheet, tiny / f"{name}.png")
        if name == "Skeleton":
            save(bone_archer(sheet), tiny / "BoneArcher.png")
    save(ogre(load(original / "monster-ogre.png")), public / "monster-ogre.png")
    # The boar stood back up halfway through dying.
    save(reorder(load(original / "monster-boar.png"), 5, [(5, i) for i in (0, 1, 2, 3, 5)], 28, 21),
         public / "monster-boar.png")
    # The wisp's death opened on a one-pixel sliver.
    save(reorder(load(original / "monster-wisp.png"), 5, [(4, 2)] + [(5, i) for i in (1, 2, 3, 4)], 33, 27),
         public / "monster-wisp.png")


if __name__ == "__main__":
    main()
