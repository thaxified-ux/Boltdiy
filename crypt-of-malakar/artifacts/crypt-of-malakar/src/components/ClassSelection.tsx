import { useLayoutEffect, useRef } from "react";
import {
  PLAYER_CLASSES,
  PLAYER_CLASS_IDS,
  type PlayerClassId,
} from "@/lib/playerClasses";
import { HeroPaperDollPreview } from "./HeroPaperDollPreview";

export function ClassSelection({
  onChoose,
  onCancel,
  selectedClassId,
}: {
  onChoose: (classId: PlayerClassId) => void;
  onCancel: () => void;
  selectedClassId: PlayerClassId;
}) {
  const classButtonRefs = useRef<Partial<Record<PlayerClassId, HTMLButtonElement>>>({});
  const scrollRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, []);

  useLayoutEffect(() => {
    classButtonRefs.current[selectedClassId]?.focus({ preventScroll: true });
  }, [selectedClassId]);

  return (
    <div className="class-picker absolute inset-0 z-[120] flex items-center justify-center bg-black/95 p-2">
      <div ref={scrollRef} className="class-picker-scroll gba-panel w-full border-2 border-[color:var(--color-gold)] bg-[#21130d] p-2">
        <div className="mb-2 text-center font-pixel text-[9px] text-[color:var(--color-gold)]">
          CHOOSE YOUR CLASS
        </div>
        <div className="flex flex-col gap-1">
          {PLAYER_CLASS_IDS.map((id) => {
            const playerClass = PLAYER_CLASSES[id];
            return (
              <button
                key={id}
                ref={(node) => {
                  if (node) classButtonRefs.current[id] = node;
                  else delete classButtonRefs.current[id];
                }}
                type="button"
                onClick={() => onChoose(id)}
                aria-label={`Start as ${playerClass.name}. ${playerClass.description}`}
                aria-pressed={selectedClassId === id}
                data-testid={`class-option-${id}`}
                tabIndex={selectedClassId === id ? 0 : -1}
                className={`gba-panel flex min-h-[41px] items-center gap-2 border bg-[#2b1a10] px-2 py-1 text-left active:translate-y-[1px] ${selectedClassId === id ? "ring-1 ring-[color:var(--color-gold)]" : ""}`}
                style={{ borderColor: playerClass.color }}
              >
                <HeroPaperDollPreview classId={id} />
                <span className="min-w-0 flex-1">
                  <span
                    className="block font-pixel text-[7px] leading-tight"
                    style={{ color: playerClass.color }}
                  >
                    {playerClass.name} <span className="text-[color:var(--color-muted-foreground)]">— {playerClass.subtitle}</span>
                  </span>
                  <span className="mt-[2px] block font-display text-[10px] leading-tight text-[color:var(--color-bone)]">
                    {playerClass.description} {playerClass.start.hp} HP · {playerClass.start.mp} MP · ATK {playerClass.start.attack}
                  </span>
                  <span className="mt-[2px] block font-pixel text-[5px] leading-tight text-[color:var(--color-muted-foreground)]">
                    1 FREE SKILL POINT AT LEVEL 1
                  </span>
                </span>
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="mt-2 w-full border border-[color:var(--color-uiBorder,#8a6238)] bg-[#30251b] py-1 font-pixel text-[7px] text-[color:var(--color-bone)]"
        >
          BACK
        </button>
      </div>
    </div>
  );
}

export default ClassSelection;
