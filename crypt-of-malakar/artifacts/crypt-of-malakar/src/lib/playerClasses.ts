export type PlayerClassId = "warrior" | "ranger" | "arcanist";
export type SkillAction =
  | "spin" | "charge" | "nova" | "shot" | "volley" | "roll" | "blink"
  | "fireball" | "wave";
export type ClassGearSlot = "weapon" | "armor" | "helmet";
export type ClassLootSlot = ClassGearSlot | "boots" | "gloves";

export const BASE_PLAYER_WALK_SPEED = 62;
const LOOT_WEAPONS = ["Iron Sword"] as const;
const LOOT_ARMOR = ["Leather Vest", "Chain Mail"] as const;
const WARRIOR_LOOT_ARMOR = ["Leather Vest", "Chain Mail", "Iron Plate"] as const;
const WARRIOR_LOOT_HELMETS = [
  "Cloth Hood",
  "Leather Cap",
  "Chain Coif",
  "Iron Helm",
] as const;
const ARCANIST_CRYPT_WEAPONS = ["Ash Wand", "Crypt Scepter", "Bone Staff", "Soul Rod", "Grave Scepter", "Malakar's Staff"] as const;
const ARCANIST_CRYPT_ROBES = ["Apprentice Robe", "Ashen Wraps", "Cryptweave Robe", "Soulbound Vestment", "Gravecaller Robe", "Malakar's Mantle"] as const;
const ARCANIST_CRYPT_HEADWEAR = ["Dust Cowl", "Apprentice Hood", "Bone Circlet", "Soulseer Crown", "Gravecaller Hood", "Malakar's Crown"] as const;
const ARCANIST_WILDS_WEAPONS = ["Root Wand", "Willow Staff", "Storm Scepter", "Wildwood Rod", "Sunfire Staff", "Thornlord's Scepter"] as const;
const ARCANIST_WILDS_ROBES = ["Mossweave Robe", "Wildwood Wraps", "Stormcaller Robe", "Sunfire Vestment", "Thornweave Robe", "Worldroot Mantle"] as const;
const ARCANIST_WILDS_HEADWEAR = ["Moss Cowl", "Wildwood Hood", "Storm Circlet", "Sunfire Crown", "Thornweave Hood", "Worldroot Crown"] as const;

export type ClassSkill = {
  id: string;
  name: string;
  shortLabel: string;
  key: "Q" | "E" | "R";
  action: SkillAction;
  mp: number;
  cooldown: number;
  color: string;
  damageMultiplier: number;
  description: string;
  splashRadius?: number;
};

export type PlayerClass = {
  id: PlayerClassId;
  name: string;
  subtitle: string;
  description: string;
  color: string;
  start: { hp: number; mp: number; attack: number };
  moveMultiplier: number;
  skills: readonly ClassSkill[];
  gear: {
    crypt: Record<ClassLootSlot, readonly string[]>;
    wilds: Record<ClassLootSlot, readonly string[]>;
  };
};

