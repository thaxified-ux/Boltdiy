import {
  PLAYER_CLASSES,
  PLAYER_CLASS_IDS,
  type ClassGearSlot,
  type PlayerClassId,
} from "./playerClasses";
import type { ItemSlot } from "./inventory/types";
import { ARMOR_BASE_TO_LOOK } from "./render/heroPaperDoll";
import { getLegendaryDefinition } from "./legendaryItems";

export const ITEM_ART_CELL_SIZE = 32;
export type ItemArtCell = {
  sheet: string;
  row: number;
  column: number;
};
export type ArtItem = {
  slot: ClassGearSlot | ItemSlot;
  name: string;
  base?: string;
  classId?: PlayerClassId;
  kind?: "material" | "consumable";
};

// The uploaded sheets follow the existing catalog order: weapons, armor, helmets.
const slots: ClassGearSlot[] = ["weapon", "armor", "helmet"];
const KNOWN_ARMOR_BASES = Object.keys(ARMOR_BASE_TO_LOOK).sort(
  (left, right) => right.length - left.length,
);

type ArtRegion = "crypt" | "wilds";
type ItemArtCatalog = Record<
  PlayerClassId,
  Record<ArtRegion, Record<ClassGearSlot, readonly string[]>>
>;

// Keep the complete historical art catalog independent from the smaller
// current loot pools, so saved equipment and existing item art still resolve.
export const ITEM_ART_CATALOG: ItemArtCatalog = {
  warrior: {
    crypt: {
      weapon: ["Dagger", "Short Sword", "Axe", "Mace", "Falchion", "Great Sword"],
      armor: ["Rags", "Leather Vest", "Chain Mail", "Scale Armor", "Plate Mail", "Crypt Plate"],
      helmet: ["Hood", "Leather Cap", "Iron Helm", "Great Helm", "Horned Helm", "Crypt Crown"],
    },
    wilds: {
      weapon: ["Wood Spear", "Hunting Glaive", "Stone Hammer", "Thorn Spear", "Sun Glaive", "Titan Hammer"],
      armor: ["Hide Wrap", "Bark Vest", "Ranger Coat", "Druid Mail", "Warden Plate", "Titan Hide"],
      helmet: ["Fur Hood", "Ranger Cap", "Warden Helm", "Antler Helm", "Thorn Great Helm", "Worldroot Crown"],
    },
  },
  ranger: {
    crypt: {
      weapon: ["Worn Shortbow", "Crypt Longbow", "Bone Recurve", "Hunter's Bow", "Gravepiercer", "Nightstalker Bow"],
      armor: ["Scout Leathers", "Worn Hide", "Crypt Stalker Vest", "Boneweave Tunic", "Night Hunter Coat", "Gravewarden Leathers"],
      helmet: ["Scout Hood", "Worn Cowl", "Bone Hood", "Nightwatch Cap", "Stalker Mask", "Crypt Ranger Hood"],
    },
    wilds: {
      weapon: ["Willow Bow", "Wild Longbow", "Briar Recurve", "Stormstring Bow", "Sunpiercer", "Worldroot Bow"],
      armor: ["Trail Leathers", "Moss Hide", "Ranger Coat", "Thornstalker Vest", "Stormcloak", "Worldroot Leathers"],
      helmet: ["Fur Hood", "Trail Cap", "Moss Hood", "Hawkeye Cowl", "Thornstalker Mask", "Worldroot Hood"],
    },
  },
  arcanist: {
    crypt: {
      weapon: ["Ash Wand", "Crypt Scepter", "Bone Staff", "Soul Rod", "Grave Scepter", "Malakar's Staff"],
      armor: ["Apprentice Robe", "Ashen Wraps", "Cryptweave Robe", "Soulbound Vestment", "Gravecaller Robe", "Malakar's Mantle"],
      helmet: ["Dust Cowl", "Apprentice Hood", "Bone Circlet", "Soulseer Crown", "Gravecaller Hood", "Malakar's Crown"],
    },
    wilds: {
      weapon: ["Root Wand", "Willow Staff", "Storm Scepter", "Wildwood Rod", "Sunfire Staff", "Thornlord's Scepter"],
      armor: ["Mossweave Robe", "Wildwood Wraps", "Stormcaller Robe", "Sunfire Vestment", "Thornweave Robe", "Worldroot Mantle"],
      helmet: ["Moss Cowl", "Wildwood Hood", "Storm Circlet", "Sunfire Crown", "Thornweave Hood", "Worldroot Crown"],
    },
  },
};

