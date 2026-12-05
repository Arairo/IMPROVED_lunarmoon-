// Efficient mode: one switch that turns off the "pretty" extras (animations, camera
// flights, transitions, star field, blur effects, autoplaying video) so the device spends
// its effort on the answers. It is remembered per browser ('lsp.efficient' = 'on').
// Anyone whose system asks to reduce motion also gets no animation, with or without it.

const KEY = 'lsp.efficient';

export function efficient() {
  try { return localStorage.getItem(KEY) === 'on'; } catch { return false; }
}

/** True when animations should be skipped: efficient mode, or the system asks to reduce motion. */
export function reducedMotion() {
  return efficient() || !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/** Puts data-efficient on <html> so the CSS can drop transitions, blur and decoration. */
export function applyEfficient() {
  if (typeof document !== 'undefined') document.documentElement.toggleAttribute('data-efficient', efficient());
}

export function setEfficient(on) {
  try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch {}
  applyEfficient();
  globalThis.dispatchEvent?.(new Event('lsp-efficient'));
}

applyEfficient();