export const PLAYER_CLASSES: Record<PlayerClassId, PlayerClass> = {
  warrior: {
    id: "warrior",
    name: "WARRIOR",
    subtitle: "THE FRONT LINE",
    description: "A durable close-range fighter with heavy strikes.",
    color: "#f4bd4c",
    start: { hp: 30, mp: 10, attack: 6 },
    moveMultiplier: 1,
    skills: [
      { id: "whirlwind", name: "WHIRLWIND", shortLabel: "SPIN", key: "Q", action: "spin", mp: 4, cooldown: 1.6, color: "#ffd24a", damageMultiplier: 1.2, description: "Strike nearby enemies." },
      { id: "charge", name: "CHARGE", shortLabel: "DASH", key: "E", action: "charge", mp: 5, cooldown: 2.2, color: "#8fb8ff", damageMultiplier: 1.6, description: "Rush forward and strike." },
      { id: "soulNova", name: "SOUL NOVA", shortLabel: "NOVA", key: "R", action: "nova", mp: 8, cooldown: 5, color: "#c46cff", damageMultiplier: 1.9, description: "Blast enemies around you." },
    ],
    gear: {
      crypt: {
        weapon: LOOT_WEAPONS,
        armor: WARRIOR_LOOT_ARMOR,
        helmet: WARRIOR_LOOT_HELMETS,
        boots: ["Recruit Greaves", "Gravewarden Greaves"],
        gloves: ["Recruit Gauntlets"],
      },
      wilds: {
        weapon: LOOT_WEAPONS,
        armor: WARRIOR_LOOT_ARMOR,
        helmet: WARRIOR_LOOT_HELMETS,
        boots: ["Ironbark Sabatons", "Sunforged Sabatons"],
        gloves: ["Sunforged Gauntlets"],
      },
    },
  },
  ranger: {
    id: "ranger",
    name: "RANGER",
    subtitle: "THE WILDSCOUT",
    description: "A skilled hunter who keeps danger at bow range.",
    color: "#82d77a",
    start: { hp: 26, mp: 12, attack: 5 },
    moveMultiplier: 1,
    skills: [
      { id: "piercingShot", name: "PIERCING SHOT", shortLabel: "SHOT", key: "Q", action: "shot", mp: 3, cooldown: 1.35, color: "#82d77a", damageMultiplier: 1.35, description: "Fire a fast arrow in the facing direction." },
      { id: "evasiveRoll", name: "EVASIVE ROLL", shortLabel: "ROLL", key: "E", action: "roll", mp: 4, cooldown: 2, color: "#8fb8ff", damageMultiplier: 0, description: "Roll quickly out of danger." },
      { id: "arrowVolley", name: "ARROW VOLLEY", shortLabel: "VOLLEY", key: "R", action: "volley", mp: 8, cooldown: 4.5, color: "#b4e58b", damageMultiplier: 0.8, description: "Loose a spread of arrows ahead." },
    ],
    gear: {
      crypt: {
        weapon: ["Worn Shortbow", "Crypt Longbow", "Bone Recurve", "Hunter's Bow", "Gravepiercer", "Nightstalker Bow"],
        armor: ["Scout Leathers", "Worn Hide", "Boneweave Tunic", "Night Hunter Coat", "Crypt Stalker Vest", "Gravewarden Leathers"],
        helmet: ["Scout Hood", "Hunter Hood", "Stalker Cowl", "Warden Hood"],
        boots: ["Scout Boots", "Shadowstalker Boots"],
        gloves: ["Scout Bracers"],
      },
      wilds: {
        weapon: ["Willow Bow", "Wild Longbow", "Briar Recurve", "Stormstring Bow", "Sunpiercer", "Worldroot Bow"],
        armor: ["Trail Leathers", "Moss Hide", "Ranger Coat", "Thornstalker Vest", "Stormcloak", "Worldroot Leathers"],
        helmet: ["Scout Hood", "Hunter Hood", "Stalker Cowl", "Warden Hood"],
        boots: ["Thornstep Boots", "Hawkfeather Boots"],
        gloves: ["Thornstep Bracers"],
      },
    },
  },
  arcanist: {
    id: "arcanist",
    name: "ARCANIST",
    subtitle: "THE RELIC KEEPER",
    description: "A fragile spellcaster with deep mana and potent bursts.",
    color: "#c58cff",
    start: { hp: 23, mp: 16, attack: 5 },
    moveMultiplier: 1,
    skills: [
      { id: "fireball", name: "FIREBALL", shortLabel: "FIRE", key: "Q", action: "fireball", mp: 5, cooldown: 1.5, color: "#ff8a2a", damageMultiplier: 1.4, splashRadius: 22.4, description: "Cast a homing fireball that burns nearby enemies." },
      { id: "blink", name: "BLINK", shortLabel: "BLINK", key: "E", action: "blink", mp: 6, cooldown: 3.2, color: "#8fb8ff", damageMultiplier: 0, description: "Phase forward through danger." },
      { id: "graveWave", name: "GRAVE WAVE", shortLabel: "WAVE", key: "R", action: "wave", mp: 10, cooldown: 6, color: "#c9b8ff", damageMultiplier: 2.2, description: "Send a staggered wave of grave spikes forward, slowing enemies." },
    ],
    gear: {
      crypt: {
        weapon: ARCANIST_CRYPT_WEAPONS,
        armor: ARCANIST_CRYPT_ROBES,
        helmet: ARCANIST_CRYPT_HEADWEAR,
        boots: ["Apprentice Slippers", "Tombweaver Slippers"],
        gloves: ["Apprentice Wraps"],
      },
      wilds: {
        weapon: ARCANIST_WILDS_WEAPONS,
        armor: ARCANIST_WILDS_ROBES,
        helmet: ARCANIST_WILDS_HEADWEAR,
        boots: ["Mossweave Slippers", "Starwalker Slippers"],
        gloves: ["Starwalker Wraps"],
      },
    },
  },
};

export const PLAYER_CLASS_IDS = Object.keys(PLAYER_CLASSES) as PlayerClassId[];

export function getPlayerClass(value: unknown): PlayerClass {
  return PLAYER_CLASSES[
    value === "ranger" || value === "arcanist" ? value : "warrior"
  ];
}

