/**
 * Publishes the live visible viewport height as `--live-h` (px) on <html>.
 * Landscape sizes are all derived from u = --live-h / 200, so the layout must
 * never use a stale pre-rotation value or the full-window height behind a
 * browser bar.
 */
export function getLiveViewportHeight(): number {
  if (typeof window === "undefined") return 0;
  const vv = window.visualViewport;
  return vv && vv.height > 0 ? vv.height : window.innerHeight;
}

export function getLiveViewportWidth(): number {
  if (typeof window === "undefined") return 0;
  const vv = window.visualViewport;
  return vv && vv.width > 0 ? vv.width : window.innerWidth;
}

export function applyLiveViewportHeight(): void {
  const height = getLiveViewportHeight();
  if (height > 0) {
    document.documentElement.style.setProperty("--live-h", `${height}px`);
    document.documentElement.style.setProperty("--live-w", `${getLiveViewportWidth()}px`);
  }
}

export function installLiveViewport(): () => void {
  applyLiveViewportHeight();
  const timers = new Set<number>();
  const onOrientation = () => {
    applyLiveViewportHeight();
    const id = window.setTimeout(() => {
      timers.delete(id);
      applyLiveViewportHeight();
    }, 300);
    timers.add(id);
  };
  window.addEventListener("resize", applyLiveViewportHeight);
  window.addEventListener("orientationchange", onOrientation);
  window.visualViewport?.addEventListener("resize", applyLiveViewportHeight);
  return () => {
    window.removeEventListener("resize", applyLiveViewportHeight);
    window.removeEventListener("orientationchange", onOrientation);
    window.visualViewport?.removeEventListener("resize", applyLiveViewportHeight);
    timers.forEach((id) => window.clearTimeout(id));
  };
}
