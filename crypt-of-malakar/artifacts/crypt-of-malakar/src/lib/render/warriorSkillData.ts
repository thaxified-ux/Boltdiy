import effects from "./warrior-data/effects.json";
import skillFrames from "./warrior-data/warrior-skill-frames.json";

export const WARRIOR_SKILL_FRAMES = skillFrames as unknown as {
  whirlwind: {
    frames: number;
    seconds: number;
    hit_frames: number[];
  };
  charge: {
    frames: number;
    seconds: number;
    move_frames: number[];
    hit_frame: number;
  };
  "soul-nova": {
    frames: number;
    seconds: number;
    gather_frames: number[];
    burst_frame: number;
  };
};

export const WARRIOR_EFFECT_SHEETS = effects as unknown as Record<
  string,
  {
    frame: [number, number];
    frames: number;
    anchor_feet: [number, number];
    rows?: number | string;
  }
>;
