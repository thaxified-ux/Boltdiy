import { useEffect, useRef, useState } from "react";
import { audio } from "@/lib/gameAudio";
import {
  STORY_INTRO_IMAGE_FILES,
  STORY_INTRO_TEXT,
} from "@/lib/storyIntro";

type Props = {
  replay: boolean;
  onComplete: () => void;
  imageAvailability: readonly boolean[];
};

export function StoryIntro({ replay, onComplete, imageAvailability }: Props) {
  const [pageIndex, setPageIndex] = useState(0);
  const [visibleCharacters, setVisibleCharacters] = useState(0);
  const [outgoingPage, setOutgoingPage] = useState<number | null>(null);
  const [incomingVisible, setIncomingVisible] = useState(true);
  const storyTextRef = useRef<HTMLParagraphElement | null>(null);
  const pageIndexRef = useRef(pageIndex);
  pageIndexRef.current = pageIndex;

  useEffect(() => {
    if (visibleCharacters >= STORY_INTRO_TEXT[pageIndex].length) return;
    const timer = window.setInterval(() => {
      setVisibleCharacters((count) => {
        const next = Math.min(STORY_INTRO_TEXT[pageIndex].length, count + 1);
        if (count < STORY_INTRO_TEXT[pageIndex].length && STORY_INTRO_TEXT[pageIndex][count] !== " ") {
          audio.sfx("introBlip");
        }
        return next;
      });
    }, 24);
    return () => window.clearInterval(timer);
  }, [pageIndex, visibleCharacters]);

  useEffect(() => {
    const text = storyTextRef.current;
    if (text) text.scrollTop = text.scrollHeight;
  }, [pageIndex, visibleCharacters]);

  const advance = () => {
    const text = STORY_INTRO_TEXT[pageIndexRef.current];
    if (visibleCharacters < text.length) {
      setVisibleCharacters(text.length);
      return;
    }
    if (pageIndexRef.current === STORY_INTRO_TEXT.length - 1) {
      onComplete();
      return;
    }
    setOutgoingPage(pageIndexRef.current);
    setIncomingVisible(false);
    setPageIndex((current) => current + 1);
    setVisibleCharacters(0);
    window.requestAnimationFrame(() => setIncomingVisible(true));
    window.setTimeout(() => setOutgoingPage(null), 620);
  };

  const renderImage = (index: number, className: string) => {
    if (imageAvailability[index]) {
      return (
        <img
          src={`${import.meta.env.BASE_URL}${STORY_INTRO_IMAGE_FILES[index]}`}
          alt=""
          draggable={false}
          className={`absolute inset-0 h-full w-full object-contain ${className}`}
          style={{ imageRendering: "pixelated" }}
        />
      );
    }
    return (
      <div
        className={`absolute inset-0 flex items-center justify-center bg-[#101a15] ${className}`}
        role="img"
        aria-label={`Intro picture ${index + 1} placeholder`}
        data-testid="story-intro-placeholder"
      >
        <span className="font-pixel text-[11px] tracking-[0.18em] text-[#78a982]">
          SCREEN {index + 1}
        </span>
      </div>
    );
  };

  const text = STORY_INTRO_TEXT[pageIndex];
  const typingComplete = visibleCharacters >= text.length;
  const buttonLabel = pageIndex === STORY_INTRO_TEXT.length - 1
    ? replay ? "BACK" : "START"
    : "NEXT";

  return (
    <section
      className="absolute inset-0 z-20 flex flex-col overflow-hidden bg-[#090d0b] p-[3%]"
      data-testid="story-intro"
      aria-label={`Story intro screen ${pageIndex + 1} of 4`}
    >
      <div
        className="relative min-h-0 w-full shrink-0 h-[52%] max-[380px]:h-[48%] overflow-hidden border-[3px] border-[#59462d] bg-[#101a15]"
        data-testid="story-intro-picture"
      >
        {outgoingPage !== null && renderImage(
          outgoingPage,
          `z-10 transition-opacity duration-[600ms] ${incomingVisible ? "opacity-0" : "opacity-100"}`,
        )}
        {renderImage(
          pageIndex,
          `z-0 transition-opacity duration-[600ms] ${incomingVisible ? "opacity-100" : "opacity-0"}`,
        )}
        <div
          className="pointer-events-none absolute inset-0 z-20 opacity-[0.12]"
          aria-hidden="true"
          style={{
            background: "repeating-linear-gradient(to bottom, transparent 0 3px, rgba(0,0,0,.55) 3px 4px)",
          }}
        />
      </div>

      <div
        className="mt-[2%] flex min-h-0 flex-1 flex-col justify-between border-[3px] border-[#7a6240] bg-[#14241a] px-[4%] py-[3%] text-[#b7e0bd] shadow-[inset_2px_2px_0_#365440,inset_-2px_-2px_0_#080d0a]"
        role="group"
        aria-label="Story text. Tap or press Enter or Space to finish typing or continue."
        tabIndex={0}
        onClick={advance}
        onKeyDown={(event) => {
          if (event.key !== "Enter" && event.key !== " ") return;
          event.preventDefault();
          if (!event.repeat) advance();
        }}
        data-testid="story-intro-text-box"
      >
        <p
          ref={storyTextRef}
          className="min-h-0 min-w-0 flex-1 overflow-hidden whitespace-normal break-words font-pixel text-[7px] leading-[1.7] max-[380px]:text-[6px] max-[380px]:leading-[1.5] sm:text-[9px]"
          data-testid="story-intro-text"
          aria-label={text}
        >
          {text.slice(0, visibleCharacters)}
          <span
            className="ml-1 inline-block animate-pulse align-middle text-[#f0c85b]"
            aria-hidden="true"
          >
            ▼
          </span>
        </p>
        <div className="mt-[2%] flex shrink-0 items-center justify-end gap-3">
          <div className="flex items-center gap-1.5" aria-label={`Screen ${pageIndex + 1} of 4`}>
            {STORY_INTRO_TEXT.map((_, index) => (
              <span
                key={index}
                className={`h-[6px] w-[6px] border border-[#dfbd61] ${
                  index === pageIndex ? "bg-[#dfbd61]" : "bg-transparent"
                }`}
                aria-hidden="true"
              />
            ))}
          </div>
          <button
            type="button"
            className="min-w-[68px] border-2 border-[#e0ba52] bg-[#342719] px-3 py-2 font-pixel text-[7px] text-[#f0d987] shadow-[inset_2px_2px_0_#776038,inset_-2px_-2px_0_#120d08] active:translate-y-px"
            data-testid="story-intro-action"
            onClick={(event) => {
              event.stopPropagation();
              advance();
            }}
          >
            {buttonLabel}
          </button>
        </div>
      </div>
    </section>
  );
}
