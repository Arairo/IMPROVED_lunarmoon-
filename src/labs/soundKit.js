// Subtle Web Audio API physical feedback for the lab bench (Off, Low, Mid, High).
let ctx = null;
let level = 'low';

const GAIN_MAP = { off: 0, low: 0.14, mid: 0.32, high: 0.55 };

export function getSoundLevel() {
  try {
    const saved = localStorage.getItem('lsp.labs.soundLevel');
    if (saved && saved in GAIN_MAP) level = saved;
  } catch {}
  return level;
}

export function setSoundLevel(next) {
  if (!(next in GAIN_MAP)) return;
  level = next;
  try { localStorage.setItem('lsp.labs.soundLevel', next); } catch {}
  if (next !== 'off') playLabSound('click');
}

function ensureAudio() {
  if (getSoundLevel() === 'off') return null;
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

export function playLabSound(kind = 'click') {
  const a = ensureAudio();
  if (!a) return;
  const vol = GAIN_MAP[level] || 0;
  if (vol <= 0) return;

  const now = a.currentTime;
  const osc = a.createOscillator();
  const gain = a.createGain();

  if (kind === 'record') {
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(780, now + 0.08);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(vol * 0.6, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    osc.connect(gain).connect(a.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  } else if (kind === 'success') {
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, now);
    osc.frequency.setValueAtTime(880, now + 0.07);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(vol * 0.7, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    osc.connect(gain).connect(a.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  } else if (kind === 'warn') {
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.12);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(vol * 0.4, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
    osc.connect(gain).connect(a.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  } else {
    osc.type = 'sine';
    osc.frequency.setValueAtTime(kind === 'tick' ? 680 : 440, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(vol * 0.35, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
    osc.connect(gain).connect(a.destination);
    osc.start(now);
    osc.stop(now + 0.06);
  }
}
