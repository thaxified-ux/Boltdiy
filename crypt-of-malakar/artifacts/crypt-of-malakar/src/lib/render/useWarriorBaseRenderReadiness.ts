import { useEffect, useState } from "react";
import type { SpriteItem } from "./types";
import { whenWarriorHeroLayersReady } from "./warriorSprites";
import { whenBaseHeroHairReady } from "./baseHeroSprites";

type SavedHeroArt = {
  classId?: string;
  classChosen?: boolean;
  armor?: SpriteItem | null;
  helmet?: SpriteItem | null;
};
type RenderState = {
  classChosen?: boolean;
  hero?: {
    classId?: string;
    equip?: { armor?: SpriteItem | null; helmet?: SpriteItem | null };
  };
} | null;

// This gate only owns Warrior/base art. Chosen Ranger/Arcanist renders bypass it.
export function useWarriorBaseRenderReadiness(
  state: RenderState,
  readBootSave: () => SavedHeroArt | null,
) {
  const [bootSave] = useState(readBootSave);
  const kind = !state ? "boot" : !state.classChosen ? "base" :
    state.hero?.classId === "warrior" ? "warrior" : "other";
  const armor = kind === "boot"
    ? bootSave?.classId === "warrior" && bootSave.classChosen !== false ? bootSave.armor : null
    : kind === "warrior" ? state?.hero?.equip?.armor : null;
  const helmet = kind === "boot"
    ? bootSave?.classId === "warrior" && bootSave.classChosen !== false ? bootSave.helmet : null
    : kind === "warrior" ? state?.hero?.equip?.helmet : null;
  const key = JSON.stringify([kind, armor?.slot, armor?.base, armor?.name, armor?.rarity,
    helmet?.slot, helmet?.base, helmet?.name, helmet?.rarity]);
  const [readyKey, setReadyKey] = useState("");
  const [failure, setFailure] = useState<{ key: string; message: string } | null>(null);

  useEffect(() => {
    if (kind === "other") return;
    let active = true;
    void Promise.all([
      whenWarriorHeroLayersReady(armor, helmet),
      ...(["idle", "walk", "hurt", "death"] as const).map(whenBaseHeroHairReady),
    ]).then(([, ...baseHair]) => {
      if (baseHair.some((sheet) => !sheet)) throw new Error("Unable to load base hero art. Reload to retry.");
      if (active) setReadyKey(key);
    }).catch((error: unknown) => {
      if (active) setFailure({
        key,
        message: error instanceof Error ? error.message : "Unable to load hero art. Reload to retry.",
      });
    });
    return () => { active = false; };
  }, [key]);

  return {
    ready: kind === "other" || readyKey === key,
    error: failure?.key === key ? failure.message : null,
  };
}
