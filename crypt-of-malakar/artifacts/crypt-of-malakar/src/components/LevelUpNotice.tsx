/**
 * Stays up after a level until the points are spent or it is dismissed. Play
 * continues underneath, so it never interrupts a fight.
 */
export function LevelUpNotice({
  level,
  statPoints,
  skillPoints,
  perkPoints,
  onOpenStats,
  onOpenSkills,
  onOpenPerks,
  onDismiss,
}: {
  level: number;
  statPoints: number;
  skillPoints: number;
  perkPoints: number;
  onOpenStats: () => void;
  onOpenSkills: () => void;
  onOpenPerks: () => void;
  onDismiss: () => void;
}) {
  const choices = [
    { id: "stats", label: "STATS", points: statPoints, open: onOpenStats },
    { id: "skills", label: "SKILL", points: skillPoints, open: onOpenSkills },
    { id: "perks", label: "PERK", points: perkPoints, open: onOpenPerks },
  ].filter((choice) => choice.points > 0);
  if (choices.length === 0) return null;
  return (
    <section
      className="level-up-notice"
      aria-label={`Level ${level} reached`}
      data-testid="level-up-notice"
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
    >
      <strong role="status">LEVEL {level}!</strong>
      {choices.map((choice) => (
        <button
          key={choice.id}
          type="button"
          onClick={choice.open}
          aria-label={`Spend ${choice.points} ${choice.label.toLowerCase()} point${choice.points === 1 ? "" : "s"}`}
          data-testid={`level-up-${choice.id}`}
        >
          {choice.label} +{choice.points}
        </button>
      ))}
      <button
        type="button"
        className="level-up-dismiss"
        onClick={onDismiss}
        aria-label="Dismiss level up"
        data-testid="level-up-dismiss"
      >
        X
      </button>
    </section>
  );
}
