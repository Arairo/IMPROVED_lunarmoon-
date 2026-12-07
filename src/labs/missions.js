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
  context: 'Your lander has touched down at 89° S, next to the Shackleton crater. It runs on solar power, and the Sun skims the horizon all day. You have panels to set up.',
  predict: {
    prompt: 'Which way should a panel face to make the most power here?',
    options: [{ id: 'flat', label: 'Flat on the deck, facing up' }, { id: 'tilt', label: 'Tilted at 45°' }, { id: 'up', label: 'Standing upright' }, { id: 'same', label: 'It barely matters' }],
    answer: 'up',
    why: 'With the Sun about 1.5° above the horizon, light hits a flat panel almost edge-on, so it catches only about 3% of what an upright panel catches.',
  },
  levels: [
    {
      title: 'Power the lander',
      goal: 'Your 1.5 m² of panels make almost nothing as they are. Make at least 400 W right now, without changing the panel size.',
      reveal: ['mode'],
      setup: { latDeg: -89, areaM2: 1.5, effPct: 29, mode: 'horizontal', sunAzDeg: 0, compareGhost: false },
      check: (m) => m.latDeg <= -85 && m.watts >= 400,
      progress: (m) => ({ value: m.watts, target: 400, label: `${Math.round(m.watts)} W of 400 W` }),
      hint: 'Look at the picture: where is the Sun compared with your panel? Try each orientation.',
      explain: {
        prompt: 'Why does an upright panel do so much better here?',
        options: [
          { text: 'Sunlight arrives almost sideways, so an upright panel faces it head-on', correct: true, feedback: 'Yes. Power depends on the cosine of the angle between the panel and the sunlight: head-on gives 100%, edge-on gives nearly 0%.' },
          { text: 'Upright solar cells are more efficient', correct: false, feedback: 'The cells are the same. Only the angle to the Sun changed.' },
          { text: 'The Sun is brighter near the poles', correct: false, feedback: 'Sunlight is just as strong (about 1361 W per m²). The angle it arrives at is what changes.' },
          { text: 'Upright panels stay cooler', correct: false, feedback: 'Temperature matters a little for real cells, but this model only changes the angle.' },
        ],
      },
      recap: 'At the pole the Sun skims the horizon, so panels must stand upright to face it.',
      answer: 'Any upright panel (vertical tracking, fixed vertical or two-axis) facing the Sun: about 590 W.',
    },
    {
      title: 'Power through the whole day',
      goal: 'The Sun circles all the way round the horizon. Average at least 300 W over the whole cycle, with the smallest panel you can. Use Sweep Sun to watch a full cycle.',
      reveal: ['mode', 'area'],
      setup: { latDeg: -89, areaM2: 1.5, effPct: 29, mode: 'fixed_vertical', sunAzDeg: 0, compareGhost: false },
      check: (m) => m.latDeg <= -85 && m.avgW >= 300,
      progress: (m) => ({ value: m.avgW, target: 300, label: `${Math.round(m.avgW)} W average of 300 W` }),
      score: { label: 'Panel area', value: (m) => m.areaM2, better: 'lower', bestPossible: 1.5, format: (v) => `${v.toFixed(1)} m²` },
      hint: 'A fixed panel faces one direction. What happens when the Sun moves round behind it?',
      explain: {
        prompt: 'Why can a turning panel be so much smaller?',
        options: [
          { text: 'A fixed panel faces away from the Sun for much of the cycle; a turning one keeps facing it', correct: true, feedback: 'Right. Turning to follow the Sun around the horizon keeps the light head-on, so each square metre works all the time.' },
          { text: 'Turning panels catch light from both sides', correct: false, feedback: 'Panels here only collect on their front face.' },
          { text: 'Moving panels generate extra electricity', correct: false, feedback: 'Movement makes no electricity. It only keeps the panel pointed at the Sun.' },
        ],
      },
      recap: 'A panel that turns to follow the Sun around the horizon needs much less area (1.5 m² instead of 2.5 m²).',
      answer: 'Vertical tracking or two-axis with 1.5 m² (about 320 W average). Fixed upright needs 2.5 m².',
    },
    {
      title: 'Now land at the equator',
      goal: 'Apollo 11 landed near the equator, where the Sun climbs high overhead. With no moving parts (no tracking), average at least 300 W with the smallest panel.',
      reveal: ['mode', 'area'],
      setup: { latDeg: 0, areaM2: 4, effPct: 29, mode: 'fixed_vertical', sunAzDeg: 0, compareGhost: false },
      check: (m) => Math.abs(m.latDeg) <= 5 && (m.mode === 'horizontal' || m.mode === 'fixed_vertical') && m.avgW >= 300,
      progress: (m) => ({ value: (m.mode === 'horizontal' || m.mode === 'fixed_vertical') ? m.avgW : 0, target: 300, label: (m.mode === 'horizontal' || m.mode === 'fixed_vertical') ? `${Math.round(m.avgW)} W average of 300 W` : 'Choose a panel with no moving parts' }),
      score: { label: 'Panel area', value: (m) => m.areaM2, better: 'lower', bestPossible: 2.5, format: (v) => `${v.toFixed(1)} m²` },
      hint: 'Where is the Sun for most of the day at the equator: near the horizon, or high up?',
      explain: {
        prompt: 'Why does a flat panel win at the equator but lose at the pole?',
        options: [
          { text: 'At the equator the Sun passes high overhead, so a panel facing up meets it head-on', correct: true, feedback: 'Exactly. The best panel faces where the Sun spends its time: overhead at the equator, along the horizon at the pole.' },
          { text: 'There is more sunlight at the equator', correct: false, feedback: 'Each square metre facing the Sun gets the same light. Only the Sun’s path across the sky differs.' },
          { text: 'Flat panels work better in heat', correct: false, feedback: 'This model has no temperature effect; the angle explains it.' },
        ],
      },
      recap: 'At the equator the Sun goes overhead, so flat panels win. That is why Apollo-era designs used flat arrays and polar landers use upright ones.',
      answer: 'Horizontal (flat) with 2.5 m² (about 370 W average). Fixed vertical cannot reach 300 W.',
    },
  ],
  debrief: {
    answer: 'Stand the panels upright and turn them to follow the Sun around the horizon. At 89° S that collects about 65 times more energy per square metre than a flat panel.',
    mission: 'Lockheed Martin is developing vertical solar arrays for the lunar south pole that unfold to about 20 m tall (<a href="https://www.lockheedmartin.com/en-us/news/features/2025/powering-the-moon--vertical-solar-arrays-charge-the-way-.html" target="_blank" rel="noopener">Lockheed Martin</a>), to catch the low Sun and rise above nearby shadows.',
    planner: { label: 'Try panel types in the planner (Settings → Spacecraft assumptions)', href: './#pro' },
  },
  freePlay: { latDeg: -89, areaM2: 2, mode: 'vertical_tracking', compareGhost: true },
  teacher: {
    goal: 'Power from a panel depends on the cosine of the angle between the panel and the sunlight, so the best orientation depends on where the Sun is in the sky.',
    misconceptions: ['Solar panels should always face up.', 'Sunlight is weaker near the poles (it is the same; only the angle changes).', 'More area always beats better pointing.'],
    discuss: ['Where would you put a panel on Mars at 45° latitude?', 'Why might a real polar array also need to be tall?'],
    assumptions: 'Simplified Sun path: at high latitudes the Sun’s elevation varies ±1.5° around the horizon over the cycle, so part of the cycle is dark. 29% cells; 1361 W/m². Real missions add dust, temperature and tracking-motor costs.',
  },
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
