// Mission content for the Classroom Labs (engine: src/labs/challenge.js; labs 3-12 are in
// extraMissions.js).
//
// A mission is plain data plus small check functions over the metrics the lab reports
// with ctx.setMetrics(). Keep goals free of the answer: say what to achieve, never which
// setting to use. Work out targets and "bestPossible" with the lab's own model, and write
// the numbers in the comment above the mission so they can be checked.

import { HORIZON_NUMBERS as HN } from './horizonNumbers.js';

// Horizons numbers come from the terrain data (tools/labs_numbers.mjs, rerun by the terrain
// rebuild), so the text always matches what the lab shows.
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const sunnyMonths = HN.ridgeLit.map((v, i) => [MONTH_NAMES[i], v]).filter(([, v]) => v >= 80);
const darkestMonths = HN.ridgeLit.map((v, i) => [MONTH_NAMES[i], v]).sort((a, b) => a[1] - b[1]).slice(0, 2).sort((a, b) => MONTH_NAMES.indexOf(a[0]) - MONTH_NAMES.indexOf(b[0]));
const darkSite = Object.entries(HN.octLit).find(([, v]) => v === 0)?.[0] ?? 'shackleton';

// Mission (lab 1). Targets and "best possible" values were
// worked out with this lab's own model: at 89° S, 1 m² of 29% cells averages 214 W over
// the Sun cycle when it tracks the Sun, 126 W fixed upright, 3 W flat; at the equator,
// flat 148 W, fixed upright 43 W.
export const SOLAR_MISSION = {
  question: 'At the south pole the Sun never climbs more than a degree or two. How do you get the most energy from your solar panels?',
  context: 'Your lander has touched down at 89° S, next to the Shackleton crater. It runs on solar power, and the Sun skims the horizon all day.',
  levels: [
    {
      title: 'Catch the sideways Sun',
      goal: 'Your 1.5 m² roof panel barely makes 15 W at −89° S. Make at least 400 W right now without making the panel any bigger.',
      setup: { latDeg: -89, areaM2: 1.5, effPct: 29, mode: 'horizontal', sunAzDeg: 0, compareGhost: true },
      check: (m) => m.latDeg <= -85 && m.areaM2 <= 1.5 && m.watts >= 400,
      progress: (m) => ({
        value: m.areaM2 <= 1.5 ? m.watts : 0,
        target: 400,
        label: m.areaM2 <= 1.5 ? `${Math.round(m.watts)} W of 400 W needed` : 'Keep panel area ≤ 1.5 m²',
      }),
      hint: 'Look at the sunlight beams and the angle θ on the lander. Try another panel orientation.',
      diagnose: (m) => {
        if (m.areaM2 > 1.5) {
          return { tone: 'warn', title: 'Keep panel size at 1.5 m²', text: 'Bigger wings always make more Watts — keep area ≤ 1.5 m² and fix the angle.' };
        }
        if (m.latDeg <= -75 && m.mode === 'horizontal') {
          return {
            tone: 'bad',
            title: 'Light is skimming across the flat roof',
            text: `At ${Math.abs(m.latDeg)}° S the Sun is just ${m.sunEl.toFixed(1)}° up, so rays hit a flat panel at ${Math.round(90 - m.sunEl)}° off-normal (${Math.round(m.cos * 100)}% catch).`,
          };
        }
        if (m.watts < 400) {
          return { tone: 'info', title: 'Facing away from the Sun', text: 'The panel is turned away from the current Sun azimuth — sweep the Sun toward 0° or use tracking.' };
        }
        return null;
      },
      recap: 'OHH: At the pole, sunlight arrives nearly sideways (~1.5° up), so standing the panel upright catches it head-on (592 W vs 15 W).',
      answer: 'Any upright panel (vertical tracking, fixed vertical, or two-axis) facing the Sun: ~592 W.',
    },
    {
      title: 'Survive the full 360° Sun loop',
      goal: 'The Sun circles all 360° around the horizon. Average at least 300 W over the whole cycle with a 1.5 m² panel — press Sweep Sun to see what breaks.',
      setup: { latDeg: -89, areaM2: 1.5, effPct: 29, mode: 'fixed_vertical', sunAzDeg: 0, compareGhost: true },
      check: (m) => m.latDeg <= -85 && m.areaM2 <= 1.5 && m.avgW >= 300,
      progress: (m) => ({
        value: m.areaM2 <= 1.5 ? m.avgW : 0,
        target: 300,
        label: m.areaM2 <= 1.5 ? `${Math.round(m.avgW)} W cycle average (need 300 W)` : 'Keep panel area ≤ 1.5 m²',
      }),
      score: { label: 'Panel area', value: (m) => m.areaM2, better: 'lower', bestPossible: 1.5, format: (v) => `${v.toFixed(1)} m²` },
      hint: 'Watch what happens on the 360° graph when the Sun swings past Az 90° behind a fixed panel.',
      diagnose: (m) => {
        if (m.areaM2 > 1.5) {
          return { tone: 'warn', title: 'Keep panel size at 1.5 m²', text: 'Solve this with orientation rather than oversizing the panel.' };
        }
        if (m.mode === 'fixed_vertical' && m.latDeg <= -75) {
          return {
            tone: 'warn',
            title: m.watts < 10 ? 'Sun just moved behind the fixed wing!' : 'Fixed upright wing goes dead half the cycle',
            text: m.watts < 10
              ? 'From Az 90° to 270° the Sun shines on the dark backplate — output drops to 0 W.'
              : 'At Az 0° it looks fine (592 W), but press Sweep Sun: as soon as the Sun circles behind it, power collapses to 0 W.',
          };
        }
        if (m.mode === 'horizontal') {
          return { tone: 'bad', title: 'Flat panel stays starved all cycle', text: 'Only ~5 W average — compare against the dashed ghost curve on the graph.' };
        }
        return null;
      },
      recap: 'OHH: A fixed upright wall goes dark whenever the Sun passes behind it; rotating to track the Sun keeps every square metre working all cycle.',
      answer: 'Vertical tracking or two-axis with 1.5 m² (~321 W average).',
    },
    {
      title: 'Now land Apollo 11 at the Equator',
      goal: 'Near the equator the Sun climbs high overhead. With zero moving parts (no tracking motors), average at least 300 W with the smallest panel you can.',
      setup: { latDeg: 0, areaM2: 4, effPct: 29, mode: 'fixed_vertical', sunAzDeg: 75, compareGhost: true },
      check: (m) => Math.abs(m.latDeg) <= 5 && (m.mode === 'horizontal' || m.mode === 'fixed_vertical') && m.avgW >= 300,
      progress: (m) => ({
        value: (m.mode === 'horizontal' || m.mode === 'fixed_vertical') ? m.avgW : 0,
        target: 300,
        label: (m.mode === 'horizontal' || m.mode === 'fixed_vertical') ? `${Math.round(m.avgW)} W cycle average (need 300 W)` : 'Pick an orientation with no tracking motors',
      }),
      score: { label: 'Panel area', value: (m) => m.areaM2, better: 'lower', bestPossible: 2.5, format: (v) => `${v.toFixed(1)} m²` },
      hint: 'Look where the Sun is at the equator: overhead at noon, not along the horizon!',
      diagnose: (m) => {
        if (m.mode === 'vertical_tracking' || m.mode === 'two_axis') {
          return { tone: 'info', title: 'No moving tracking motors here', text: 'Apollo 11 avoided tracking gimbals in lunar dust. Test Horizontal vs Fixed vertical!' };
        }
        if (m.mode === 'fixed_vertical') {
          return { tone: 'warn', title: 'Overhead Sun misses an upright wall', text: 'At high noon the Sun shines straight down parallel to a vertical wall (~0 W at noon, 171 W average even at 4 m²).' };
        }
        return null;
      },
      recap: 'OHH: The exact same rule flips at 0°! Overhead Sun hits a flat roof head-on, which is why Apollo used flat panels while polar landers stand upright.',
      answer: 'Horizontal (flat) with 2.5 m² (~370 W average).',
    },
  ],
  diagnose: (m) => {
    if (Math.abs(m.latDeg) >= 75 && m.mode === 'horizontal') {
      return { tone: 'warn', title: 'Polar grazing angle', text: `Sun sits at ${m.sunEl.toFixed(1)}° — flat panels catch only ${Math.round(m.cos * 100)}% of direct light.` };
    }
    if (Math.abs(m.latDeg) <= 10 && m.mode === 'fixed_vertical' && m.sunEl > 60) {
      return { tone: 'info', title: 'Sun overhead at equator', text: `At ${m.sunEl.toFixed(0)}° Sun height, a vertical wall gets only ${Math.round(m.cos * 100)}% — try laying it flat!` };
    }
    return null;
  },
  debrief: {
    answer: 'Stand panels upright and rotate them at the poles (~65× more energy per m² than flat), but lay them flat at the equator where the Sun climbs overhead.',
    mission: 'Lockheed Martin is developing vertical solar arrays for the lunar south pole that unfold to about 20 m tall (<a href="https://www.lockheedmartin.com/en-us/news/features/2025/powering-the-moon--vertical-solar-arrays-charge-the-way-.html" target="_blank" rel="noopener">Lockheed Martin</a>), catching low-angle sunlight above nearby shadows.',
    planner: { label: 'Try panel types in the planner', href: './#pro' },
  },
  freePlay: { latDeg: -89, areaM2: 2, mode: 'vertical_tracking', sunAzDeg: 0, compareGhost: true },
};


