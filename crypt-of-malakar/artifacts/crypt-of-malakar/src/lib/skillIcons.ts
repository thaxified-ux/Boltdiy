import type { PlayerClassId } from "./playerClasses";

const SKILL_ICON_FILES = {
  whirlwind: "icon-skill-whirlwind.png",
  charge: "icon-skill-charge.png",
  soulNova: "icon-skill-soul-nova.png",
  piercingShot: "icon-skill-piercing-shot.png",
  evasiveRoll: "icon-skill-evasive-roll.png",
  arrowVolley: "icon-skill-arrow-volley.png",
  arcaneBolt: "icon-skill-arcane-bolt.png",
  fireball: "icon-skill-fireball.png",
  blink: "icon-skill-blink.png",
  graveWave: "icon-skill-grave-wave.png",
} as const;
const WARRIOR_SKILL_ICON_FILES: Partial<Record<keyof typeof SKILL_ICON_FILES, string>> = {
  whirlwind: "icon-skill-whirlwind-tornado.png",
  charge: "icon-skill-charge.png",
  soulNova: "icon-skill-soul-nova.png",
};
const ARCANIST_SKILL_ICON_FILES: Partial<Record<SkillIconId, string>> = {
  fireball: "icon-skill-fireball.png",
  blink: "icon-skill-blink-arcanist.png",
  graveWave: "icon-skill-grave-wave.png",
};

export type SkillIconId = keyof typeof SKILL_ICON_FILES;

export function getSkillIconUrl(
  skillId: string,
  classId?: PlayerClassId,
): string {
  const fileName = SKILL_ICON_FILES[skillId as SkillIconId];
  if (!fileName) {
    throw new Error(`Missing skill icon mapping for "${skillId}"`);
  }
  const baseUrl = import.meta.env?.BASE_URL ?? "/";
  const warriorFile = classId === "warrior"
    ? WARRIOR_SKILL_ICON_FILES[skillId as keyof typeof WARRIOR_SKILL_ICON_FILES]
    : undefined;
  if (warriorFile) return `${baseUrl}skill-icons/warrior/${warriorFile}`;
  const arcanistFile = classId === "arcanist"
    ? ARCANIST_SKILL_ICON_FILES[skillId as SkillIconId]
    : undefined;
  if (arcanistFile) return `${baseUrl}skill-icons/${arcanistFile}`;
  return `${baseUrl}skill-icons/${fileName}`;
}
