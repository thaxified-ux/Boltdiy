import { forwardRef, useImperativeHandle, useRef, useState, useEffect } from "react";
import { formatVt323Text } from "@/lib/render/uiText";

export type AshfenArrivalHandle = {
  dismiss: () => void;
};

type AshfenArrivalProps = {
  imageAvailable: boolean;
  guidanceText?: string | null;
  onContinue: () => void;
};

export const AshfenArrival = forwardRef<AshfenArrivalHandle, AshfenArrivalProps>(
  function AshfenArrival({ imageAvailable, guidanceText, onContinue }, ref) {
    const [fading, setFading] = useState(false);
    const doneRef = useRef(false);
    const timerRef = useRef<number[]>([]);
    const continueRef = useRef(onContinue);
    continueRef.current = onContinue;

    const dismiss = () => {
      if (doneRef.current || fading) return;
      setFading(true);
      timerRef.current.push(window.setTimeout(() => {
        if (doneRef.current) return;
        doneRef.current = true;
        continueRef.current();
      }, 600));
    };

    useImperativeHandle(ref, () => ({ dismiss }), [fading]);

    useEffect(() => {
      timerRef.current = [
        window.setTimeout(() => setFading(true), 2400),
        window.setTimeout(() => {
          if (doneRef.current) return;
          doneRef.current = true;
          continueRef.current();
        }, 3000),
      ];
      return () => timerRef.current.forEach(window.clearTimeout);
    }, []);

    const base = import.meta.env.BASE_URL;
    return (
      <button
        type="button"
        className={`absolute inset-0 z-30 flex flex-col items-center justify-center overflow-hidden border-0 bg-[#0a0d0c] p-0 text-left transition-opacity duration-[600ms] ${
          fading ? "opacity-0" : "opacity-100"
        }`}
        aria-label="Continue from Ashfen arrival"
        data-testid="ashfen-arrival"
        onClick={dismiss}
      >
        {imageAvailable ? (
          <img
            src={`${base}town-ashfen.jpg`}
            alt=""
            draggable={false}
            className="absolute inset-0 h-full w-full object-cover"
            style={{ imageRendering: "pixelated" }}
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center bg-[#101a18]">
            <span className="font-pixel text-[7px] text-[#71806f]">ASHFEN AT NIGHT</span>
          </div>
        )}
        <div className="absolute inset-0 bg-black/40" aria-hidden="true" />
        <div className="relative z-[1] mt-auto mb-[8%] w-full border-y-2 border-[#aa8245] bg-[#10110f]/90 py-[4%] text-center shadow-[0_2px_0_#070807]">
          <div className="font-pixel text-[12px] tracking-[0.16em] text-[#f0ce70] [text-shadow:1px_2px_0_#201408]">
            ASHFEN
          </div>
          <div className="mt-2 font-pixel text-[5px] tracking-[0.12em] text-[#d4c49b]">
            THE LAST VILLAGE
          </div>
          {guidanceText && (
            <div className="mt-3 font-pixel text-[4px] leading-relaxed text-[#f0ce70]">
              {formatVt323Text(guidanceText)}
            </div>
          )}
          <div className="mt-3 font-pixel text-[4px] text-[#e8d69e]">TAP OR PRESS ACTION</div>
        </div>
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.18]"
          aria-hidden="true"
          style={{ background: "repeating-linear-gradient(to bottom, transparent 0 3px, rgba(0,0,0,.68) 3px 4px)" }}
        />
      </button>
    );
  },
);

