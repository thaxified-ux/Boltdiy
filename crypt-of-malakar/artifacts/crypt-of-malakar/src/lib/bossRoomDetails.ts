import type { BossRoomRecord, BossRoomStyle } from "./floorHistory";

export type BossRoomPropKind =
  | "brazier"
  | "pillar"
  | "broken-pillar"
  | "fallen-stone"
  | "statue"
  | "dead-tree";

export type BossRoomProp = {
  kind: BossRoomPropKind;
  x: number;
  y: number;
  w: number;
  h: number;
  solid: boolean;
};

function fitsInterior(room: BossRoomRecord, x: number, y: number, w: number, h: number) {
  return x > room.x && y > room.y &&
    x + w < room.x + room.w && y + h < room.y + room.h;
}

export function bossRoomProps(
  room: BossRoomRecord,
  style: BossRoomStyle,
): BossRoomProp[] {
  if (style === "reaper") return [];
  const midY = room.y + Math.floor(room.h / 2);
  const candidates: BossRoomProp[] = style === "malakar"
    ? [
        { kind: "brazier", x: room.x + 1, y: room.y + 1, w: 1, h: 1, solid: true },
        { kind: "brazier", x: room.x + room.w - 2, y: room.y + 1, w: 1, h: 1, solid: true },
        { kind: "brazier", x: room.x + 1, y: room.y + room.h - 2, w: 1, h: 1, solid: true },
        { kind: "brazier", x: room.x + room.w - 2, y: room.y + room.h - 2, w: 1, h: 1, solid: true },
        { kind: "pillar", x: room.x + 3, y: room.y + 3, w: 1, h: 2, solid: true },
        { kind: "pillar", x: room.x + room.w - 4, y: room.y + 3, w: 1, h: 2, solid: true },
        { kind: "broken-pillar", x: room.x + 3, y: room.y + room.h - 5, w: 1, h: 1, solid: true },
        { kind: "broken-pillar", x: room.x + room.w - 4, y: room.y + room.h - 5, w: 1, h: 1, solid: true },
        { kind: "statue", x: room.x + 1, y: midY - 1, w: 2, h: 2, solid: true },
        { kind: "fallen-stone", x: room.x + room.w - 4, y: midY + 2, w: 1, h: 1, solid: true },
      ]
    : [
        { kind: "brazier", x: room.x + 1, y: room.y + 1, w: 1, h: 1, solid: true },
        { kind: "brazier", x: room.x + room.w - 2, y: room.y + 1, w: 1, h: 1, solid: true },
        { kind: "brazier", x: room.x + 1, y: room.y + room.h - 2, w: 1, h: 1, solid: true },
        { kind: "brazier", x: room.x + room.w - 2, y: room.y + room.h - 2, w: 1, h: 1, solid: true },
        { kind: "dead-tree", x: room.x + 2, y: room.y + 2, w: 2, h: 2, solid: true },
        { kind: "dead-tree", x: room.x + room.w - 4, y: room.y + 2, w: 2, h: 2, solid: true },
        { kind: "dead-tree", x: room.x + 2, y: room.y + room.h - 4, w: 2, h: 2, solid: true },
        { kind: "dead-tree", x: room.x + room.w - 4, y: room.y + room.h - 4, w: 2, h: 2, solid: true },
        { kind: "fallen-stone", x: room.x + 3, y: midY + 2, w: 1, h: 1, solid: true },
      ];

  const bossX = room.bossSpawn.x;
  const bossY = room.bossSpawn.y;
  const stairX = room.stairs.x;
  const stairY = room.stairs.y;
  // The exact gate is on the room border. Avoid placing large props against
  // the inner tile beside its opening, where they could pinch the entrance.
  const entranceSide = room.stairs.x <= room.x + 2 ? "left"
    : room.stairs.x >= room.x + room.w - 3 ? "right"
    : room.stairs.y <= room.y + 2 ? "top" : "bottom";
  return candidates.filter((prop) => {
    if (!fitsInterior(room, prop.x, prop.y, prop.w, prop.h)) return false;
    for (let y = prop.y; y < prop.y + prop.h; y += 1) {
      for (let x = prop.x; x < prop.x + prop.w; x += 1) {
        if (x === bossX && y === bossY || x === stairX && y === stairY) return false;
      }
    }
    if (entranceSide === "left" && prop.x <= room.x + 2 && Math.abs(prop.y + (prop.h >> 1) - stairY) < 3) return false;
    if (entranceSide === "right" && prop.x + prop.w >= room.x + room.w - 2 && Math.abs(prop.y + (prop.h >> 1) - stairY) < 3) return false;
    if (entranceSide === "top" && prop.y <= room.y + 2 && Math.abs(prop.x + (prop.w >> 1) - stairX) < 3) return false;
    if (entranceSide === "bottom" && prop.y + prop.h >= room.y + room.h - 2 && Math.abs(prop.x + (prop.w >> 1) - stairX) < 3) return false;
    return true;
  });
}
