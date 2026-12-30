import {
  PLAYER_CLASSES,
  availableSkillChoices,
  rankedSkillStats,
  skillRank,
  type PlayerClassId,
  type SkillRanks,
} from "@/lib/playerClasses";
import { getSkillIconUrl } from "@/lib/skillIcons";

export function SkillChoiceModal({
  classId,
  ranks,
  choicesLeft,
  onChoose,
  onClose,
}: {
  classId: PlayerClassId;
  ranks: SkillRanks;
  choicesLeft: number;
  onChoose: (skillId: string) => void;
  onClose: () => void;
}) {
  const playerClass = PLAYER_CLASSES[classId];
  const choices = availableSkillChoices(classId, ranks);

  return (
    <div
      className="absolute inset-0 z-[115] flex flex-col items-center justify-center gap-2 rounded-sm bg-black/95 p-2 select-none"
      onClick={(event) => event.stopPropagation()}
      role="dialog"
      aria-modal="true"
      aria-label={`Choose a ${playerClass.name} skill`}
      data-testid="skill-choice-modal"
    >
      <div className="text-center">
        <div className="font-pixel text-[9px] text-[color:var(--color-gold)] text-shadow-crypt">
          LEVEL UP — CHOOSE A SKILL
        </div>
        <div className="mt-1 font-display text-[11px] text-[color:var(--color-muted-foreground)]">
          {playerClass.name} · {choicesLeft} skill choice{choicesLeft === 1 ? "" : "s"} remaining
        </div>
        <div className="mt-1 font-pixel text-[6px] text-[color:var(--color-bone)]">
          REOPEN FROM SKILLS OR THE BLACKSMITH
        </div>
      </div>
      <div className="flex w-full max-w-[360px] flex-col gap-1">
        {choices.map(({ skillId, nextRank }) => {
          const skill = playerClass.skills.find((candidate) => candidate.id === skillId);
          if (!skill) return null;
          const currentRank = skillRank(ranks, skillId);
          const stats = rankedSkillStats(skill, nextRank);
          return (
            <button
              key={skillId}
              type="button"
              onClick={() => onChoose(skillId)}
              aria-label={`${currentRank === 0 ? "Unlock" : "Improve"} ${skill.name} to rank ${nextRank}. ${skill.description}`}
              className="gba-panel border-2 bg-[#21130d] px-2 py-1 text-left active:translate-y-[1px]"
              style={{ borderColor: skill.color }}
              data-testid={`skill-choice-${skillId}`}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-2">
                  <img
                    src={getSkillIconUrl(skillId, classId)}
                    width={32}
                    height={32}
                    alt=""
                    draggable={false}
                    style={{
                      width: "6cqw",
                      height: "6cqw",
                      flex: "0 0 6cqw",
                      imageRendering: "pixelated",
                      filter: currentRank === 0 ? "grayscale(1)" : "none",
                      opacity: currentRank === 0 ? 0.35 : 1,
                    }}
                    data-testid={`skill-choice-icon-${skillId}`}
                  />
                  <span
                    className="min-w-0 font-pixel text-[7px] leading-tight"
                    style={{ color: skill.color }}
                  >
                    {skill.name}
                  </span>
                </span>
                <span className="shrink-0 font-pixel text-[6px] text-[color:var(--color-gold)]">
                  {currentRank === 0 ? "UNLOCK" : `RANK ${currentRank} → ${nextRank}`}
                </span>
              </span>
              <span className="mt-[2px] block font-display text-[10px] leading-tight text-[color:var(--color-bone)]">
                {skill.description}
              </span>
              <span className="mt-[2px] block font-pixel text-[5px] leading-tight text-[color:var(--color-muted-foreground)]">
                {stats.mp} MP · {stats.cooldown.toFixed(1)}s cooldown
              </span>
            </button>
          );
        })}
        {choices.length === 0 && (
          <div className="gba-panel p-2 text-center font-display text-[11px] text-[color:var(--color-bone)]">
            ALL CLASS SKILLS ARE MAXED
          </div>
        )}
      </div>
      <button
        type="button"
        onClick={onClose}
        className="gba-panel border border-[#b18a43] bg-[#302315] px-3 py-1 font-pixel text-[7px] text-[color:var(--color-bone)]"
        aria-label="Choose later"
      >
        CHOOSE LATER
      </button>
    </div>
  );
}

export default SkillChoiceModal;