export function getArmorItemIconSheet(item: ArtItem): string | null {
  if (item.slot !== "armor") return null;
  const normalizedName = item.name.trim().toLowerCase();
  const base = item.base?.trim().toLowerCase();
  const matchingBase = base && ARMOR_BASE_TO_LOOK[base]
    ? base
    : KNOWN_ARMOR_BASES.find((candidate) =>
        normalizedName === candidate || normalizedName.endsWith(` ${candidate}`),
      );
  if (!matchingBase) return null;

  const look = ARMOR_BASE_TO_LOOK[matchingBase];
  if (look === "armor-cloth") return "icon-armor-cloth";
  if (look === "armor-leather") return "icon-armor-leather-vest";
  if (look === "armor-mail") return "icon-armor-chain-mail";
  if (look === "armor-iron-plate") return "icon-armor-iron-plate";
  return null;
}

const catalog = PLAYER_CLASS_IDS.flatMap((classId) =>
  (["crypt", "wilds"] as const).flatMap((area) =>
    slots.flatMap((slot, row) =>
      ITEM_ART_CATALOG[classId][area][slot].map((base, column) => ({
        classId,
        slot,
        base: base.toLowerCase(),
        cell: { sheet: `${classId}-${area}`, row, column },
      })),
    ),
  ),
);

const RANGER_HELMET_ART_ALIASES: Record<string, string> = {
  "hunter hood": "fur hood",
  "stalker cowl": "stalker mask",
  "warden hood": "worldroot hood",
};

const CLASS_BOOT_ART_CELLS: Record<string, ItemArtCell> = {
  "warrior:recruit greaves": { sheet: "class-boots", row: 0, column: 0 },
  "warrior:gravewarden greaves": { sheet: "class-boots", row: 0, column: 1 },
  "warrior:ironbark sabatons": { sheet: "class-boots", row: 0, column: 2 },
  "warrior:sunforged sabatons": { sheet: "class-boots", row: 0, column: 3 },
  "ranger:scout boots": { sheet: "class-boots", row: 1, column: 0 },
  "ranger:shadowstalker boots": { sheet: "class-boots", row: 1, column: 1 },
  "ranger:thornstep boots": { sheet: "class-boots", row: 1, column: 2 },
  "ranger:hawkfeather boots": { sheet: "class-boots", row: 1, column: 3 },
  "arcanist:apprentice slippers": { sheet: "class-boots", row: 2, column: 0 },
  "arcanist:tombweaver slippers": { sheet: "class-boots", row: 2, column: 1 },
  "arcanist:mossweave slippers": { sheet: "class-boots", row: 2, column: 2 },
  "arcanist:starwalker slippers": { sheet: "class-boots", row: 2, column: 3 },
};

const CLASS_GLOVE_ART_CELLS: Record<string, ItemArtCell> = {
  "warrior:recruit gauntlets": { sheet: "class-gloves", row: 0, column: 0 },
  "warrior:sunforged gauntlets": { sheet: "class-gloves", row: 0, column: 1 },
  "ranger:scout bracers": { sheet: "class-gloves", row: 1, column: 0 },
  "ranger:thornstep bracers": { sheet: "class-gloves", row: 1, column: 1 },
  "arcanist:apprentice wraps": { sheet: "class-gloves", row: 2, column: 0 },
  "arcanist:starwalker wraps": { sheet: "class-gloves", row: 2, column: 1 },
};

const CLASS_EXTRA_ART_CELLS: Record<string, ItemArtCell> = {
  "warrior:oathband": { sheet: "class-extras", row: 0, column: 0 },
  "ranger:hunter's charm": { sheet: "class-extras", row: 0, column: 1 },
  "arcanist:arcane focus ring": { sheet: "class-extras", row: 0, column: 2 },
};
const CONSUMABLE_ART_CELLS: Record<string, ItemArtCell> = {
  "ironskin tonic": { sheet: "class-extras", row: 1, column: 0 },
  "fury brew": { sheet: "class-extras", row: 1, column: 1 },
  "swiftstep elixir": { sheet: "class-extras", row: 1, column: 2 },
};

