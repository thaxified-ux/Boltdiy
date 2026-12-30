import { useLayoutEffect, useRef, useState } from "react";
import {
  getPlayerClass,
  availableSkillChoices,
  skillRank,
  rankedSkillStats,
  type PlayerClassId,
  type SkillRanks,
} from "@/lib/playerClasses";
import { getSkillIconUrl } from "@/lib/skillIcons";
import { formatVt323Text } from "@/lib/render/uiText";
import { PixelText } from "./PixelText";

function getSingleLineSkillDescription(text: string) {
  const normalized = formatVt323Text(text.trim().toUpperCase());
  return normalized === "BLAST ENEMIES AROUND YOU."
    ? "BLAST ENEMIES NEARBY."
    : normalized;
}

export function HeroSkillsPanel({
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
  const playerClass = getPlayerClass(classId);
  const skills = playerClass.skills;
  const available = availableSkillChoices(classId, ranks);
  const skillsScrollRef = useRef<HTMLDivElement>(null);
  const [scrollThumb, setScrollThumb] = useState<{ visible: boolean; top: number; height: number }>({
    visible: false,
    top: 0,
    height: 100,
  });

  useLayoutEffect(() => {
    const node = skillsScrollRef.current;
    if (!node) return;
    const updateThumb = () => {
      const maxScroll = node.scrollHeight - node.clientHeight;
      if (maxScroll <= 1) {
        setScrollThumb((current) => current.visible
          ? { ...current, visible: false }
          : current);
        return;
      }
      const height = Math.max(18, Math.min(100, (node.clientHeight / node.scrollHeight) * 100));
      const travel = 100 - height;
      setScrollThumb({
        visible: true,
        top: (node.scrollTop / maxScroll) * travel,
        height,
      });
    };
    updateThumb();
    node.addEventListener("scroll", updateThumb, { passive: true });
    const observer = typeof ResizeObserver === "undefined"
      ? null
      : new ResizeObserver(updateThumb);
    observer?.observe(node);
    if (node.firstElementChild) observer?.observe(node.firstElementChild);
    return () => {
      node.removeEventListener("scroll", updateThumb);
      observer?.disconnect();
    };
  }, [skills.length, ranks, choicesLeft]);

  return (
    <section
      className="absolute inset-0 z-[145] flex flex-col bg-[#17140f]"
      style={{
        boxSizing: "border-box",
        padding: "1.2cqw",
        border: "2px solid #b18a43",
        gap: "0.8cqw",
        overflow: "hidden",
      }}
      role="dialog"
      aria-label="Skills"
      aria-modal="true"
      data-testid="hero-skills-panel"
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
    >
      <header
        className="flex shrink-0 items-center justify-between"
        style={{ height: "3cqw", flex: "0 0 3cqw" }}
      >
        <PixelText text="SKILLS" pixelSize="4.8cqw" color="#f0d47c" />
        <span
          className="flex items-center border border-[#d04d49] bg-[#a32126] text-white"
          style={{ padding: "0.25cqw 0.75cqw", boxSizing: "border-box" }}
          aria-label={`${choicesLeft} skill points`}
        >
          <PixelText
            text={`${choicesLeft} ${choicesLeft === 1 ? "POINT" : "POINTS"}`}
            pixelSize="4cqw"
          />
        </span>
      </header>

      <div className="relative min-h-0 flex-1">
        <div
          ref={skillsScrollRef}
          className="flex h-full min-h-0 flex-col"
          data-testid="hero-skills-scroll"
          aria-label="Skill list. Scroll to see all skills."
          tabIndex={0}
          style={{ gap: "1.2cqw", overflowY: "auto", paddingRight: "1.5cqw" }}
        >
        {skills.map((skill) => {
          const rank = skillRank(ranks, skill.id);
          const offered = available.some((choice) => choice.skillId === skill.id);
          const iconUrl = getSkillIconUrl(skill.id, classId);
          const label = rank >= 3 ? "MAX" : rank === 0 ? "UNLOCK" : "UPGRADE";
          const canChoose = offered && choicesLeft > 0;
          const stats = rank > 0 ? rankedSkillStats(skill, rank) : null;
          const mpLabel = `${stats?.mp ?? skill.mp} MP`;
          const effectStats = rankedSkillStats(skill, Math.max(1, rank));
          const effectParts: string[] = [];
          if (effectStats.damageMultiplier > 0) {
            const multiplier = Number.isInteger(effectStats.damageMultiplier)
              ? String(effectStats.damageMultiplier)
              : effectStats.damageMultiplier.toFixed(1);
            effectParts.push(`x${multiplier} DMG`);
          }
          if (effectStats.splashRadius && effectStats.splashRadius > 0) {
            effectParts.push(`R${effectStats.splashRadius}`);
          }
          const effectLabel = effectParts.join(" / ");
          const detailLine = effectLabel ? `${mpLabel} - ${effectLabel}` : mpLabel;
          const description = getSingleLineSkillDescription(skill.description);
          const skillTooltip = formatVt323Text(
            [skill.description, detailLine].filter(Boolean).join(" / "),
          );

          return (
            <article
              key={skill.id}
              className="grid shrink-0 border border-[#544027] bg-[#211a12]"
              style={{
                width: "100%",
                minHeight: "20cqw",
                flex: "none",
                padding: "0.75cqw 1.2cqw",
                gridTemplateColumns: "6cqw minmax(0, 1fr)",
                columnGap: "0.8cqw",
                boxSizing: "border-box",
              }}
              aria-label={`${skill.name} RANK ${rank} / 3`}
              data-testid={`hero-skill-card-${skill.id}`}
            >
              <img
                src={iconUrl}
                width={32}
                height={32}
                alt=""
                draggable={false}
                className="shrink-0"
                style={{
                  width: "6cqw",
                  height: "6cqw",
                  boxSizing: "border-box",
                  imageRendering: "pixelated",
                  filter: rank === 0 ? "grayscale(1)" : "none",
                  opacity: rank === 0 ? 0.35 : 1,
                }}
                data-testid={`hero-skill-icon-${skill.id}`}
              />
              <div className="flex min-w-0 flex-col">
                <div className="flex items-start justify-between gap-[0.75cqw]">
                  <PixelText
                    text={skill.name}
                    pixelSize="5cqw"
                    color="#f0d47c"
                    testId={`hero-skill-name-${skill.id}`}
                  />
                  <button
                    type="button"
                    className={`flex shrink-0 items-center justify-center bg-[#302315] ${
                      label === "MAX" || !canChoose ? "text-[#897d65]" : "text-[#ead9a8]"
                    }`}
                    style={{
                      padding: "0.5cqw 1cqw",
                      border: "2px solid #9b783d",
                      boxSizing: "border-box",
                    }}
                    disabled={!canChoose}
                    onClick={() => onChoose(skill.id)}
                    aria-label={`${label} ${skill.name}`}
                    data-testid={`skill-${skill.id}-button`}
                  >
                    <PixelText text={label} pixelSize="4cqw" />
                  </button>
                </div>
                <div
                  className="flex min-w-0"
                  style={{ marginTop: "0.88cqw" }}
                  title={skillTooltip}
                  aria-label={skillTooltip}
                >
                  <PixelText
                    text={description}
                    pixelSize="4.2cqw"
                    color="#cfbea0"
                    testId={`hero-skill-description-${skill.id}`}
                    className="skill-description"
                  />
                </div>
                <div
                  className="flex items-center"
                  style={{ marginTop: "0.88cqw", color: "#a8946a" }}
                  aria-label={detailLine}
                >
                  <PixelText
                    text={mpLabel}
                    pixelSize="3.8cqw"
                    testId={`hero-skill-mp-${skill.id}`}
                  />
                  {effectLabel && (
                    <>
                      <PixelText text=" - " pixelSize="3.8cqw" />
                      <PixelText
                        text={effectLabel}
                        pixelSize="3.8cqw"
                        testId={`hero-skill-effect-${skill.id}`}
                      />
                    </>
                  )}
                </div>
                <div
                  className="flex"
                  style={{ gap: "0.88cqw", marginTop: "1.47cqw" }}
                  aria-label={`RANK ${rank} / 3`}
                  data-testid={`hero-skill-rank-${skill.id}`}
                >
                  {[0, 1, 2].map((pip) => (
                    <span
                      key={pip}
                      className={`border border-[#b18a43] ${pip < rank ? "bg-[#d2a63f]" : "bg-transparent"}`}
                      style={{
                        width: "2.93cqw",
                        height: "0.88cqw",
                        boxSizing: "border-box",
                      }}
                    />
                  ))}
                </div>
              </div>
            </article>
          );
        })}
        </div>
        {scrollThumb.visible && (
          <div
            className="hero-skills-scroll-indicator"
            aria-hidden="true"
            data-testid="hero-skills-scroll-indicator"
          >
            <span style={{ top: `${scrollThumb.top}%`, height: `${scrollThumb.height}%` }} />
          </div>
        )}
      </div>

      <span className="sr-only" data-testid="hero-skills-row-count">
        {skills.length} skill rows
      </span>
      <button
        type="button"
        className="flex w-full shrink-0 items-center justify-center border-0 bg-transparent p-0"
        style={{ marginTop: "auto" }}
        onClick={onClose}
        data-testid="hero-skills-close"
      >
        <span
          className="flex w-full items-center justify-center border-2 border-[#b18a43] bg-[#302315] text-[#ead9a8]"
          style={{ boxSizing: "border-box", padding: "0.6cqw" }}
        >
          <PixelText text="CLOSE" pixelSize="4cqw" />
        </span>
      </button>
    </section>
  );
}
