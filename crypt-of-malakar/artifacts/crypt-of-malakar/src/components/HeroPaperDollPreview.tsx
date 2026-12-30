import { useEffect, useRef, useState } from "react";
import type { PlayerClassId } from "@/lib/playerClasses";
import { PLAYER_CLASSES } from "@/lib/playerClasses";
import {
  getCharacterSpriteSheet,
} from "@/lib/render/characterSprites";
import {
  drawHeroPaperDoll,
  getArmorLayerLook,
  getHelmetLayerLook,
  isAnimatedArmorLayer,
  getHeroLayerSheet,
  whenHeroArmorAnimationReady,
  whenHeroLayerReady,
} from "@/lib/render/heroPaperDoll";
import {
  getHeroAnimationSheet,
  whenHeroAnimationReady,
} from "@/lib/render/heroAnimations";
import {
  drawWarriorHeroLayers,
  whenWarriorHeroLayersReady,
} from "@/lib/render/warriorSprites";
import { drawRangerHeroLayers, whenRangerLayersReady } from "@/lib/render/rangerSprites";
import {
  drawArcanistHeroLayers,
  whenArcanistIdlePreviewReady,
} from "@/lib/render/arcanistSprites";

export function HeroPaperDollPreview({
  classId,
}: {
  classId: PlayerClassId;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [layersReady, setLayersReady] = useState(false);
  const [arcanistArtReady, setArcanistArtReady] = useState(false);
  const playerClass = PLAYER_CLASSES[classId];
  const armorBase = playerClass.gear.crypt.armor[0];
  const helmetBase = classId === "warrior"
    ? undefined
    : classId === "arcanist"
      ? "Apprentice Hat"
      : playerClass.gear.crypt.helmet[0];
  const armorLook = getArmorLayerLook(armorBase);
  const helmetLook = getHelmetLayerLook(helmetBase);
  // The class previews have no equipped weapon; Warrior uses its swordless body.
  const animationStyle = classId === "warrior" ? "warrior" : "unarmed";

  useEffect(() => {
    let active = true;
    setLayersReady(false);
    setArcanistArtReady(false);
    if (classId === "ranger") {
      void whenRangerLayersReady({
        armor: { slot: "armor", name: armorBase, base: armorBase, rarity: "common" },
        helmet: helmetBase ? { slot: "helmet", name: helmetBase, base: helmetBase, rarity: "common" } : null,
      }).then(() => { if (active) setLayersReady(true); }).catch(() => { if (active) setLayersReady(false); });
      return () => { active = false; };
    }
    const loadGenericPreview = () => Promise.all([
        whenHeroLayerReady("body"),
        whenHeroAnimationReady(animationStyle, "idle"),
        whenHeroLayerReady(armorLook),
        ...(classId === "warrior"
          ? [
              whenWarriorHeroLayersReady(
                { slot: "armor", name: armorBase, base: armorBase, rarity: "common" },
                null,
                "idle",
              ).catch(() => null),
            ]
          : isAnimatedArmorLayer(armorLook)
          ? [
              whenHeroArmorAnimationReady(
                armorLook,
                "idle",
                "unarmed",
              ),
            ]
          : []),
        ...(classId !== "arcanist" && helmetLook
          ? [whenHeroLayerReady(helmetLook)]
          : []),
      ]).then(([body, idle]) => Boolean(body || idle));
    if (classId === "arcanist") {
      const arcanistArmor = {
        slot: "armor" as const,
        name: armorBase,
        base: armorBase,
        rarity: "common" as const,
      };
      const arcanistHelmet = helmetBase
        ? {
            slot: "helmet" as const,
            name: helmetBase,
            base: helmetBase,
            rarity: "common" as const,
          }
        : null;
      void whenArcanistIdlePreviewReady(arcanistArmor, arcanistHelmet)
        .catch(() => false)
        .then((arcanistReady) => {
          if (!active) return;
          setArcanistArtReady(arcanistReady);
          if (arcanistReady) {
            setLayersReady(true);
            return;
          }
          void loadGenericPreview().then((fallbackReady) => {
            if (active) setLayersReady(fallbackReady);
          });
        });
    } else {
      void loadGenericPreview().then((ready) => {
        if (active) setLayersReady(ready);
      });
    }
    return () => {
      active = false;
    };
  }, [animationStyle, armorLook, classId, helmetLook]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (
      !layersReady ||
      !canvas ||
      !ctx ||
      (classId !== "ranger" && classId !== "arcanist" && !getHeroLayerSheet("body"))
    ) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (classId === "ranger") {
      drawRangerHeroLayers(ctx, {
        classId, classChosen: true, direction: "down", animation: "idle", frame: 0,
        feetX: canvas.width / 2, feetY: canvas.height, height: canvas.height,
        armor: { slot: "armor", name: armorBase, base: armorBase, rarity: "common" },
        helmet: helmetBase ? { slot: "helmet", name: helmetBase, base: helmetBase, rarity: "common" } : null,
      });
      return;
    }
    if (classId === "arcanist" && arcanistArtReady) {
      const drawn = drawArcanistHeroLayers(ctx, {
        classId,
        direction: "down",
        animation: "idle",
        frame: 0,
        feetX: canvas.width / 2,
        feetY: canvas.height,
        height: canvas.height,
        armor: { slot: "armor", name: armorBase, base: armorBase, rarity: "common" },
        helmet: helmetBase
          ? { slot: "helmet", name: helmetBase, base: helmetBase, rarity: "common" }
          : null,
      });
      if (drawn) return;
    }
    const bodySheet = getHeroAnimationSheet(animationStyle, "idle");
    const drawInput = {
        classId,
        direction: "down",
        frame: bodySheet ? 0 : 1,
        frameCount: 12,
        fallbackFrame: 1,
        equipmentFrame: 1,
        animation: "idle",
        bodySheet,
        feetX: canvas.width / 2,
        feetY: canvas.height,
        height: canvas.height,
        armor: { slot: "armor", name: armorBase, base: armorBase, rarity: "common" },
        helmet: helmetBase
          ? {
              slot: "helmet" as const,
              name: helmetBase,
              base: helmetBase,
              rarity: "common" as const,
            }
          : null,
        options: { imageSmoothing: false },
      } as const;
    if (
      classId !== "warrior" ||
      !drawWarriorHeroLayers(ctx, {
        classId,
        direction: "down",
        frame: 0,
        frameCount: 12,
        animation: "idle",
        skillElapsed: 0,
        feetX: canvas.width / 2,
        feetY: canvas.height,
        height: canvas.height,
        bodySheet,
        weapon: null,
        armor: drawInput.armor,
        helmet: drawInput.helmet,
      })
    ) {
      drawHeroPaperDoll(ctx, getCharacterSpriteSheet(), drawInput);
    }
  }, [
    armorBase,
    classId,
    helmetBase,
    layersReady,
    animationStyle,
    arcanistArtReady,
  ]);

  return (
    <span
      className="flex h-7 w-7 shrink-0 items-center justify-center border border-current font-pixel text-[11px]"
      aria-hidden="true"
      style={{ color: playerClass.color }}
    >
      {layersReady ? (
        <canvas
          ref={canvasRef}
          width={128}
          height={128}
          className="h-full w-full [image-rendering:pixelated]"
        />
      ) : (
        playerClass.name[0]
      )}
    </span>
  );
}
