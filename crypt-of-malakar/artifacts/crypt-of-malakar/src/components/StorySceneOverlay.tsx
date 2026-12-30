import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import type { ActiveStoryScene } from "@/lib/storyProgress";
import {
  getStoryDialogueLine,
  type StorySceneDescriptor,
  type StoryDialogueChoice,
} from "@/lib/storyScenes";

export type StorySceneOverlayHandle = {
  pressAction: () => void;
};

type Props = {
  scene: ActiveStoryScene | { kind: "tomas"; phase: "dialogue" } | null;
  statPoints: number;
  onAdvance: () => void;
  onComplete: () => void;
  onAutomaticAdvance: () => void;
  onOpenStats: () => void;
};

export const StorySceneOverlay = forwardRef<StorySceneOverlayHandle, Props>(
  function StorySceneOverlay(
    { scene, statPoints, onAdvance, onComplete, onAutomaticAdvance, onOpenStats },
    ref,
  ) {
    const [visibleCharacters, setVisibleCharacters] = useState(0);
    const [selectedChoice, setSelectedChoice] = useState<StoryDialogueChoice | null>(null);
    const visibleRef = useRef(0);
    const sceneRef = useRef(scene);
    sceneRef.current = scene;
    visibleRef.current = visibleCharacters;
    const line = scene ? getStoryDialogueLine(scene as StorySceneDescriptor) : null;

    useEffect(() => {
      setVisibleCharacters(0);
      setSelectedChoice(null);
    }, [scene?.kind, scene?.phase]);

    useEffect(() => {
      if (!line || visibleCharacters >= line.text.length) return;
      const timer = window.setInterval(() => {
        setVisibleCharacters((count) => Math.min(line.text.length, count + 1));
      }, 24);
      return () => window.clearInterval(timer);
    }, [line?.text, visibleCharacters]);

    useEffect(() => {
      if (!scene || !["fade", "roots", "bells-stop", "dawn"].includes(scene.phase)) return;
      const duration = scene.phase === "dawn" ? 2200 : scene.phase === "bells-stop" ? 1900 : scene.phase === "fade" ? 1800 : 1700;
      const timer = window.setTimeout(onAutomaticAdvance, duration);
      return () => window.clearTimeout(timer);
    }, [scene?.kind, scene?.phase, onAutomaticAdvance]);

    const pressAction = () => {
      const current = sceneRef.current;
      if (!current) return;
      const currentLine = getStoryDialogueLine(current as StorySceneDescriptor);
      if (currentLine && visibleRef.current < currentLine.text.length) {
        visibleRef.current = currentLine.text.length;
        setVisibleCharacters(currentLine.text.length);
        return;
      }
      if (currentLine?.choices?.length && !selectedChoice) {
        setSelectedChoice(currentLine.choices[0]);
        return;
      }
      if (currentLine) {
        if (current.kind === "tomas") onComplete();
        else onAdvance();
      } else if (
        (current.kind === "thornlord" && current.phase === "card") ||
        (current.kind === "reaper" && current.phase === "end-card")
      ) {
        onComplete();
      } else if (
        current.kind === "reaper" &&
        (current.phase === "bells-stop" || current.phase === "dawn")
      ) {
        onAdvance();
      }
    };

    useImperativeHandle(ref, () => ({ pressAction }), [onAdvance, onComplete, selectedChoice]);

    if (!scene) return null;
    const base = import.meta.env.BASE_URL;

    return (
      <div
        className={`absolute inset-0 z-[120] flex items-end justify-center p-[4%] ${
          scene.kind === "reaper" && scene.phase === "dawn"
            ? "bg-black/20"
            : "bg-black/[.86]"
        }`}
        role="dialog"
        aria-modal="true"
        aria-label="Story scene"
        data-testid={`story-scene-${scene.kind}-${scene.phase}`}
      >
        {scene.kind === "reaper" && scene.phase === "bells-stop" ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#030407] text-center">
            <div className="mb-5 h-8 w-8 border-2 border-[#c6ae73] bg-[#17140f] shadow-[0_0_20px_rgba(198,174,115,.35)]" />
            <span className="font-pixel text-[clamp(11px,4vw,17px)] tracking-[0.15em] text-[#e2d4b3]">
              THE BELLS FALL SILENT
            </span>
          </div>
        ) : scene.kind === "reaper" && scene.phase === "dawn" ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-b from-[#20182c]/45 via-[#79444c]/25 to-[#e2a15b]/35 text-center">
            <span className="font-pixel text-[clamp(13px,5vw,20px)] tracking-[0.18em] text-[#fff0d4] drop-shadow-[0_2px_2px_#27131d]">
              ASHFEN AT DAWN
            </span>
            <span className="mt-3 font-pixel text-[7px] tracking-[0.1em] text-[#f6d8ac]">
              THE HERO RETURNS HOME
            </span>
          </div>
        ) : scene.kind === "reaper" && scene.phase === "end-card" ? (
          <div
            className="absolute inset-0 flex flex-col items-center justify-center gap-5 bg-black text-center"
            data-testid="true-ending-card"
          >
            <span className="font-pixel text-[clamp(16px,7vw,26px)] tracking-[0.24em] text-[#f1e5cc]">
              THE END
            </span>
            {statPoints > 0 && (
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  onOpenStats();
                }}
                className="border border-[#7b9b70] bg-[#172719] px-3 py-2 font-pixel text-[7px] text-[#b8e6a8]"
                data-testid="ending-open-stats"
              >
                SPEND {statPoints} POINT{statPoints === 1 ? "" : "S"}
              </button>
            )}
            <button
              type="button"
              onClick={pressAction}
              className="border border-[#b18a43] bg-[#211a12] px-3 py-2 font-pixel text-[7px] text-[#c6ad73]"
              data-testid="ending-return"
            >
              RETURN THROUGH THE PORTAL
            </button>
          </div>
        ) : scene.kind === "thornlord" && scene.phase === "card" ? (
          <button
            type="button"
            onClick={pressAction}
            className="absolute inset-0 flex flex-col items-center justify-center bg-black text-center"
            data-testid="act-three-card"
          >
            <span className="font-pixel text-[clamp(13px,5vw,20px)] tracking-[0.2em] text-[#e7d9c2]">
              THE BELLS RING BELOW
            </span>
            <span className="mt-4 font-pixel text-[clamp(8px,3vw,12px)] tracking-[0.12em] text-[#a88de7]">
              ACT III · THE DROWNED CATHEDRAL
            </span>
            <span className="mt-8 font-pixel text-[6px] text-[#c6ad73]">DESCEND</span>
          </button>
        ) : scene.kind === "thornlord" && scene.phase === "roots" ? (
          <div className="absolute inset-0 flex items-center justify-center overflow-hidden bg-[#030706]">
            <div className="story-root-line story-root-line-one" />
            <div className="story-root-line story-root-line-two" />
            <div className="story-root-line story-root-line-three" />
            <div className="font-pixel text-[7px] text-[#7ed8a2]">THE ROOTS POINT NORTH</div>
          </div>
        ) : scene.phase === "fade" ? (
          <div className="absolute inset-0 flex items-center justify-center overflow-hidden bg-[#050407]">
            <div className={`story-fading-form ${scene.kind === "thornlord" ? "story-thorn-form" : "story-malak-form"}`} />
            {scene.kind === "malakar" && <div className="story-purple-wisp" />}
            <span className="absolute bottom-[14%] font-pixel text-[6px] text-[#b7a1d9]">
              {scene.kind === "malakar" ? "THE SOUL SINKS INTO THE CRACKS" : "THORNS CRUMBLE TO DUST"}
            </span>
          </div>
        ) : line ? (
          <section
            className="gba-panel z-[1] flex max-h-[52%] min-h-[36%] w-full gap-[3%] border-[3px] border-[#8d6b38] bg-[#15201b] p-[3%] shadow-[inset_2px_2px_0_#344d3b,inset_-2px_-2px_0_#090807]"
            role="group"
            aria-label="Dialogue. Tap or press the action button to finish typing or advance."
            onClick={pressAction}
            data-testid="story-dialogue"
          >
            {line.portrait && (
              <div className="relative h-[clamp(48px,23vw,82px)] w-[clamp(48px,23vw,82px)] shrink-0 overflow-hidden border-2 border-[#a27c42] bg-[#090d0b]">
                <img
                  src={`${base}${line.portrait}`}
                  alt=""
                  draggable={false}
                  className="h-full w-full object-cover"
                  style={{ imageRendering: "pixelated" }}
                  onError={(event) => {
                    event.currentTarget.style.display = "none";
                  }}
                  data-testid={scene.kind === "tomas" ? "tomas-portrait" : undefined}
                />
              </div>
            )}
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="mb-2 font-pixel text-[7px] leading-relaxed text-[#f0cc67]">
                {selectedChoice ? "YOU" : line.speaker}
              </span>
              <p className="min-h-0 flex-1 overflow-y-auto font-display text-[clamp(15px,4.5vw,21px)] leading-[1.08] text-[#d5e3d2]">
                {selectedChoice
                  ? selectedChoice.response
                  : line.text.slice(0, visibleCharacters)}
                {!selectedChoice && visibleCharacters < line.text.length && <span aria-hidden="true" className="animate-pulse text-[#efc451]">▌</span>}
              </p>
              {line.choices?.length && !selectedChoice && visibleCharacters >= line.text.length && (
                <div
                  className="mt-2 grid grid-cols-2 gap-1"
                  role="group"
                  aria-label="Choose your response"
                  data-testid="story-response-choices"
                >
                  {line.choices.map((choice) => (
                    <button
                      key={choice.id}
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        setSelectedChoice(choice);
                      }}
                      className="min-w-0 border border-[#8d6b38] bg-[#211a12] px-1 py-1 font-pixel text-[6px] leading-tight text-[#e7d9c2]"
                      data-testid={`story-choice-${choice.id}`}
                    >
                      {choice.label}
                    </button>
                  ))}
                </div>
              )}
              <div className="mt-2 flex justify-end">
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    pressAction();
                  }}
                  className="border-2 border-[#e0b84f] bg-[#293322] px-2 py-1 font-pixel text-[6px] text-[#ffe18b]"
                  data-testid="story-dialogue-advance"
                >
                  {visibleCharacters < line.text.length
                    ? "NEXT"
                    : line.choices?.length && !selectedChoice
                      ? "CHOOSE"
                      : "CONTINUE"}
                </button>
              </div>
            </div>
          </section>
        ) : null}
      </div>
    );
  },
);
