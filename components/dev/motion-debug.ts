export function startMotionDebug(speed: number) {
  if (speed === 1) return () => {};

  const originalRates = new WeakMap<Animation, number>();
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let frame = 0;

  function restore() {
    for (const animation of document.getAnimations()) {
      const original = originalRates.get(animation);
      if (original !== undefined) {
        animation.playbackRate = original;
        originalRates.delete(animation);
      }
    }
  }

  function scan() {
    for (const animation of document.getAnimations()) {
      const target =
        animation.effect instanceof KeyframeEffect
          ? animation.effect.target
          : null;
      if (target instanceof Element && target.closest('.sp-devctl')) continue;
      if (originalRates.has(animation)) continue;
      originalRates.set(animation, animation.playbackRate);
      animation.updatePlaybackRate(animation.playbackRate * speed);
    }
    frame = requestAnimationFrame(scan);
  }

  function syncPreference() {
    cancelAnimationFrame(frame);
    if (reducedMotion.matches) restore();
    else scan();
  }

  syncPreference();
  reducedMotion.addEventListener('change', syncPreference);
  return () => {
    cancelAnimationFrame(frame);
    reducedMotion.removeEventListener('change', syncPreference);
    restore();
  };
}