export function getItemArtCell(item: ArtItem): ItemArtCell | null {
  const base = item.base?.toLowerCase();
  const name = item.name.toLowerCase();
  const legendary = getLegendaryDefinition(item);
  if (legendary) {
    return {
      sheet: "legendaries",
      row: PLAYER_CLASS_IDS.indexOf(legendary.classId),
      column: legendary.slot === "weapon" ? 0 : 1,
    };
  }
  if (item.slot === "boots" && item.classId) {
    const classId = item.classId;
    const classBoots = Object.entries(CLASS_BOOT_ART_CELLS).filter(
      ([key]) => key.startsWith(`${classId}:`),
    );
    const match = classBoots.find(([key]) =>
      (base && key === `${classId}:${base}`) ||
      name.endsWith(key.slice(classId.length + 1)),
    );
    return match?.[1] ?? null;
  }
  if (item.slot === "gloves" && item.classId) {
    const key = `${item.classId}:${(base ?? name).toLowerCase()}`;
    const cell = CLASS_GLOVE_ART_CELLS[key] ??
      Object.entries(CLASS_GLOVE_ART_CELLS).find(
        ([entry]) => entry.startsWith(`${item.classId}:`) && name.endsWith(entry.slice(item.classId!.length + 1)),
      )?.[1];
    return cell ?? null;
  }
  if (item.kind === "consumable" || item.slot === "consumable") {
    return CONSUMABLE_ART_CELLS[(base ?? name).toLowerCase()] ?? null;
  }
  if (item.kind === "material" || item.slot === "material") {
    const cells: Record<string, ItemArtCell> = {
      "bone dust": { sheet: "materials", row: 0, column: 0 },
      "slime gel": { sheet: "materials", row: 0, column: 1 },
      "bat wing": { sheet: "materials", row: 0, column: 2 },
      "goblin tooth": { sheet: "materials", row: 0, column: 3 },
      "wolf fang": { sheet: "materials", row: 1, column: 0 },
      "boar tusk": { sheet: "materials", row: 1, column: 1 },
      "wisp essence": { sheet: "materials", row: 1, column: 2 },
      "ogre hide": { sheet: "materials", row: 1, column: 3 },
    };
    const directCell = cells[base ?? name];
    const materialName = Object.keys(cells).find((candidate) => name.endsWith(candidate));
    return directCell ?? (materialName ? cells[materialName]! : null);
  }
  const accessoryCells: Record<string, ItemArtCell> = {
    "bone charm": { sheet: "accessories", row: 0, column: 0 },
    "soul locket": { sheet: "accessories", row: 0, column: 1 },
    "moss pendant": { sheet: "accessories", row: 0, column: 2 },
    "sunfire amulet": { sheet: "accessories", row: 0, column: 3 },
    "tarnished band": { sheet: "accessories", row: 1, column: 0 },
    "grave signet": { sheet: "accessories", row: 1, column: 1 },
    "thorn ring": { sheet: "accessories", row: 1, column: 2 },
    "storm loop": { sheet: "accessories", row: 1, column: 3 },
    "worn boots": { sheet: "accessories", row: 2, column: 0 },
    "crypt treads": { sheet: "accessories", row: 2, column: 1 },
    "trail boots": { sheet: "accessories", row: 2, column: 2 },
    "windrunner boots": { sheet: "accessories", row: 2, column: 3 },
  };
  const accessoryName = (base ?? name).toLowerCase();
  if (item.classId && (item.slot === "ring" || item.slot === "amulet")) {
    const key = `${item.classId}:${accessoryName}`;
    const classExtra = CLASS_EXTRA_ART_CELLS[key] ??
      Object.entries(CLASS_EXTRA_ART_CELLS).find(
        ([entry]) => entry.startsWith(`${item.classId}:`) && name.endsWith(entry.slice(item.classId!.length + 1)),
      )?.[1];
    if (classExtra) return classExtra;
  }
  const matchingAccessory = Object.keys(accessoryCells).find(
    (candidate) => accessoryName === candidate || name.endsWith(candidate),
  );
  if (matchingAccessory) return accessoryCells[matchingAccessory]!;
  if (item.slot === "weapon" && (base === "iron sword" || item.name.toLowerCase() === "iron sword")) {
    return { sheet: "iron-sword", row: 0, column: 0 };
  }
  // Keep the separately drawn pointed starter hat; no matching cell was uploaded.
  if (base === "apprentice hat" || item.name.toLowerCase() === "apprentice hat") {
    return null;
  }
  const armorIcon = getArmorItemIconSheet(item);
  if (armorIcon) return { sheet: armorIcon, row: 0, column: 0 };
  const rangerHelmetAlias =
    item.classId === "ranger" && item.slot === "helmet"
      ? RANGER_HELMET_ART_ALIASES[base ?? name]
      : undefined;
  if (rangerHelmetAlias) {
    return catalog.find((entry) =>
      entry.classId === "ranger" &&
      entry.slot === "helmet" &&
      entry.base === rangerHelmetAlias,
    )?.cell ?? null;
  }
  if (
    item.classId === "warrior" &&
    item.slot === "helmet" &&
    (name === "cloth hood" || name === "chain coif")
  ) {
    return catalog.find((entry) =>
      entry.classId === "warrior" &&
      entry.slot === "helmet" &&
      entry.base === "hood" &&
      entry.cell.sheet === "warrior-crypt",
    )?.cell ?? null;
  }
  if (item.classId === "warrior") {
    if (item.slot === "helmet" && name === "squire's helm") {
      return { sheet: "warrior-recruit", row: 0, column: 0 };
    }
    if (item.slot === "armor" && name === "squire's plate") {
      return { sheet: "warrior-recruit", row: 0, column: 1 };
    }
    if (item.slot === "weapon" && name === "short sword") {
      return { sheet: "warrior-recruit", row: 1, column: 2 };
    }
  }
  const matches = catalog.filter((entry) =>
    entry.slot === item.slot && (base
      ? entry.base === base
      : name === entry.base || name.endsWith(` ${entry.base}`)),
  );
  // e.g. "Fur Hood" must win over the shorter legacy-name suffix "Hood".
  matches.sort((a, b) => b.base.length - a.base.length);
  return (matches.find((entry) => entry.classId === item.classId) ?? matches[0])
    ?.cell ?? null;
}

