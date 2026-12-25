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

/**
 * Make `btn` the efficient-mode switch: toggles on click, shows its state (aria-pressed,
 * title) and stays in step with every other switch, in this tab and in other tabs.
 * The same ⚡ button sits in the header of every page (landing, Beginner; in Professional it is in Settings,
 * Terrain 3D, Labs).
 */
export function bindEfficientButton(btn) {
  if (!btn) return btn;
  btn.dataset.efficientBtn = '';
  const sync = () => {
    const on = efficient();
    btn.setAttribute('aria-pressed', String(on));
    btn.setAttribute('aria-label', on ? 'Efficient mode is on: turn animations back on' : 'Efficient mode: turn off animations and visual extras');
    btn.title = on ? 'Efficient mode is on (no animations). Click to turn it off.' : 'Efficient mode: no animations or visual extras, answers first';
  };
  sync();
  btn.addEventListener('click', () => setEfficient(!efficient()));
  globalThis.addEventListener?.('lsp-efficient', sync);
  return btn;
}

applyEfficient();
// Another tab switched it: follow along here too.
globalThis.addEventListener?.('storage', (e) => {
  if (e.key === KEY) { applyEfficient(); globalThis.dispatchEvent(new Event('lsp-efficient')); }
});
