export const PLAYER_HIT_PROTECTION_MS = 500;
export const PLAYER_HIT_BLINK_INTERVAL_MS = 80;
export const PLAYER_HIT_DIM_OPACITY = 0.2;
export const HIT_STOP_MS = 50;
export const HIT_STOP_RATE_LIMIT_MS = 120;
export const ENEMY_HIT_FLASH_MS = 80;

export function canDamagePlayer(protectionSecondsRemaining: number): boolean {
  return protectionSecondsRemaining <= 0;
}

export function startPlayerHitProtection(protectionSecondsRemaining: number): number {
  return canDamagePlayer(protectionSecondsRemaining)
    ? PLAYER_HIT_PROTECTION_MS / 1000
    : protectionSecondsRemaining;
}

export function tickProtection(secondsRemaining: number, elapsedSeconds: number): number {
  return Math.max(0, secondsRemaining - Math.max(0, elapsedSeconds));
}

export function playerHitOpacity(
  protectionSecondsRemaining: number,
  gameTimeMs: number,
): number {
  if (protectionSecondsRemaining <= 0) return 1;
  return Math.floor(gameTimeMs / PLAYER_HIT_BLINK_INTERVAL_MS) % 2 === 0
    ? 1
    : PLAYER_HIT_DIM_OPACITY;
}

export function canStartHitStop(rateLimitMsRemaining: number): boolean {
  return rateLimitMsRemaining <= 0;
}