export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
// Mission (lab 2). Its numbers (sunlight by month, the January mast, the dark site in
// October) come from HORIZON_NUMBERS, regenerated from the terrain data by
// tools/labs_numbers.mjs whenever the terrain is rebuilt.
export const HORIZON_MISSION = {
  question: 'Why can a ridge near the south pole be lit for weeks while a crater floor nearby never sees the Sun? And how much light does a taller mast buy?',
  context: 'You are choosing where a solar-powered rover can survive. Near the pole the Sun circles the horizon, so every hill matters. The skyline here comes from NASA’s laser measurements of the real terrain.',
  predict: {
    prompt: 'Over a month, which spot gets more sunlight: a ridge next to the south pole, or Apollo 11’s site at the equator?',
    options: [{ id: 'ridge', label: 'The polar ridge, always' }, { id: 'eq', label: 'The equator, always' }, { id: 'same', label: 'About the same' }, { id: 'season', label: 'It depends on the time of year' }],
    answer: 'season',
    why: `At the equator every site gets about half of each month in sunlight. Near the pole it swings with the seasons: in 2027 the ridge goes from about ${darkestMonths[0][1]}% (${darkestMonths.map((x) => x[0]).join(' and ')}) to ${Math.max(...HN.ridgeLit)}% at best.`,
  },
  levels: [
    {
      title: 'Find the light',
      goal: `From 1 March the Connecting Ridge is lit only ${HN.ridgeLit[2]}% of the time, about the same as Apollo 11’s site at the equator (${HN.a11March}%). Find a month when the ridge is lit more than 80% of the time.`,
      reveal: ['month'],
      setup: { siteId: 'ridge', mastM: 2, month: 2, dayOffset: 0, show2mGhost: false },
      check: (m) => m.siteId === 'ridge' && m.litFraction >= 0.8,
      progress: (m) => ({ value: m.litFraction, target: 0.8, label: `${Math.round(m.litFraction * 100)}% of the month in sunlight (need 80%)` }),
      score: { label: 'Sunlight', value: (m) => m.litFraction, better: 'higher', bestPossible: 0.995, format: (v) => `${Math.round(v * 100)}%` },
      hint: 'Try months spread through the year. Is there a "summer" at the south pole?',
      explain: {
        prompt: 'Why does the time of year matter so much at the pole?',
        options: [
          { text: 'The Moon’s axis is tilted about 1.5°, so for half the year the Sun circles a little higher over the south pole', correct: true, feedback: 'Yes. A degree and a half sounds tiny, but when the Sun only just skims the horizon, it decides whether the Sun clears the nearby hills.' },
          { text: 'The Moon is closer to the Sun in some months', correct: false, feedback: 'The Earth–Moon distance from the Sun changes by about 3%, which barely matters. The tilt of the Moon’s axis is what changes the Sun’s height.' },
          { text: 'Earth blocks the Sun in the other months', correct: false, feedback: 'Earth only blocks the Sun during rare eclipses, a few hours at a time (see the Eclipse lab).' },
        ],
      },
      recap: `Polar sunlight depends on the season: in 2027 the ridge is lit up to ${Math.max(...HN.ridgeLit)}% in its sunniest months, but only about ${darkestMonths[0][1]}% in ${darkestMonths.map((x) => x[0]).join(' and ')}.`,
      answer: sunnyMonths.map(([m, v]) => `${m} (${v}%)`).join(', ') + '.',
    },
    {
      title: 'The 50-hour rule',
      goal: `From 1 January the ridge’s longest dark spell is ${HN.janDark2m} hours. A VIPER-class rover can survive only about 50 hours in the dark. Find the shortest mast that keeps every dark spell under 50 hours.`,
      reveal: ['mast'],
      setup: { siteId: 'ridge', mastM: 2, month: 0, dayOffset: 0, show2mGhost: true },
      // Judged on the hours shown (49.8 h reads as 50 h, so it doesn't count).
      check: (m) => m.siteId === 'ridge' && m.month === 0 && Math.round(m.longestDarkH) < 50,
      progress: (m) => ({ value: m.month === 0 ? Math.max(0, HN.janDark2m - Math.round(m.longestDarkH)) : 0, target: HN.janDark2m - 49, label: m.month === 0 ? `Longest dark spell: ${Math.round(m.longestDarkH)} h (must be under 50 h)` : 'This challenge is about January: set the month back' }),
      score: { label: 'Mast height', value: (m) => m.mastM, better: 'lower', bestPossible: HN.mast, format: (v) => `${v.toFixed(1)} m` },
      hint: 'Watch the dashed 2 m skyline as you raise the mast. Which hills drop below the Sun’s path first?',
      explain: {
        prompt: 'Why does a taller mast help so much?',
        options: [
          { text: 'From higher up, nearby hills sit lower in the sky, so the low Sun clears them sooner', correct: true, feedback: 'Right. Raising the eye lowers the skyline, and near the pole even a tenth of a degree decides whether the Sun is up.' },
          { text: 'A taller mast is closer to the Sun', correct: false, feedback: 'Twenty metres closer out of 150 million km makes no difference. It is about seeing over the hills.' },
          { text: 'Tall masts reflect extra light onto the panels', correct: false, feedback: 'There is no reflection in this model. Height only changes what the panel can see.' },
        ],
      },
      recap: `Height buys light: a ${HN.mast} m mast cuts the ridge’s longest January darkness from ${HN.janDark2m} hours to under 50.`,
      answer: `${HN.mast} m (${HN.mastDarkH} h). At ${HN.mast - 0.5} m the longest dark spell is still ${HN.prevDarkH} h.`,
    },
    {
      title: 'Where the Sun never reaches',
      goal: 'From 1 October the ridge is lit all month long. Find a place nearby where the Sun does not shine at all, even now. That is where water ice could hide.',
      reveal: ['site'],
      setup: { siteId: 'ridge', mastM: 2, month: 9, dayOffset: 0, show2mGhost: false },
      check: (m) => m.litFraction === 0,
      progress: (m) => ({ value: m.litFraction === 0 ? 1 : 0, target: 1, label: `${Math.round(m.litFraction * 100)}% of the month in sunlight` }),
      hint: 'Ridges catch light. Where would the Sun, never more than a degree or two up, never reach?',
      explain: {
        prompt: 'Why could ice survive there for billions of years?',
        options: [
          { text: 'The floor sits below the crater rim, so a Sun that never climbs higher than a degree or two cannot clear it, and it stays colder than about −170 °C', correct: true, feedback: 'Exactly. These "cold traps" never warm up, so ice that lands there does not evaporate. LCROSS found water in one of them, Cabeus, in 2009.' },
          { text: 'It is always night at the south pole', correct: false, feedback: 'The ridge next door is lit all month. It is the shape of the ground, not the pole itself.' },
          { text: 'Ice is heavy and sinks into craters', correct: false, feedback: 'Ice reaches crater floors as vapour (from comets and the solar wind) and freezes where it is coldest.' },
        ],
      },
      recap: 'Crater floors near the pole never see the Sun: cold traps where water ice can last for billions of years.',
      answer: `${darkSite === 'shackleton' ? 'Shackleton crater floor' : darkSite}: 0% sunlight.`,
    },
  ],
  debrief: {
    answer: 'Height and season. A high ridge near the pole can be lit for months on end in summer, while a crater floor a few kilometres away never sees the Sun. A taller mast adds light by seeing over the nearby hills.',
    mission: 'NASA planned VIPER’s drives around “safe havens”: high spots where slivers of sunlight still reach the rover, because it cannot last more than about 50 hours in the dark (<a href="https://science.nasa.gov/mission/viper/in-depth" target="_blank" rel="noopener">NASA VIPER</a>).',
    planner: { label: 'Check any site month by month in the planner', href: './#pro' },
  },
  freePlay: { siteId: 'ridge', mastM: 2, month: 2, show2mGhost: true },
  teacher: {
    goal: 'Near the poles, whether the Sun is visible depends on the local skyline, the observer’s height and the season, not just on latitude.',
    misconceptions: ['The poles are always dark (or always lit).', 'Height helps because you get closer to the Sun.', 'Seasons on the Moon don’t matter because its tilt is so small.'],
    discuss: ['Why would a lander team pick a ridge over a crater floor, and a scientist the opposite?', 'What else could you do instead of building a taller mast?'],
    assumptions: 'Sunlit share over 30 days from the 1st of each month of 2027. Skylines from NASA LOLA terrain; heights other than 2 m use an approximate correction in this lab. Real rovers also need Earth in view to be driven.',
  },
};
