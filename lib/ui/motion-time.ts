export function motionTime(ms: number) {
  if (typeof document === 'undefined') return ms;
  const speed = Number(document.documentElement.dataset.motionSpeed);
  return speed > 0 ? ms / speed : ms;
}
