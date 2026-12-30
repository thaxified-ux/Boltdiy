type FrameEffectState = {
  particles: Array<{ x: number; y: number; vx: number; vy: number; life: number; color?: string }>;
  floats: Array<{ y: number; life: number }>;
  cam: { x: number; y: number };
  hero: { x: number; y: number };
  level: { w: number; h: number };
  shake: number;
  msgT: number;
  saveElapsed?: number;
};

export type FrameEffectDependencies = {
  tileSize: number;
  viewWidth: number;
  viewHeight: number;
  particleLimit: number;
  save: (state: any) => void;
};

export function spawnFrameParticles(
  state: Pick<FrameEffectState, "particles">,
  x: number,
  y: number,
  color: string,
  count = 6,
): void {
  for (let i = 0; i < count; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 30 + Math.random() * 60;
    state.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0.4 + Math.random() * 0.3,
      color,
    });
  }
}

/** Advance particles, floating text, camera, periodic saves, and transient effects for one frame. */
export function advanceFrameEffects(
  state: FrameEffectState,
  dt: number,
  dependencies: FrameEffectDependencies,
): void {
  for (const particle of state.particles) {
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vy += 60 * dt;
    particle.life -= dt;
  }
  state.particles = state.particles.filter((particle) => particle.life > 0);
  if (state.particles.length > dependencies.particleLimit) {
    state.particles = state.particles.slice(-dependencies.particleLimit);
  }
  for (const text of state.floats) {
    text.y -= dt * 20;
    text.life -= dt;
  }
  state.floats = state.floats.filter((text) => text.life > 0);

  state.cam.x = state.hero.x - dependencies.viewWidth / 2;
  state.cam.y = state.hero.y - dependencies.viewHeight / 2 + 8;
  state.cam.x = Math.max(0, Math.min(
    state.level.w * dependencies.tileSize - dependencies.viewWidth,
    state.cam.x,
  ));
  state.cam.y = Math.max(0, Math.min(
    state.level.h * dependencies.tileSize - dependencies.viewHeight + 24,
    state.cam.y,
  ));
  state.saveElapsed = (state.saveElapsed ?? 0) + dt;
  if (state.saveElapsed >= 5) {
    state.saveElapsed = 0;
    dependencies.save(state);
  }
  state.shake = Math.max(0, state.shake - dt * 20);
  state.msgT = Math.max(0, state.msgT - dt);
}
