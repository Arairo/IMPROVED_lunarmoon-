// Short definitions for technical terms, shown in native popovers next to the
// term ("?" buttons). One popover element per term is created on first use.

export const GLOSSARY = {
  disk: {
    title: 'Solar disk above terrain',
    text: 'The Sun is a disk about 0.53° wide. Near the pole it skims the skyline, so often only part of it is visible. Power scales with the visible part.',
  },
  lola: {
    title: 'LOLA',
    text: 'The Lunar Orbiter Laser Altimeter on NASA’s Lunar Reconnaissance Orbiter. Its laser measurements are the source of the terrain heights used here, gridded at 20 m over everything within about 160 km of the south pole (to about 85°S), the Artemis III candidate regions and the other main south-polar sites (NASA Goddard PGDA), 240 m near the pole, 1 km out to 75°S, and for the rest of the Moon NASA’s LDEM_16 map (about 1.9 km; the skylines of listed sites were built from it) or, for points you pick, a copy averaged to about 3.8 km that the app downloads.',
  },
};

const made = new Set();

function ensurePopover(key) {
  const id = `gloss-${key}`;
  if (made.has(key) || document.getElementById(id)) return id;
  const g = GLOSSARY[key];
  const el = document.createElement('div');
  el.id = id;
  el.className = 'gloss-pop';
  el.setAttribute('popover', '');
  el.setAttribute('role', 'note');
  el.innerHTML = `<h4>${g.title}</h4><p>${g.text}</p>`;
  document.body.append(el);
  made.add(key);
  return id;
}

/** HTML for a "?" button that opens the definition of `key`. */
export function term(key) {
  const g = GLOSSARY[key];
  if (!g) return '';
  const id = ensurePopover(key);
  return `<button type="button" class="gloss" popovertarget="${id}" aria-label="What is ${g.title.replace(/"/g, '&quot;')}?">?</button>`;
}