export type PickupArtKind = "hp" | "mp" | "relic" | "gold";
export function getPickupArtCell(kind: PickupArtKind): ItemArtCell {
  return {
    sheet: "pickups",
    row: 0,
    column: { hp: 0, mp: 1, relic: 2, gold: 3 }[kind],
  };
}

type SheetEntry = {
  image: HTMLImageElement;
  ready: Promise<boolean>;
  loaded: boolean;
};
const sheets = new Map<string, SheetEntry>();
let revision = 0;

/** Include this in derived icon-cache keys so loading a sheet replaces fallback art. */
export function getItemArtRevision(): number {
  return revision;
}

function getSheet(sheet: string): SheetEntry | null {
  if (typeof Image === "undefined") return null;
  const existing = sheets.get(sheet);
  if (existing) return existing;
  const image = new Image();
  let settle!: (loaded: boolean) => void;
  const ready = new Promise<boolean>((resolve) => { settle = resolve; });
  const entry = { image, ready, loaded: false };
  sheets.set(sheet, entry);
  image.onload = () => {
    entry.loaded = image.naturalWidth > 0 && image.naturalHeight > 0;
    if (entry.loaded) revision += 1;
    settle(entry.loaded);
  };
  image.onerror = () => settle(false);
  image.src = `${import.meta.env?.BASE_URL ?? "/"}items/${sheet}.png`;
  return entry;
}

export function whenItemArtReady(item: ArtItem): Promise<boolean> {
  const cell = getItemArtCell(item);
  return (cell && getSheet(cell.sheet)?.ready) || Promise.resolve(false);
}

export function hasItemSheetArt(item: ArtItem): boolean {
  const cell = getItemArtCell(item);
  return !!cell && !!getSheet(cell.sheet)?.loaded;
}

function drawCell(
  ctx: CanvasRenderingContext2D,
  cell: ItemArtCell,
  x: number,
  y: number,
  width: number,
  height: number,
): boolean {
  const entry = getSheet(cell.sheet);
  if (!entry?.loaded) return false;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(
    entry.image,
    cell.column * ITEM_ART_CELL_SIZE,
    cell.row * ITEM_ART_CELL_SIZE,
    ITEM_ART_CELL_SIZE,
    ITEM_ART_CELL_SIZE,
    x, y, width, height,
  );
  ctx.restore();
  return true;
}

export function drawItemSheetArt(
  ctx: CanvasRenderingContext2D,
  item: ArtItem,
  x: number,
  y: number,
  size: number,
): boolean {
  const cell = getItemArtCell(item);
  return !!cell && drawCell(ctx, cell, x, y, size, size);
}

export function drawPickupArt(
  ctx: CanvasRenderingContext2D,
  kind: PickupArtKind,
  x: number,
  y: number,
  size = 16,
): boolean {
  return drawCell(ctx, getPickupArtCell(kind), x, y, size, size);
}
