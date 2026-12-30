import { useEffect, useState } from "react";
import { whenRangerLayersReady } from "./rangerSprites";
import type { SpriteItem } from "./types";
type Gear = { weapon?: SpriteItem | null; armor?: SpriteItem | null; helmet?: SpriteItem | null };
type Save = Gear & { classId?: string; classChosen?: boolean };
export function useRangerRenderReadiness(
  state: { classChosen?: boolean; hero?: { classId?: string; equip?: Gear } } | null,
  readSave: () => Save | null,
) {
  const [saved] = useState(readSave);
  const enabled = state ? state.classChosen && state.hero?.classId === "ranger" :
    saved?.classId === "ranger" && saved.classChosen !== false;
  const gear = state?.hero?.equip ?? saved ?? {};
  const key = enabled ? JSON.stringify([gear.weapon, gear.armor, gear.helmet].map((item) =>
    [item?.slot, item?.base, item?.name, item?.rarity])) : "";
  const [loaded, setLoaded] = useState<string | null>(null);
  const [error, setError] = useState<{ key: string; message: string } | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    void whenRangerLayersReady(gear).then(() => {
      if (active) setLoaded(key);
    }).catch((cause: unknown) => {
      if (active) setError({ key, message: cause instanceof Error ? cause.message : "Unable to load Ranger art." });
    });
    return () => { active = false; };
  }, [key, enabled]);
  return { ready: !enabled || loaded === key, error: error?.key === key ? error.message : null };
}