export function classGearBase(
  classId: PlayerClassId,
  wilds: boolean,
  slot: ClassLootSlot,
  tier: number,
): string | undefined {
  const bases = PLAYER_CLASSES[classId].gear[wilds ? "wilds" : "crypt"][slot];
  if (bases.length === 0) return undefined;
  const safeTier = Number.isFinite(tier) ? Math.floor(tier) : 0;
  return bases[Math.max(0, Math.min(bases.length - 1, safeTier))];
}

export type SkillRanks = Record<string, number>;
export type SkillChoice = { skillId: string; nextRank: number };

export function migrateArcanistSkillRanks(ranks: SkillRanks | null | undefined): SkillRanks {
  const migrated = { ...(ranks ?? {}) };
  if (migrated.fireball == null && migrated.arcaneBolt != null) {
    migrated.fireball = migrated.arcaneBolt;
  } else if (migrated.arcaneBolt != null) {
    migrated.fireball = Math.max(migrated.fireball ?? 0, migrated.arcaneBolt);
  }
  if (migrated.graveWave == null && migrated.soulNova != null) {
    migrated.graveWave = migrated.soulNova;
  } else if (migrated.soulNova != null) {
    migrated.graveWave = Math.max(migrated.graveWave ?? 0, migrated.soulNova);
  }
  delete migrated.arcaneBolt;
  delete migrated.soulNova;
  return migrated;
}

export function skillRank(ranks: SkillRanks | null | undefined, skillId: string) {
  return Math.max(0, Math.min(3, Math.floor(ranks?.[skillId] ?? 0)));
}

export function availableSkillChoices(
  classId: PlayerClassId,
  ranks: SkillRanks | null | undefined,
): SkillChoice[] {
  return PLAYER_CLASSES[classId].skills.flatMap((skill) => {
    const rank = skillRank(ranks, skill.id);
    return rank < 3 ? [{ skillId: skill.id, nextRank: rank + 1 }] : [];
  });
}

export function remainingSkillChoiceCapacity(
  classId: PlayerClassId,
  ranks: SkillRanks | null | undefined,
): number {
  return PLAYER_CLASSES[classId].skills.reduce(
    (remaining, skill) => remaining + Math.max(0, 3 - skillRank(ranks, skill.id)),
    0,
  );
}

/**
 * Recover skill choices missing from older or interrupted saves. Each level
 * above one grants one choice; applied ranks and any saved pending choices are
 * preserved, within the class's remaining rank capacity.
 */
export function restorePendingSkillChoices(
  classId: PlayerClassId,
  ranks: SkillRanks | null | undefined,
  heroLevel: number,
  savedPending: number | null | undefined,
): number {
  const spent = PLAYER_CLASSES[classId].skills.reduce(
    (total, skill) => total + skillRank(ranks, skill.id),
    0,
  );
  const safeLevel = Number.isFinite(heroLevel) ? Math.floor(heroLevel) : 1;
  const earned = Math.max(0, safeLevel - 1);
  const recoverable = Math.max(0, earned - spent);
  const pending = Math.max(
    recoverable,
    Number.isFinite(savedPending) ? Math.max(0, Math.floor(savedPending!)) : 0,
  );
  return Math.min(remainingSkillChoiceCapacity(classId, ranks), pending);
}

export function applySkillChoice(
  classId: PlayerClassId,
  ranks: SkillRanks | null | undefined,
  choice: SkillChoice,
): SkillRanks | null {
  const skill = PLAYER_CLASSES[classId].skills.find((candidate) => candidate.id === choice.skillId);
  if (!skill) return null;
  const currentRank = skillRank(ranks, skill.id);
  if (currentRank >= 3 || choice.nextRank !== currentRank + 1) return null;
  return { ...(ranks ?? {}), [skill.id]: currentRank + 1 };
}

export function legacyWarriorSkillRanks(): SkillRanks {
  return Object.fromEntries(PLAYER_CLASSES.warrior.skills.map((skill) => [skill.id, 1]));
}

export function rankedSkillStats(skill: ClassSkill, rank: number) {
  const safeRank = Math.max(1, Math.min(3, Math.floor(rank)));
  const upgrade = safeRank - 1;
  return {
    mp: Math.max(1, skill.mp - upgrade),
    cooldown: Math.max(0.65, skill.cooldown * (1 - upgrade * 0.08)),
    damageMultiplier: skill.damageMultiplier * (1 + upgrade * 0.25),
    splashRadius: skill.splashRadius === undefined
      ? undefined
      : skill.splashRadius + upgrade * 4,
  };
}
