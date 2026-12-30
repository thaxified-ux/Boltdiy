export type Theme = {
  name: string;
  biome?: "crypt" | "wilds" | "cathedral";
  bg: string;
  floor1: string;
  floor2: string;
  floorHi: string;
  wallLit: string;
  wallDark: string;
  wallTop: string;
  crack: string;
  glow: string;
  mote: string;
  accent?: string;
  outdoor?: boolean;
  /** Colour multiplied over painted floors, replacing the biome's default. */
  grade?: { rgb: readonly [number, number, number]; alpha: number };
  decor?: "candles" | "moonwater" | "bones";
};

export type CameraPosition = {
  x: number;
  y: number;
};

export type SpriteDirection = "up" | "down" | "left" | "right";

export type SpriteRarity = "common" | "magic" | "rare" | "epic" | "legendary";

export type SpriteItem = {
  slot: "weapon" | "armor" | "helmet";
  rarity: SpriteRarity;
  name: string;
  base?: string;
};

export type SpriteEnemy = {
  bellwaterShrineBoss?: boolean;
  id: number;
  kind: string;
  x: number;
  y: number;
  dir?: SpriteDirection;
  atkCd?: number;
  animT?: number;
  moving?: boolean;
  spd?: number;
  hp: number;
  maxHp: number;
  hurtT: number;
  boss?: boolean;
  elite?: string | null;
  guardian?: boolean;
  puzzleElite?: boolean;
  stairTarget?: boolean;
  stairsElite?: boolean;
  smallSlime?: boolean;
  cathedralEye?: boolean;
  knightGuardT?: number;
  knightDeflectT?: number;
  wolfLungeWindup?: number;
  wolfLungeT?: number;
  wolfLungeX?: number;
  wolfLungeY?: number;
  bossTelegraphKind?: "volley" | "melee" | "spikes" | "sweep" | "ripple";
  bossTelegraphT?: number;
  bossAimX?: number;
  bossAimY?: number;
  aimT?: number;
  aimX?: number;
  aimY?: number;
  ogreSlamT?: number;
  ogreSlamFlashT?: number;
  guardianWindup?: number;
  chargeWindup?: number;
  chargeT?: number;
  wolfRecoverT?: number;
  ogreRecoverT?: number;
  chargeX?: number;
  chargeY?: number;
  hitFlashT?: number;
};

export type SpriteShot = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  kind?: "boss" | "arrow" | "hero" | "eye" | "warlock";
  rangerLook?: "wood" | "bone" | "ebony" | "gold";
  rangerPierce?: boolean;
  life?: number;
};

export type VillageNpcSpriteInput = {
  id: "elder" | "sister" | "smith" | "merchant" | "ghost" | "tomas";
  x: number;
  y: number;
  dir: SpriteDirection;
};
