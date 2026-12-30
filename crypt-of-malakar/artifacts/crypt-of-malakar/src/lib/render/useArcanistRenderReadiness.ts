import { useEffect, useState } from "react";
import {
  preloadArcanistCoreArt,
  whenArcanistHeroLayersReady,
} from "./arcanistSprites";
import type { SpriteItem } from "./types";

type Gear = {
  weapon?: SpriteItem | null;
  armor?: SpriteItem | null;
  helmet?: SpriteItem | null;
};
type Save = Gear & { classId?: string; classChosen?: boolean };

export function useArcanistRenderReadiness(
  state: { classChosen?: boolean; hero?: { classId?: string; equip?: Gear } } | null,
  readSave: () => Save | null,
) {
  const [saved] = useState(readSave);
  const enabled = state
    ? state.classChosen && state.hero?.classId === "arcanist"
    : saved?.classId === "arcanist" && saved.classChosen !== false;
  const gear = state?.hero?.equip ?? saved ?? {};
  const key = enabled
    ? JSON.stringify([gear.weapon, gear.armor, gear.helmet].map((item) =>
        [item?.slot, item?.base, item?.name, item?.rarity],
      ))
    : "";
  const [loaded, setLoaded] = useState<string | null>(null);
  const [error, setError] = useState<{ key: string; message: string } | null>(null);

  useEffect(() => {
    let active = true;
    if (!enabled) {
      void preloadArcanistCoreArt().catch(() => {});
      return () => { active = false; };
    }
    void whenArcanistHeroLayersReady(gear.weapon, gear.armor, gear.helmet)
      .then(() => {
        if (active) setLoaded(key);
      })
      .catch((cause: unknown) => {
        if (active) {
          setError({
            key,
            message: cause instanceof Error ? cause.message : "Unable to load Arcanist art.",
          });
        }
      });
    return () => { active = false; };
  }, [enabled, key]);

  return {
    ready: !enabled || loaded === key,
    error: error?.key === key ? error.message : null,
  };
}
