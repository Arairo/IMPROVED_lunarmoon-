// Inquiry missions for labs 3–12 (engine: src/labs/challenge.js).
// Goals state what to achieve, never which setting to choose.

export const COMMS_MISSION = {
  question: 'Why does a polar lander lose radio contact with Earth even when it sits on the Moon’s near side?',
  context: 'Your lander is perched on the Connecting Ridge near the south pole. Earth hovers near the horizon, and you need a clean 2,000 kbps science downlink.',
  predict: {
    prompt: 'Even on the near side of the Moon, why can direct-to-Earth radio drop out at the south pole?',
    options: [
      { id: 'wobble', label: 'Earth wobbles ±7° (libration) behind nearby crater rims' },
      { id: 'dark', label: 'Radio waves cannot travel through lunar night' },
      { id: 'spin', label: 'The Moon spins too fast to track with a ground dish' },
      { id: 'never', label: 'It never drops out on the near side' },
    ],
    answer: 'wobble',
    why: 'Optical libration makes Earth bob above and below the polar skyline over 28 days, so ridges slice the line of sight.',
  },
  levels: [
    {
      title: 'Clear the horizon',
      goal: 'On Day 1, Earth is near the horizon. Find a time in the month when Earth sits cleanly above the skyline with at least +3 dB link margin at 256 kbps.',
      reveal: ['day'],
      setup: { siteId: 'ridge', preset: 's_mga', kbps: 256, dayOffset: 0 },
      check: (m) => m.siteId === 'ridge' && m.los && m.margin >= 3,
      progress: (m) => ({ value: m.los ? Math.max(0, m.margin + 10) : 0, target: 13, label: m.los ? `Margin ${m.margin.toFixed(1)} dB (need +3.0 dB)` : 'Line of sight blocked' }),
      hint: 'Scrub the 28-day timeline on the stage until Earth rises well above the ridge.',
      explain: {
        prompt: 'Why did waiting a few days restore the link?',
        options: [
          { text: 'Lunar libration tilted the Moon’s pole toward Earth, lifting Earth above the ridge', correct: true, feedback: 'Yes. Libration shifts Earth’s apparent elevation by several degrees over each 27.3-day orbit.' },
          { text: 'Earth moved closer to the Moon by half', correct: false, feedback: 'Earth’s distance changes by ~13% between perigee and apogee, not enough to explain a total blockage.' },
          { text: 'The Sun illuminated the antenna', correct: false, feedback: 'Radio line-of-sight depends on terrain geometry, not sunlight.' },
        ],
      },
      recap: 'Earth’s 28-day libration lifts it above and drops it below polar ridges.',
      answer: 'Scrub to roughly Day 6–15 at Connecting Ridge so Earth clears the skyline (+3 dB margin).',
    },
    {
      title: 'High-rate science downlink',
      goal: 'Deliver science data at 2,000 kbps or more with at least +20 dB of margin, so the link still closes when a 5 m university dish listens instead of NASA’s 34 m one.',
      reveal: ['preset', 'kbps'],
      // At 2,000 kbps the presets give about 5, 15 and 29 dB. A 5 m dish gathers 16.7 dB less
      // than a 34 m one (same receiver noise), so 20 dB leaves the usual 3 dB.
      setup: { siteId: 'ridge', preset: 's_mga', kbps: 2000, dayOffset: 10 },
      check: (m) => m.los && m.kbps >= 2000 && m.margin >= 20,
      progress: (m) => ({ value: m.los && m.kbps >= 2000 ? Math.max(0, m.margin) : 0, target: 20, label: m.los ? `Margin ${m.margin.toFixed(1)} dB at ${m.kbps} kbps (need +20 dB)` : 'Line of sight blocked' }),
      score: { label: 'Margin', value: (m) => (m.los ? m.margin : -20), better: 'higher', bestPossible: 28.9, format: (v) => `${v.toFixed(1)} dB` },
      hint: 'Compare the antenna/frequency presets—higher gain focuses the beam toward Earth.',
      explain: {
        prompt: 'Why does a higher-gain X-band dish allow much faster data rates?',
        options: [
          { text: 'It focuses transmitted power into a tighter beam toward Earth, raising received energy per bit', correct: true, feedback: 'Right. Higher antenna gain offsets free-space path loss over 384,000 km.' },
          { text: 'X-band waves travel faster than the speed of light', correct: false, feedback: 'All radio bands travel at c (~1.28 s one-way to Earth).' },
          { text: 'Higher frequency avoids gravity', correct: false, feedback: 'Gravity does not attenuate RF link margin here; beam focus and bandwidth do.' },
        ],
      },
      recap: 'The high-gain X-band dish adds about 14 dB over medium-gain S-band: room for faster data or a much smaller ground dish.',
      answer: 'Use the high-gain X-band preset at ≥ 2,000 kbps while Earth has line of sight (about +29 dB; S-band stops near +15 dB).',
    },
    {
      title: 'The far-side blackout',
      goal: 'Find a landing site in the list where Earth is permanently invisible—no matter what antenna or day you pick.',
      reveal: ['site'],
      setup: { siteId: 'ridge', preset: 'x_hga', kbps: 256, dayOffset: 10 },
      check: (m) => !m.los && m.siteId === 'ce4',
      progress: (m) => ({ value: !m.los ? 1 : 0, target: 1, label: m.los ? 'Earth is still visible here' : 'Permanent far-side blackout verified' }),
      hint: 'Because the Moon is tidally locked, one hemisphere never faces Earth.',
      explain: {
        prompt: 'How do far-side missions like Chang’e 4 talk to Earth?',
        options: [
          { text: 'Through a relay orbiter (such as Queqiao at Earth–Moon L2) that can see both the landing site and Earth', correct: true, feedback: 'Exactly. Without a relay satellite, the entire Moon blocks direct radio signals.' },
          { text: 'By bouncing signals off the solar wind', correct: false, feedback: 'Deep-space S/X-band links require clear line of sight.' },
          { text: 'By drilling a cable through the Moon', correct: false, feedback: 'A relay orbiter provides the communication bridge.' },
        ],
      },
      recap: 'Far-side sites never see Earth, requiring a relay satellite for every command and science packet.',
      answer: 'Chang’e 4 (Von Kármán crater on the far side): Earth is always blocked.',
    },
  ],
  debrief: {
    answer: 'Near the poles, Earth wobbles ±7° across local mountains due to libration; high-gain dishes recover megabit links when clear, while far-side sites require an orbital relay.',
    mission: 'China’s Chang’e 4 and Chang’e 6 relied on the Queqiao relay satellites, and NASA’s Lunar Relay Services will provide continuous south-pole coverage for Artemis.',
  },
  freePlay: { siteId: 'ridge', preset: 'x_hga', kbps: 512, dayOffset: 10 },
  teacher: {
    goal: 'Radio links depend on terrain line-of-sight, libration geometry, 1/d² path loss, and antenna gain.',
    misconceptions: ['Near-side sites always have Earth in view.', 'Higher data rates cost no extra signal margin.'],
    discuss: ['Why is a 1.28 s one-way light time (~2.6 s round-trip) tricky for driving a rover from Houston?'],
    assumptions: 'DSN 34 m ground stations + free-space path loss + terrain knife-edge grazing penalty.',
  },
};

export const BATTERY_MISSION = {
  question: 'Why does a lunar rover need a vastly larger battery at the equator than on a sunny polar ridge?',
  context: 'You are sizing the energy-storage system for a 100 W scientific payload to survive a full 30-day lunar cycle without freezing.',
  predict: {
    prompt: 'Roughly how much battery capacity does a 100 W rover need to survive a 14-day equatorial night?',
    options: [
      { id: 'small', label: 'Under 5 kWh' },
      { id: 'med', label: 'Around 10–15 kWh' },
      { id: 'large', label: 'Over 30 kWh' },
      { id: 'zero', label: 'None, solar panels store energy' },
    ],
    answer: 'large',
    why: '14 days = 336 hours of darkness. At 100 W, 336 h × 0.1 kW = 33.6 kWh before accounting for discharge losses.',
  },
  levels: [
    {
      title: 'Survive the polar ridge',
      goal: 'At Connecting Ridge with a 120 W load, keep battery SOC ≥ 20% for all 30 days using the smallest battery you can (≤ 20 kWh).',
      reveal: ['cap'],
      setup: { siteId: 'ridge', loadW: 120, capKwh: 8, effPct: 95 },
      check: (m) => m.siteId === 'ridge' && m.hoursEmpty === 0 && m.minPct >= 20 && m.capKwh <= 20,
      progress: (m) => ({ value: m.hoursEmpty === 0 ? m.minPct : 0, target: 20, label: m.hoursEmpty > 0 ? `Ran empty for ${m.hoursEmpty.toFixed(1)} h` : `Min SOC ${m.minPct}% (need ≥ 20%)` }),
      score: { label: 'Battery size', value: (m) => m.capKwh, better: 'lower', bestPossible: 18, format: (v) => `${v} kWh` },
      hint: 'Watch the bottom green SOC curve—raise capacity just until the lowest dip stays at or above the 20% dashed line.',
      explain: {
        prompt: 'Why can a modest battery keep a polar rover alive for 30 days?',
        options: [
          { text: 'Dark shadows on the ridge only last a few days at a time instead of two full weeks', correct: true, feedback: 'Yes! Short shadow intervals mean the battery recharges frequently.' },
          { text: 'Solar panels generate power in the dark at the pole', correct: false, feedback: 'Solar panels drop to 0 W whenever the Sun is blocked.' },
          { text: 'Cold temperatures increase battery capacity', correct: false, feedback: 'Cold actually hurts real batteries; short shadow duration is why less storage is needed.' },
        ],
      },
      recap: 'On a polar ridge, short shadow spells keep required battery size modest (~18 kWh for 120 W).',
      answer: '18 kWh keeps min SOC ≥ 20% with 0 hours empty at Connecting Ridge.',
    },
    {
      title: 'Survive a 14-day equatorial night',
      goal: 'Move to an equatorial landing site (Apollo 11) and size a battery that keeps ≥ 20% reserve through the two-week night at 80 W load.',
      reveal: ['site', 'load', 'cap'],
      setup: { siteId: 'a11', loadW: 80, capKwh: 12, effPct: 95 },
      check: (m) => m.siteId === 'a11' && m.hoursEmpty === 0 && m.minPct >= 20,
      progress: (m) => ({ value: m.hoursEmpty === 0 ? m.minPct : 0, target: 20, label: m.hoursEmpty > 0 ? `Empty ${m.hoursEmpty.toFixed(1)} h` : `Min SOC ${m.minPct}% (need ≥ 20%)` }),
      score: { label: 'Battery size', value: (m) => m.capKwh, better: 'lower', bestPossible: 30, format: (v) => `${v} kWh` },
      hint: 'Lower the load or raise battery capacity—14 days × 24 hours is ~350 hours of darkness.',
      explain: {
        prompt: 'Why did the required battery jump dramatically compared to the polar ridge?',
        options: [
          { text: 'Equatorial lunar night lasts ~354 hours continuously without sunlight', correct: true, feedback: 'Correct. Continuous energy E = P × t scales linearly with shadow duration.' },
          { text: 'The Sun is weaker at the equator', correct: false, feedback: 'Daytime power is actually strong at the equator; the 14-day night is the bottleneck.' },
          { text: 'Batteries leak faster near the equator', correct: false, feedback: 'Self-discharge is not driving this; continuous 14-day demand is.' },
        ],
      },
      recap: 'A 14-day equatorial night demands ~30+ kWh even for an 80 W rover—huge mass for a lander.',
      answer: 'At Apollo 11 (80 W, 95% eff), 30 kWh is needed to stay ≥ 20% SOC.',
    },
    {
      title: 'The round-trip tax',
      goal: 'Return to Connecting Ridge (120 W, 15 kWh). Lower one-way battery efficiency until heat losses cause the battery to run completely empty.',
      reveal: ['eff'],
      setup: { siteId: 'ridge', loadW: 120, capKwh: 15, effPct: 95 },
      check: (m) => m.effPct <= 82 && m.hoursEmpty > 0,
      progress: (m) => ({ value: m.hoursEmpty > 0 ? 1 : 0, target: 1, label: m.hoursEmpty > 0 ? `Empty ${m.hoursEmpty.toFixed(1)} h` : 'Battery still surviving' }),
      hint: 'Slide one-way efficiency downward; energy is lost both charging and discharging (η²).',
      explain: {
        prompt: 'Why does lowering one-way efficiency from 95% to 75% hurt so severely?',
        options: [
          { text: 'Energy is lost as heat both going in and coming out, so round-trip efficiency is η² (~56%)', correct: true, feedback: 'Exactly. Round-trip losses compound multiplicatively.' },
          { text: 'Efficiency reduces the solar panel wattage directly', correct: false, feedback: 'Solar output stays the same; less of it survives storage.' },
          { text: 'Load wattage increases automatically', correct: false, feedback: 'Load stays constant; wasted heat drains the usable reserve.' },
        ],
      },
      recap: 'Round-trip battery losses (η²) waste energy both charging and discharging.',
      answer: 'Lowering one-way efficiency below ~80% causes hours empty > 0.',
    },
  ],
  debrief: {
    answer: 'Energy needed equals power × dark duration. Polar ridges have short shadows (~few days), while the equator has a ~354-hour night that makes batteries prohibitively heavy.',
    mission: 'This is why Apollo lunar rovers were single-day vehicles and why modern polar rovers target ridges with short dark spells—or carry radioisotope heaters.',
  },
  freePlay: { siteId: 'ridge', loadW: 120, capKwh: 10, effPct: 95 },
  teacher: {
    goal: 'Conservation of energy: ΔE = (P_in − P_out)·Δt with charging/discharging round-trip losses.',
    misconceptions: ['A 100 W load needs a 100 Wh battery for night.', 'One-way efficiency equals round-trip efficiency.'],
    discuss: ['Why do radioisotope power systems (MMRTGs) solve the 14-day night problem?'],
    assumptions: '30-day LOLA-derived solar series starting March 2027; constant load; symmetric charge/discharge efficiency.',
  },
};

export const ROCKET_MISSION = {
  question: 'Why does adding a bit of extra payload or Δv force a rocket to carry vastly more fuel?',
  context: 'You are designing a lunar lander mission. Your launch vehicle fairing caps total wet mass (lander + fuel) at 3,000 kg.',
  predict: {
    prompt: 'If you double the required Δv of a spacecraft, what happens to the propellant mass needed?',
    options: [
      { id: 'double', label: 'It exactly doubles' },
      { id: 'exp', label: 'It more than doubles (grows exponentially)' },
      { id: 'half', label: 'It increases by half' },
      { id: 'same', label: 'It stays the same if Isp is constant' },
    ],
    answer: 'exp',
    why: 'In the Tsiolkovsky Rocket Equation, fuel itself has mass that must be accelerated—causing exponential growth.',
  },
  levels: [
    {
      title: 'Fit inside the 3,000 kg fairing',
      goal: 'Deliver at least 1,200 kg of dry lander mass to the Moon while keeping total wet mass ≤ 3,000 kg.',
      reveal: ['dry', 'isp'],
      // Lander Δv 2.87 km/s: 1,200 kg dry weighs 3,278 kg wet at 300 s and first fits at 330 s;
      // the most that fits at all is 1,500 kg, from 440 s (test/labsMissions.spec.js).
      setup: { route: 'direct', launchSite: 'ksc', dryKg: 1200, isp: 300 },
      check: (m) => m.dryKg >= 1200 && m.wetKg <= 3000,
      progress: (m) => ({ value: m.dryKg >= 1200 ? Math.max(0, 4000 - m.wetKg) : 0, target: 1000, label: `Wet mass ${Math.round(m.wetKg)} kg (cap 3,000 kg)` }),
      score: { label: 'Dry mass', value: (m) => m.dryKg, better: 'higher', bestPossible: 1500, format: (v) => `${v.toLocaleString('en-GB')} kg` },
      hint: 'Watch the wet mass readout as you raise Engine Isp (exhaust velocity).',
      explain: {
        prompt: 'Why did raising Isp shrink propellant mass so dramatically?',
        options: [
          { text: 'Isp sits in the denominator of the exponent Δv / (g₀·Isp), so higher exhaust velocity slashes fuel exponentially', correct: true, feedback: 'Yes! Higher Isp means every kilogram of propellant delivers more momentum.' },
          { text: 'Higher Isp makes the Moon’s gravity weaker', correct: false, feedback: 'Lunar gravity and Δv stay fixed; engine efficiency improves.' },
          { text: 'High-Isp engines burn slower without needing tanks', correct: false, feedback: 'Tanks are still needed, just much smaller ones.' },
        ],
      },
      recap: 'Higher engine Isp cuts propellant mass exponentially via the Rocket Equation.',
      answer: 'At 1,200 kg dry mass on the Direct route, an Isp of 330 s or more keeps wet mass ≤ 3,000 kg. The most that fits is 1,500 kg, from 440 s.',
    },
    {
      title: 'Borrow Earth’s spin',
      goal: 'Keep your pad near Earth’s equator: find a launch site that gives the largest free Earth-spin velocity boost (≥ 0.413 km/s).',
      reveal: ['pad'],
      setup: { route: 'direct', launchSite: 'tnsc', dryKg: 700, isp: 320 },
      check: (m) => m.spinBoostKms >= 0.413,
      progress: (m) => ({ value: m.spinBoostKms, target: 0.413, label: `Spin boost +${m.spinBoostKms.toFixed(3)} km/s (need ≥ 0.413)` }),
      hint: 'Earth spins fastest at low latitudes near the equator (0°) and slowest at higher latitudes.',
      explain: {
        prompt: 'Why does an equatorial launch pad give more free velocity?',
        options: [
          { text: 'Surface speed from Earth’s rotation is v = ω·R·cos(latitude), which peaks at low latitudes', correct: true, feedback: 'Correct. Launching eastward from lower latitude adds free orbital speed.' },
          { text: 'Air is thinner at the equator', correct: false, feedback: 'Earth’s rotational speed cos(lat) is the physics driver.' },
          { text: 'The Moon orbits directly above high latitudes', correct: false, feedback: 'The Moon stays near the ecliptic plane.' },
        ],
      },
      recap: 'Lower-latitude launch pads like Sriharikota or Wenchang capture more of Earth’s rotational speed.',
      answer: 'Select Sriharikota (13.7° N) or Wenchang (19.6° N) for +0.414 km/s boost.',
    },
    {
      title: 'Trade time for payload',
      goal: 'Switch transfer routes to maximize your payload fraction λ = m_dry / m_wet (> 0.395 at 320 s Isp), even if the trip takes months.',
      reveal: ['route'],
      setup: { route: 'direct', launchSite: 'ksc', dryKg: 1000, isp: 320 },
      check: (m) => m.lambda > 0.395 && m.days > 60,
      progress: (m) => ({ value: m.lambda, target: 0.395, label: `Payload fraction λ = ${m.lambda.toFixed(3)} (need > 0.395)` }),
      hint: 'Compare Direct (fast, heavy braking) vs. Low-Energy ballistic capture.',
      explain: {
        prompt: 'How can a Low-Energy transfer use less lander Δv than a 3-day Direct flight?',
        options: [
          { text: 'It uses solar gravity perturbations over ~100 days to slow down gently for lunar capture', correct: true, feedback: 'Right. Spacecraft trade flight duration for smaller braking burns.' },
          { text: 'It skips lunar gravity completely', correct: false, feedback: 'It still enters lunar orbit, just at lower relative approach speed.' },
          { text: 'It refuels at the Sun', correct: false, feedback: 'Solar gravity shapes the trajectory without consuming propellant.' },
        ],
      },
      recap: 'Low-energy trajectories trade months of travel time for higher payload fraction.',
      answer: 'Select the Low-Energy route (λ ≈ 0.403 at 320 s Isp, ~125-day trip).',
    },
  ],
  debrief: {
    answer: 'Propellant grows exponentially with Δv / (g₀·Isp). Mission designers shrink fuel mass by raising Isp, launching near the equator, or choosing slower low-energy routes.',
    mission: 'NASA’s CAPSTONE and Korea’s Danuri used ballistic low-energy transfers to reach lunar orbit on smaller rockets.',
  },
  freePlay: { route: 'direct', launchSite: 'ksc', dryKg: 700, isp: 320 },
  teacher: {
    goal: 'Tsiolkovsky Rocket Equation, rotational launch boost, and Δv-vs-time mission trade-offs.',
    misconceptions: ['Fuel grows linearly with Δv.', 'All rockets fly straight to the Moon in 3 days.'],
    discuss: ['When would a mission pay the extra fuel cost for a 3-day Direct flight (e.g., crewed Artemis)?'],
    assumptions: '5% propellant reserve; patched-conic Δv calibrated to flown lunar landers.',
  },
};

export const GRAVITY_MISSION = {
  question: 'How does 1/6th lunar gravity with zero air drag change how far and how high objects fly?',
  context: 'Apollo 14 astronaut Alan Shepard famously hit golf balls on the Moon. Compare lunar trajectories against Earth and deduce an unknown world’s gravity.',
  predict: {
    prompt: 'If you launch a ball at the exact same speed and angle on the Moon vs. Earth (ignoring air), how much farther does it go?',
    options: [
      { id: 'same', label: 'The same distance' },
      { id: 'two', label: '2× farther' },
      { id: 'six', label: 'About 6× farther' },
      { id: 'thirty', label: '36× farther' },
    ],
    answer: 'six',
    why: 'Range R = v₀² sin(2θ) / g is inversely proportional to g, and lunar gravity is 1/6th of Earth’s.',
  },
  levels: [
    {
      title: 'Vacuum optimum',
      goal: 'On the Moon, launch a canister at 14 m/s to reach at least 120 m range.',
      reveal: ['angle'],
      setup: { body: 'moon', v0: 14, angleDeg: 20 },
      check: (m) => m.body === 'moon' && m.range >= 120,
      progress: (m) => ({ value: m.range, target: 120, label: `${m.range.toFixed(1)} m of 120 m` }),
      score: { label: 'Range', value: (m) => m.range, better: 'higher', bestPossible: 120.8, format: (v) => `${v.toFixed(1)} m` },
      hint: 'In R = v₀² sin(2θ)/g, what angle θ makes sin(2θ) equal to 1?',
      explain: {
        prompt: 'Why does 45° always maximize horizontal range in a vacuum?',
        options: [
          { text: 'sin(2θ) reaches its maximum value of 1 when 2θ = 90°, i.e. θ = 45°', correct: true, feedback: 'Yes! On Earth, air drag shifts the best angle lower (~35–42°), but on the Moon 45° is exact.' },
          { text: 'Gravity turns off at 45°', correct: false, feedback: 'Gravity acts downward at all angles.' },
          { text: '45° gives the highest possible peak altitude', correct: false, feedback: '90° straight up gives maximum height, while 45° balances hang time and horizontal speed.' },
        ],
      },
      recap: 'In a vacuum, 45° maximizes range and complementary angles (e.g. 30° and 60°) land at the same spot.',
      answer: 'Set launch angle to 45° (120.8 m range at 14 m/s).',
    },
    {
      title: 'Hit the target crater',
      goal: 'Adjust launch speed and angle on the Moon to land inside the ±3% target crater zone.',
      reveal: ['v0', 'angle', 'target'],
      setup: { body: 'moon', v0: 10, angleDeg: 45 },
      check: (m) => m.body === 'moon' && m.isHit,
      progress: (m) => ({ value: m.isHit ? 1 : 0, target: 1, label: `${m.range.toFixed(1)} m vs target ${m.targetX} m` }),
      hint: 'Solve v₀ = √(R·g / sin(2θ)) or tune v₀ until the cyan arc lands on the target.',
      explain: {
        prompt: 'If you double launch speed v₀ while keeping angle fixed, what happens to range?',
        options: [
          { text: 'Range quadruples (4×) because R scales with v₀²', correct: true, feedback: 'Correct! Doubling speed doubles both horizontal velocity and flight time.' },
          { text: 'Range doubles (2×)', correct: false, feedback: 'Both horizontal speed and hang time double, so 2 × 2 = 4×.' },
          { text: 'Range stays the same', correct: false, feedback: 'Higher speed increases both range and peak height.' },
        ],
      },
      recap: 'Projectile range scales with v₀²/g—doubling launch speed quadruples range.',
      answer: 'Tune v₀ and θ so R = v₀² sin(2θ) / 1.622 matches the target crater within ±3%.',
    },
    {
      title: 'Mystery World gravity',
      goal: 'Explore the uncharted Mystery World, run a full launch, and check the flight time to see how its g compares to the Moon and Mars.',
      reveal: ['body'],
      setup: { body: 'moon', v0: 14, angleDeg: 45, u: 0 },
      check: (m) => m.body === 'mystery' && m.u >= 0.9,
      progress: (m) => ({ value: m.body === 'mystery' ? m.u : 0, target: 0.9, label: m.body === 'mystery' ? `Flight ${(m.u * 100).toFixed(0)}%` : 'Select Mystery World' }),
      hint: 'Switch environment to Mystery World, press Play Launch (or scrub to the end), and use g = 2·v₀·sin(θ)/T.',
      explain: {
        prompt: 'How can an astronaut measure a planet’s gravity using only a stopwatch and a tossed ball?',
        options: [
          { text: 'Measure total flight time T from a known v₀ and θ, then solve g = 2·v₀·sin(θ) / T', correct: true, feedback: 'Spot on!' },
          { text: 'Weigh the ball on a spring scale calibrated for Earth without converting', correct: false, feedback: 'Timing free-fall or projectile flight directly measures local gravitational acceleration g.' },
          { text: 'Measure the ball’s color', correct: false, feedback: 'Kinematics gives g directly from acceleration.' },
        ],
      },
      recap: 'Measuring flight time T or range R lets you deduce unknown surface gravity g.',
      answer: 'Switch to Mystery World and complete a flight (g = 2.84 m/s²).',
    },
  ],
  debrief: {
    answer: 'With 1/6th gravity (1.622 m/s²) and zero air drag, projectiles travel 6× farther and stay aloft 6× longer than on Earth, peaking at 45°.',
    mission: 'Lunar dust kicked up by Apollo rovers and landers travels in clean parabolic vacuum arcs without billowing clouds.',
  },
  freePlay: { body: 'moon', v0: 14, angleDeg: 45 },
  teacher: {
    goal: '2D kinematics in uniform gravity with zero drag: R = v₀²sin(2θ)/g and experimental determination of g.',
    misconceptions: ['Heavier objects fall faster in vacuum.', '45° is only optimal on Earth.'],
    discuss: ['Why did Apollo 15’s hammer and feather hit the Moon’s surface at the exact same instant?'],
    assumptions: 'Flat ground, uniform g, zero atmospheric drag.',
  },
};

export const THERMAL_MISSION = {
  question: 'Why does the Moon’s equator swing from +120 °C to −170 °C every month while polar craters stay near 40 K?',
  context: 'You are evaluating thermal survival for lunar landers and permanently shadowed ice-bearing craters using the Stefan-Boltzmann radiation law.',
  predict: {
    prompt: 'What causes the Moon’s extreme 290 °C day-to-night temperature swing?',
    options: [
      { id: 'noair', label: 'No atmosphere or oceans to store and circulate heat' },
      { id: 'orbit', label: 'The Moon moves much closer to the Sun at noon' },
      { id: 'core', label: 'Lunar volcanoes erupt every 14 days' },
      { id: 'albedo', label: 'Lunar dust turns white at night' },
    ],
    answer: 'noair',
    why: 'Without air or oceans, sunlit rock heats to radiative equilibrium (+120 °C) and radiates straight to 3 K deep space at night.',
  },
  levels: [
    {
      title: 'Equatorial noon heat',
      goal: 'Find lunar noon near the equator (≤ 10° latitude) where surface temperature exceeds +110 °C.',
      reveal: ['lat'],
      setup: { latDeg: -70, albedo: 0.12, emiss: 0.95, dayOffset: 7.4, thermalLag: false },
      check: (m) => Math.abs(m.latDeg) <= 10 && m.tempC >= 110,
      progress: (m) => ({ value: Math.max(0, m.tempC + 200), target: 310, label: `Temp ${Math.round(m.tempC)} °C (need > +110 °C)` }),
      hint: 'Move latitude toward 0° and scrub to lunar noon (~Day 8) where the Sun is overhead.',
      explain: {
        prompt: 'Why does dark mare basalt (albedo 0.12) get so hot at equatorial noon?',
        options: [
          { text: 'Low albedo absorbs 88% of 1,361 W/m² overhead sunlight, requiring ~390 K to radiate it back', correct: true, feedback: 'Yes. Radiative balance sets T ∝ ((1 − A)·I₀·cos Z)^0.25.' },
          { text: 'Sunlight is stronger at the Moon than at Earth’s orbit', correct: false, feedback: 'Both sit at ~1 AU (~1,361 W/m²); Earth’s atmosphere reflects and circulates heat.' },
          { text: 'Dark rock traps heat forever', correct: false, feedback: 'It radiates heat away as soon as sunlight drops.' },
        ],
      },
      recap: 'At equatorial noon, dark lunar regolith absorbs ~1,200 W/m² and reaches ~120 °C.',
      answer: 'Set latitude near 0° around Day 8 (~+119 °C).',
    },
    {
      title: 'Cool a habitat with albedo',
      goal: 'Stay at equatorial noon and coat the surface to reflect sunlight until peak noon temperature drops below +40 °C.',
      reveal: ['albedo'],
      setup: { latDeg: 0, albedo: 0.12, emiss: 0.95, dayOffset: 7.4, thermalLag: false },
      check: (m) => Math.abs(m.latDeg) <= 10 && m.noonC < 40,
      progress: (m) => ({ value: Math.max(0, 140 - m.noonC), target: 100, label: `Peak noon ${Math.round(m.noonC)} °C (need < +40 °C)` }),
      score: { label: 'Albedo', value: (m) => m.albedo, better: 'lower', bestPossible: 0.65, format: (v) => v.toFixed(2) },
      hint: 'Raising Bond albedo A reduces absorbed flux (1 − A)·I₀.',
      explain: {
        prompt: 'Why do Apollo spacesuits and spacecraft use bright white coatings and gold Kapton?',
        options: [
          { text: 'High-reflectivity coatings reflect incoming solar radiation so less energy is absorbed as heat', correct: true, feedback: 'Right. Passive thermal control starts with high albedo and tailored emissivity.' },
          { text: 'White paint creates cold air around the suit', correct: false, feedback: 'There is no air in vacuum—only radiation matters.' },
          { text: 'White paint blocks gravity', correct: false, feedback: 'Thermal coatings control radiative absorption and emission.' },
        ],
      },
      recap: 'High albedo reflects solar flux and dramatically lowers daytime equilibrium temperature.',
      answer: 'Raise Bond albedo to ≥ 0.65 (peak noon drops below +40 °C).',
    },
    {
      title: 'Sunset thermal lag',
      goal: 'Enable regolith thermal inertia and inspect after sunset (Day 16+) to observe how stored heat slows cooling above 95 K.',
      reveal: ['lag'],
      setup: { latDeg: 0, albedo: 0.12, emiss: 0.95, dayOffset: 16.5, thermalLag: false },
      check: (m) => m.thermalLag && m.dayOffset >= 15 && m.tempK > 95,
      progress: (m) => ({ value: m.thermalLag && m.dayOffset >= 15 ? m.tempK : 0, target: 95, label: `Temp ${Math.round(m.tempK)} K on Day ${(m.dayOffset + 1).toFixed(1)}` }),
      hint: 'Toggle Thermal Inertia ON and scrub just past sunset (Day 16–18).',
      explain: {
        prompt: 'Why does real lunar soil cool gradually after sunset instead of dropping instantly to 40 K?',
        options: [
          { text: 'The top few centimeters of regolith store thermal energy (C·dT/dt) and release it slowly into the night', correct: true, feedback: 'Exactly. NASA’s LRO Diviner measures this cooling curve to map regolith rockiness.' },
          { text: 'Earthlight heats the Moon to 100 K', correct: false, feedback: 'Earthshine is tiny compared to stored daytime heat.' },
          { text: 'Sunlight bends 90° around the Moon', correct: false, feedback: 'With no atmosphere, there is no twilight refraction.' },
        ],
      },
      recap: 'Regolith thermal inertia softens the sunset cliff, releasing stored heat over several days.',
      answer: 'Enable Thermal Inertia and scrub to Day 16–20 (T > 95 K).',
    },
  ],
  debrief: {
    answer: 'Without an atmosphere, lunar surface temperature tracks radiative equilibrium T ∝ q^0.25, swinging ~290 °C at the equator while polar shadows stay near 40 K.',
    mission: 'NASA’s LRO Diviner instrument mapped lunar surface temperatures globally, confirming ~40 K cold traps inside south-polar craters.',
  },
  freePlay: { latDeg: 0, albedo: 0.12, emiss: 0.95, dayOffset: 7.4, thermalLag: true },
  teacher: {
    goal: 'Stefan-Boltzmann radiative equilibrium T = [q_abs/(ε·σ)]^0.25 and thermal inertia.',
    misconceptions: ['Temperatures depend on distance from Sun more than airlessness.', 'Space is always freezing even in direct sunlight.'],
    discuss: ['Why can you verify the T ∝ q^0.25 power law in Tab 3 (Analyze) using a log-log Power Law fit?'],
    assumptions: '1D radiative balance with optional surface thermal skin C_th = 2.4×10⁶ J/m²K.',
  },
};

export const ECLIPSE_MISSION = {
  question: 'Why doesn’t a total lunar eclipse happen every single Full Moon—and what happens to solar-powered landers when it does?',
  context: 'You are tracking the Moon as it passes behind Earth. Sunlight comes from the left, casting a concentric Penumbra and dark central Umbra.',
  predict: {
    prompt: 'Why don’t we get a total lunar eclipse every month at Full Moon?',
    options: [
      { id: 'tilt', label: 'The Moon’s orbit is tilted ~5.1° to Earth’s orbital plane' },
      { id: 'small', label: 'Earth’s shadow is smaller than the Moon' },
      { id: 'fast', label: 'The Moon moves too fast to enter the shadow' },
      { id: 'sun', label: 'The Sun turns off during Full Moon' },
    ],
    answer: 'tilt',
    why: 'Because of the 5.145° orbital tilt, most Full Moons pass above or below Earth’s shadow cone.',
  },
  levels: [
    {
      title: 'Hit totality (Blood Moon)',
      goal: 'Align the Moon’s path and scrub through the crossing to achieve a Total (Blood Moon) eclipse where direct solar irradiance hits 0 W/m².',
      reveal: ['offset'],
      setup: { distKm: 384400, offsetDeg: 1.4, u: 0.5 },
      check: (m) => m.phase === 'Total (Blood Moon)' && m.irr === 0,
      progress: (m) => ({ value: m.irr === 0 ? 1 : 0, target: 1, label: `${m.phase} · ${m.irr} W/m²` }),
      hint: 'Bring the ecliptic tilt offset close to 0° while the Moon is centered in the crossing (progress ~0.5).',
      explain: {
        prompt: 'Why does a solar-powered lunar lander lose power during a total lunar eclipse?',
        options: [
          { text: 'Earth blocks 100% of direct sunlight across the Moon’s near side—even at lunar noon', correct: true, feedback: 'Yes! Landers like Blue Ghost must survive ~1–2 hours on battery during totality.' },
          { text: 'Earth’s magnetic field turns off solar cells', correct: false, feedback: 'It is simply Earth’s physical shadow blocking sunlight.' },
          { text: 'The Moon’s gravity blocks photons', correct: false, feedback: 'Earth is casting the shadow onto the Moon.' },
        ],
      },
      recap: 'Near 0° node offset, the Moon passes inside Earth’s umbra and solar power drops to 0 W/m².',
      answer: 'Set ecliptic offset near 0.0° at mid-crossing (Total Blood Moon, 0 W/m²).',
    },
    {
      title: 'Catch a partial umbral eclipse',
      goal: 'Tilt the Moon’s path so it grazes the edge of Earth’s umbra—producing a Partial Umbral eclipse (not Total and not just Penumbral).',
      reveal: ['offset'],
      setup: { distKm: 384400, offsetDeg: 0.0, u: 0.5 },
      check: (m) => m.phase === 'Partial Umbral',
      progress: (m) => ({ value: m.phase === 'Partial Umbral' ? 1 : 0, target: 1, label: `Current phase: ${m.phase}` }),
      hint: 'Move the tilt offset away from 0° until part of the Moon sits inside the dark umbra and part sits outside (~0.5°–0.9°).',
      explain: {
        prompt: 'How wide is Earth’s umbra compared to the Moon at 384,400 km?',
        options: [
          { text: 'Earth’s umbra radius (~0.69°) is more than twice the Moon’s radius (~0.26°)', correct: true, feedback: 'Right. That leaves a clear band of offsets where the Moon only partially enters the umbra.' },
          { text: 'The umbra is narrower than the Moon', correct: false, feedback: 'Earth’s shadow at the Moon is ~2.6× wider than the Moon itself.' },
          { text: 'The umbra has zero width', correct: false, feedback: 'Earth is ~3.7× wider than the Moon, so its umbra reaches well past lunar orbit.' },
        ],
      },
      recap: 'A partial umbral eclipse occurs when the Moon’s disk straddles the umbra boundary.',
      answer: 'Set offset around ±0.55° to ±0.90° at mid-crossing.',
    },
    {
      title: 'Perigee vs. Apogee umbra',
      goal: 'Compare Earth–Moon distances: find the distance that makes Earth’s umbra angular radius largest (≥ 0.75°).',
      reveal: ['dist'],
      setup: { distKm: 406700, offsetDeg: 0.0, u: 0.5 },
      check: (m) => m.umbraDeg >= 0.75,
      progress: (m) => ({ value: m.umbraDeg, target: 0.75, label: `Umbra radius ${m.umbraDeg.toFixed(2)}° (need ≥ 0.75°)` }),
      hint: 'Earth’s umbra is a tapering cone—is it wider closer to Earth (perigee) or farther away (apogee)?',
      explain: {
        prompt: 'Why is the umbra angular radius larger at perigee (356,400 km)?',
        options: [
          { text: 'Earth’s shadow cone tapers with distance, and Earth appears larger when closer', correct: true, feedback: 'Correct! Closer to Earth, the umbra subtends a larger angle.' },
          { text: 'The Sun shrinks during perigee', correct: false, feedback: 'The Sun’s angular size does not depend on the Moon’s distance from Earth.' },
          { text: 'Atmospheric dust widens the shadow at apogee', correct: false, feedback: 'Geometry of the tapering cone governs umbra size.' },
        ],
      },
      recap: 'At perigee, the umbra subtends a larger angle (~0.76°); at apogee it narrows (~0.64°).',
      answer: 'Slide Earth–Moon distance down toward perigee (~356,400–360,000 km).',
    },
  ],
  debrief: {
    answer: 'Lunar eclipses only happen when Full Moon aligns near a 5.145° orbital node. Inside the umbra, solar irradiance drops to 0 W/m² even at lunar noon.',
    mission: 'Firefly’s Blue Ghost M1 lander observed and survived a total lunar eclipse from Mare Crisium in March 2025, relying on batteries through totality.',
  },
  freePlay: { distKm: 384400, offsetDeg: 0.0, u: 0.5 },
  teacher: {
    goal: 'Shadow cone geometry (umbra/penumbra), orbital inclination, and solar power loss during eclipses.',
    misconceptions: ['A lunar eclipse happens every month.', 'Lunar eclipses are caused by the Moon’s own phases.'],
    discuss: ['Why does a total lunar eclipse turn copper-red ("Blood Moon") instead of pitch black?'],
    assumptions: 'Geometric umbra/penumbra cones without atmospheric refraction.',
  },
};

export const ROVER_MISSION = {
  question: 'Why do lunar rovers slip or stall on crater slopes—and how do you climb steeper hills without more motor power?',
  context: 'You are driving a lunar rover up a 100 m crater slope in 1/6th gravity. Adjust the setup and hit Drive Slope to see whether traction or motor power breaks first.',
  levels: [
    {
      title: 'Stuck on a 14° hill',
      goal: 'Haul at least 600 kg up a ≥ 14° Highland slope on a ≤ 500 W motor. Hit Drive Slope to test what breaks, then reach the 100 m summit without dropping cargo.',
      setup: { soil: 'compact', slopeDeg: 14, speedMs: 2.5, massKg: 600, motorW: 500, showFbd: true },
      check: (m) => m.runPhase === 'passed' && !m.blocked && m.slopeDeg >= 14 && m.massKg >= 600 && m.motorW <= 500,
      progress: (m) => ({
        value: m.runPhase === 'passed' && !m.blocked && m.slopeDeg >= 14 && m.massKg >= 600 && m.motorW <= 500 ? 100 : m.distM,
        target: 100,
        label: m.runPhase === 'stalled'
          ? `Stalled at ${m.distM} m (${Math.round(m.pReq)} / ${m.motorW} W)`
          : m.runPhase === 'slipped'
            ? `Wheel slip at ${m.distM} m`
            : m.runPhase === 'passed'
              ? `Summit reached! (${Math.round(m.pReq)} / ${m.motorW} W)`
              : m.blocked
                ? `${Math.round(m.pReq)} / ${m.motorW} W — hit Drive Slope to test`
                : `Ready (${Math.round(m.pReq)} / ${m.motorW} W) — hit Drive Slope`,
      }),
      score: { label: 'Speed', value: (m) => m.speedMs, better: 'higher', bestPossible: 1.0, format: (v) => `${v.toFixed(2)} m/s` },
      hint: 'Watch the Grip vs. Motor bars! Traction is fine, only motor power P = F·v is overloaded — which slider drops Watts without cutting mass?',
      diagnose: (m) => {
        if (m.slopeDeg < 14 || m.massKg < 600 || m.motorW > 500) {
          return { tone: 'warn', title: 'Mission specs changed', text: 'Keep cargo ≥ 600 kg, slope ≥ 14°, and motor cap ≤ 500 W — fix the climb another way.' };
        }
        if (m.runPhase === 'stalled') {
          return {
            tone: 'bad',
            title: 'Motor stalled mid-climb!',
            text: `Required power (${Math.round(m.pReq)} W) exceeded your ${m.motorW} W motor, even though tire grip is plenty (${Math.round(m.fReq)} / ${Math.round(m.fMax)} N). Since P = F · v, what happens if you slow down?`,
          };
        }
        if (m.stalled && m.lastChanged === 'speed') {
          return {
            tone: 'warn',
            title: 'Still above the 500 W limit',
            text: `At ${m.speedMs.toFixed(2)} m/s the motor still draws ${Math.round(m.pReq)} W. Lower speed a bit more, then press Drive Slope.`,
          };
        }
        if (!m.blocked && m.runPhase !== 'passed') {
          return { tone: 'info', title: 'Within 500 W — test the climb!', text: `Motor load dropped to ${Math.round(m.pReq)} / ${m.motorW} W. Press Drive Slope to see if it clears 100 m.` };
        }
        return null;
      },
      recap: 'OHH: Power = Force × Speed (P = F·v). Gearing down to ~1.0 m/s drops Watts under 500 W so you haul all 600 kg cleanly!',
      answer: 'Keep 600 kg at 14° with 500 W motor and lower drive speed to ≤ 1.0 m/s, then Drive Slope.',
    },
    {
      title: 'The weight trap on loose dust',
      goal: 'Your rover slips on 18° Soft Mare Dust. Test if adding weight improves grip, then find the steepest slope (≥ 11°) that reaches the 100 m top.',
      setup: { soil: 'mare', slopeDeg: 18, speedMs: 1.0, massKg: 300, motorW: 800, showFbd: true },
      check: (m) => m.runPhase === 'passed' && m.soil === 'mare' && !m.blocked && m.slopeDeg >= 11,
      progress: (m) => ({
        value: m.runPhase === 'passed' && m.soil === 'mare' && !m.blocked && m.slopeDeg >= 11 ? m.slopeDeg : 0,
        target: 13,
        label: m.runPhase === 'slipped'
          ? `Wheel slip at ${m.slopeDeg}° (${Math.round(m.fReq)} N > ${Math.round(m.fMax)} N grip)`
          : m.slipping
            ? `${m.slopeDeg}° exceeds grip — hit Drive Slope to see`
            : m.runPhase === 'passed'
              ? `Climbed ${m.slopeDeg}° cleanly! (Max 13°)`
              : `Ready at ${m.slopeDeg}° — hit Drive Slope`,
      }),
      score: { label: 'Steepest slope', value: (m) => m.slopeDeg, better: 'higher', bestPossible: 13, format: (v) => `${v}°` },
      hint: 'Compare F_req and F_max when you double rover mass, then ease the slope down until traction holds.',
      diagnose: (m) => {
        if (m.soil !== 'mare') {
          return { tone: 'warn', title: 'Stay on Soft Mare Dust', text: 'Keep Soft Mare Dust (μ = 0.32) for this traction test.' };
        }
        if (m.triedMassOnSlip && m.slipping) {
          return {
            tone: 'bad',
            title: 'Extra weight didn’t stop the slip!',
            text: `Both downhill pull (F_req = ${Math.round(m.fReq)} N) and tire grip (F_max = ${Math.round(m.fMax)} N) scale directly with mass — so weight cancels out! Only lowering slope (or firmer soil) prevents slip.`,
          };
        }
        if (m.runPhase === 'slipped') {
          return {
            tone: 'bad',
            title: 'Wheels spun in loose mare dust!',
            text: `Downhill pull (${Math.round(m.fReq)} N) beat soil traction (${Math.round(m.fMax)} N). Try adding mass if you suspect weight helps, or ease the slope angle.`,
          };
        }
        if (!m.blocked && m.runPhase !== 'passed') {
          return { tone: 'info', title: 'Tires are gripping — test it!', text: `Grip holds at ${m.slopeDeg}°. Press Drive Slope to reach the 100 m summit!` };
        }
        return null;
      },
      recap: 'OHH: Mass cancels out of wheel traction (tan α_max = μ − C_rr)! Only soil friction and slope angle decide whether a rover slips.',
      answer: 'Soft Mare Dust climbs cleanly up to 13° (slips at 14° regardless of mass).',
    },
    {
      title: 'Stretch a 5 kWh battery',
      goal: 'Crawling at 0.25 m/s up this 12° hill only gets 31.7 km on a 5 kWh battery. Climb the 100 m slope with 600 kg and ≤ 600 W motor while reaching ≥ 50 km range.',
      setup: { soil: 'compact', slopeDeg: 12, speedMs: 0.25, massKg: 600, motorW: 600, showFbd: true },
      check: (m) => m.runPhase === 'passed' && !m.blocked && m.slopeDeg >= 12 && m.massKg >= 600 && m.motorW <= 600 && m.rangeKm >= 50,
      progress: (m) => ({
        value: !m.blocked && m.slopeDeg >= 12 && m.massKg >= 600 && m.motorW <= 600 ? m.rangeKm : 0,
        target: 50,
        label: m.blocked ? `${m.status} — 0 km range` : `Estimated range: ${m.rangeKm.toFixed(1)} km (need 50 km)`,
      }),
      score: { label: 'Range', value: (m) => m.rangeKm, better: 'higher', bestPossible: 51, format: (v) => `${v.toFixed(1)} km` },
      hint: 'Your rover computers & heaters burn 65 W every hour. What happens to total trip range if you speed up without hitting the 600 W motor cap?',
      diagnose: (m) => {
        if (m.slopeDeg < 12 || m.massKg < 600 || m.motorW > 600) {
          return { tone: 'warn', title: 'Keep 600 kg, ≥ 12°, ≤ 600 W', text: 'Hold cargo, slope, and motor cap steady and tune drive speed.' };
        }
        if (m.runPhase === 'stalled' || m.stalled) {
          return {
            tone: 'bad',
            title: 'Too fast — tripped the 600 W motor cap!',
            text: `At ${m.speedMs.toFixed(2)} m/s the drive draws ${Math.round(m.pReq)} W (> 600 W). Back off one notch right below 600 W and hit Drive Slope.`,
          };
        }
        if (!m.blocked && m.speedMs <= 0.75) {
          return {
            tone: 'warn',
            title: 'Crawling actually drains the battery sooner!',
            text: `Constant 65 W avionics/heaters run for hours when you crawl at ${m.speedMs.toFixed(2)} m/s (${m.rangeKm.toFixed(1)} km range). Try cruising faster!`,
          };
        }
        if (!m.blocked && m.rangeKm >= 50 && m.runPhase !== 'passed') {
          return { tone: 'info', title: `${m.rangeKm.toFixed(1)} km predicted — hit Drive Slope!`, text: 'Run the climb to confirm it reaches 100 m without stalling.' };
        }
        return null;
      },
      recap: 'OHH: Crawling wastes battery on constant 65 W avionics/heaters, while racing trips the 600 W motor limit — cruising right at ~1.5 m/s maximizes range!',
      answer: 'At 600 kg, 12°, 600 W, driving at 1.50 m/s clears the hill with 51.2 km range (1.75 m/s stalls).',
    },
  ],
  diagnose: (m) => {
    if (m.triedMassOnSlip && m.slipping) {
      return { tone: 'bad', title: 'Mass canceled out!', text: 'Extra mass multiplied both downhill gravity and max wheel grip equally — lower the slope or choose firmer regolith.' };
    }
    if (m.runPhase === 'slipped') {
      return { tone: 'bad', title: 'Wheel slip!', text: `Uphill demand (${Math.round(m.fReq)} N) beat soil grip (${Math.round(m.fMax)} N).` };
    }
    if (m.runPhase === 'stalled') {
      return { tone: 'bad', title: 'Motor stalled!', text: `Power draw (${Math.round(m.pReq)} W) beat your ${m.motorW} W motor. Lower speed v to cut P = F·v.` };
    }
    return null;
  },
  debrief: {
    answer: 'Traction depends on soil friction and slope (mass cancels out!), motor stalls depend on P = F·v (gearing down fixes them), and steady hotel loads penalize crawling too slowly.',
    mission: 'NASA’s VIPER and Apollo LRV traverse planners cap slopes around 15–20° on loose regolith and tune drive speed to balance motor thermal limits against heater drain.',
  },
  freePlay: { soil: 'compact', slopeDeg: 12, speedMs: 1.25, massKg: 340, motorW: 600, showFbd: true },
};

export const CRATER_MISSION = {
  question: 'How do asteroid size, speed, and density control impact energy and crater shape on the Moon?',
  context: 'You are modeling hypervelocity asteroid and comet impacts using planetary pi-group scaling laws.',
  predict: {
    prompt: 'If you double an asteroid’s impact speed v while keeping its mass constant, how does its kinetic energy change?',
    options: [
      { id: 'two', label: 'It doubles (2×)' },
      { id: 'four', label: 'It quadruples (4×)' },
      { id: 'eight', label: 'It increases by 8×' },
      { id: 'same', label: 'It stays the same' },
    ],
    answer: 'four',
    why: 'Kinetic energy E_k = ½mv² scales with the square of velocity, so 2² = 4×.',
  },
  levels: [
    {
      title: 'Cross the 15 km threshold',
      goal: 'Tune impactor size and speed to form a Complex Crater with terraced walls and a central peak (diameter ≥ 15 km).',
      reveal: ['diam', 'vel'],
      setup: { diamM: 200, velKms: 20, densityKgM3: 3000, u: 0.9 },
      check: (m) => m.complex && m.dcKm >= 15,
      progress: (m) => ({ value: m.dcKm, target: 15, label: `Crater ${m.dcKm.toFixed(2)} km (need ≥ 15 km)` }),
      score: { label: 'Crater diam', value: (m) => m.dcKm, better: 'lower', bestPossible: 15.0, format: (v) => `${v.toFixed(2)} km` },
      hint: 'Watch the cross-section morph from a simple bowl into terraced walls + central peak right at 15 km.',
      explain: {
        prompt: 'Why do lunar craters larger than ~15 km form central peaks and terraced walls?',
        options: [
          { text: 'Gravity causes steep transient crater walls to slump inward and the compressed floor rebounds upward', correct: true, feedback: 'Yes! On Earth (6× stronger gravity), this transition happens much earlier (~3–4 km).' },
          { text: 'Only iron asteroids make central peaks', correct: false, feedback: 'Morphology depends on crater size and planetary gravity, not projectile type.' },
          { text: 'Volcanoes always erupt inside big craters', correct: false, feedback: 'Central peaks are uplifted bedrock from elastic/plastic rebound, not volcanoes.' },
        ],
      },
      recap: 'Lunar craters transition from simple bowls to terraced central-peak craters around 15 km diameter.',
      answer: 'Around 1,100–1,300 m rock impactor at 20 km/s crosses the 15 km complex threshold.',
    },
    {
      title: 'Ice vs. Iron density',
      goal: 'Keep diameter and speed fixed (e.g. 500 m at 20 km/s) and test how switching from porous ice to solid iron changes impact energy above 500 Mt.',
      reveal: ['rho', 'diam', 'vel'],
      setup: { diamM: 500, velKms: 20, densityKgM3: 1000, u: 0.9 },
      check: (m) => m.densityKgM3 === 7800 && m.mtTnt >= 500,
      progress: (m) => ({ value: m.mtTnt, target: 500, label: `${m.mtTnt.toFixed(0)} Mt TNT (need ≥ 500 Mt)` }),
      hint: 'Mass = ρ · (4/3)πr³. Compare 1,000 vs. 7,800 kg/m³.',
      explain: {
        prompt: 'Why does an iron asteroid pack 7.8× more energy than an equal-size comet?',
        options: [
          { text: 'Energy is proportional to mass, and mass scales directly with density ρ', correct: true, feedback: 'Correct! High-density iron impactors carry much more kinetic energy per unit volume.' },
          { text: 'Iron travels faster in space automatically', correct: false, feedback: 'At fixed speed, density alone multiplies mass and energy by 7.8×.' },
          { text: 'Iron burns chemically on impact', correct: false, feedback: 'In vacuum, kinetic energy ½mv² dwarfs chemical energy.' },
        ],
      },
      recap: 'Impactor density multiplies kinetic energy linearly (E_k ∝ ρ · D_i³ · v²).',
      answer: 'Select Iron (7.8 g/cm³) at ≥ 500 m and ≥ 20 km/s.',
    },
    {
      title: 'Velocity vs. Diameter scaling',
      goal: 'Reach at least 25 km crater diameter using high impact speed (≥ 50 km/s) and observe why crater width grows slower than energy.',
      reveal: ['diam', 'vel', 'rho'],
      setup: { diamM: 800, velKms: 20, densityKgM3: 3000, u: 0.9 },
      check: (m) => m.velKms >= 50 && m.dcKm >= 25,
      progress: (m) => ({ value: m.velKms >= 50 ? m.dcKm : 0, target: 25, label: `${m.dcKm.toFixed(1)} km at ${m.velKms} km/s` }),
      hint: 'Raise speed ≥ 50 km/s and scale diameter until crater diameter ≥ 25 km.',
      explain: {
        prompt: 'Why does crater diameter scale as v^0.44 rather than v²?',
        options: [
          { text: 'Excavating a wider, deeper crater lifts rock volume ∝ D_c³ against gravity, compressing the exponent', correct: true, feedback: 'Spot on!' },
          { text: 'Faster asteroids bounce off the surface', correct: false, feedback: 'Hypervelocity impactors vaporize and excavate; gravity-scaled volume limits diameter.' },
          { text: 'Lunar crust gets infinitely hard at high speed', correct: false, feedback: 'Pi-group gravity scaling explains the ~0.44 exponent.' },
        ],
      },
      recap: 'Crater diameter follows pi-group scaling (D_c ∝ D_i^0.78 · v^0.44), growing slower than kinetic energy.',
      answer: 'Set speed ≥ 50 km/s and diameter ≥ 1,100 m (rock) to exceed 25 km crater.',
    },
  ],
  debrief: {
    answer: 'Impact kinetic energy grows as D_i³·v², while crater diameter scales as D_i^0.78·v^0.44 and transitions from simple bowls to central-peak craters near 15 km on the Moon.',
    mission: 'NASA’s LROC images Tycho (85 km complex crater with a dramatic central peak) and thousands of smaller simple bowl craters.',
  },
  freePlay: { diamM: 1200, velKms: 20, densityKgM3: 3000, u: 0.9 },
  teacher: {
    goal: 'Kinetic energy ½mv², pi-group crater scaling laws, and simple-to-complex planetary geology.',
    misconceptions: ['Crater size equals asteroid size.', 'Central peaks are volcanic cones.'],
    discuss: ['Have students hold D_i constant, log 4 speeds in Tab 3, and run a Power Law fit to recover v^0.44!'],
    assumptions: 'Target crust density 2,700 kg/m³, g = 1.622 m/s², vertical impact.',
  },
};

export const TIDES_MISSION = {
  question: 'Why do Earth’s oceans bulge twice a day, why do Spring and Neap tides alternate, and why do we only ever see one side of the Moon?',
  context: 'Sunlight arrives from the left as the Moon orbits Earth every 29.5 days. Watch how lunar and solar tidal bulges combine.',
  predict: {
    prompt: 'Why does tidal force depend on 1/d³ instead of 1/d² like ordinary gravity?',
    options: [
      { id: 'grad', label: 'Tides come from the difference in gravity across Earth’s diameter (1/d³ gradient)' },
      { id: 'water', label: 'Ocean water blocks gravity by an extra factor of d' },
      { id: 'mag', label: 'The Moon’s magnetic field weakens as 1/d³' },
      { id: 'same', label: 'It actually scales as 1/d²' },
    ],
    answer: 'grad',
    why: 'Taking the spatial gradient (derivative) of 1/d² across Earth’s width introduces an extra 1/d factor, giving 1/d³.',
  },
  levels: [
    {
      title: 'Build a Spring Tide',
      goal: 'Orbit the Moon until lunar and solar tides reinforce into a Spring Tide (net ocean bulge ≥ 1.44× at modern distance).',
      reveal: ['day'],
      setup: { distKm: 384400, dayOffset: 6.0, locked: true },
      check: (m) => m.type === 'Spring Tide' && m.amp >= 1.44,
      progress: (m) => ({ value: m.amp, target: 1.44, label: `${m.type} (${m.amp.toFixed(2)}× bulge)` }),
      hint: 'Align the Moon along the Earth–Sun line (New Moon near Day 1 or Full Moon near Day 15).',
      explain: {
        prompt: 'Why are Spring Tides equally strong at BOTH New Moon and Full Moon?',
        options: [
          { text: 'Tides create two opposite bulges along the Earth–Moon line, so both 0° and 180° align with the Sun’s bulges', correct: true, feedback: 'Yes! Both New and Full Moon add 1.00× + 0.46× = 1.46×.' },
          { text: 'The Moon is closer at Full Moon', correct: false, feedback: 'Alignment with the Sun’s tidal bulge—not distance—creates Spring Tides.' },
          { text: 'Sunlight pushes the water away at Full Moon', correct: false, feedback: 'Gravity gradient, not light pressure, drives ocean tides.' },
        ],
      },
      recap: 'When Moon, Earth, and Sun align (New/Full Moon), tidal bulges add (1 + 0.46 = 1.46×) into Spring Tides.',
      answer: 'Scrub to Day 1 or Day 15 (Spring Tide, 1.46×).',
    },
    {
      title: 'Isolate a Neap Tide',
      goal: 'Move the Moon to quadrature so solar and lunar tides partially cancel into a Neap Tide (net bulge ≤ 0.60×).',
      reveal: ['day'],
      setup: { distKm: 384400, dayOffset: 0.0, locked: true },
      check: (m) => m.type === 'Neap Tide' && m.amp <= 0.60,
      progress: (m) => ({ value: m.type === 'Neap Tide' ? 1 : 0, target: 1, label: `${m.type} (${m.amp.toFixed(2)}× bulge)` }),
      hint: 'Place the Moon at 90° to the Sun (First or Third Quarter, around Day 8 or Day 22).',
      explain: {
        prompt: 'Why don’t Neap Tides drop all the way to zero?',
        options: [
          { text: 'The Sun’s tidal force is only ~46% of the Moon’s, leaving 1.00 − 0.46 = 0.54× net bulge', correct: true, feedback: 'Right! Even though the Sun is far more massive, its much greater distance reduces its 1/d³ tidal gradient.' },
          { text: 'The Sun has no tidal effect on Earth', correct: false, feedback: 'The Sun contributes 46% of the Moon’s tidal amplitude.' },
          { text: 'Earth’s spin creates the rest of the tide', correct: false, feedback: 'The Moon’s 1.00× minus the Sun’s 0.46× leaves 0.54×.' },
        ],
      },
      recap: 'At 90° quadrature (Quarter Moon), solar tides subtract from lunar tides (1 − 0.46 = 0.54× Neap Tide).',
      answer: 'Scrub to Day 8 or Day 22 (Neap Tide, 0.54×).',
    },
    {
      title: 'The ancient 1/d³ tide',
      goal: 'Bring the Moon closer to Earth until its 1/d³ tidal force reaches at least 2.5× modern strength, and observe 1:1 tidal locking.',
      reveal: ['dist', 'lock'],
      setup: { distKm: 384400, dayOffset: 0.0, locked: true },
      check: (m) => m.moonRel >= 2.5,
      progress: (m) => ({ value: m.moonRel, target: 2.5, label: `Moon 1/d³ factor: ${m.moonRel.toFixed(2)}× (need ≥ 2.5×)` }),
      hint: 'Slide Earth–Moon distance below ~283,000 km—billions of years ago the Moon orbited much closer!',
      explain: {
        prompt: 'What happens in the simulation if you uncheck 1:1 Tidal Locking?',
        options: [
          { text: 'The red marker spins around so Earth sees all sides of the Moon instead of one permanent near side', correct: true, feedback: 'Exactly. Tidal torques locked the Moon’s rotation period to its 27.3-day orbital period.' },
          { text: 'The Moon stops orbiting Earth', correct: false, feedback: 'Orbital motion continues; only the Moon’s spin rate changes.' },
          { text: 'Ocean tides disappear', correct: false, feedback: 'Earth’s ocean tides still follow the Moon’s position.' },
        ],
      },
      recap: 'Tidal force scales as 1/d³, so a closer ancient Moon raised towering tides and tidally locked its own spin.',
      answer: 'Slide Earth–Moon distance ≤ 282,000 km (≥ 2.5× lunar tidal force).',
    },
  ],
  debrief: {
    answer: 'Tides scale as 1/d³; Spring and Neap tides come from the Moon (1.00×) and Sun (0.46×) adding or subtracting, while tidal friction locked the Moon’s spin 1:1.',
    mission: 'Laser retroreflectors left by Apollo astronauts show the Moon is still slowly spiraling away from Earth by ~3.8 cm/year due to tidal energy transfer.',
  },
  freePlay: { distKm: 384400, dayOffset: 0, locked: true },
  teacher: {
    goal: '1/d³ tidal gradient, vector superposition of solar & lunar tides, and 1:1 synchronous rotation.',
    misconceptions: ['The Moon doesn’t rotate on its axis.', 'Tides only happen on the side facing the Moon.'],
    discuss: ['Have students uncheck 1:1 Tidal Locking and explain why “no rotation” is different from “tidally locked”.'],
    assumptions: 'Equilibrium tidal model; solar tidal ratio = 0.46× mean lunar tide.',
  },
};

export const ISRU_MISSION = {
  question: 'How much solar power, polar regolith, and water ice are needed to manufacture rocket fuel on the Moon?',
  context: 'You operate a polar ice-mining and electrolysis plant (2 H₂O → 2 H₂ + O₂) producing liquid oxygen (LOX) and liquid hydrogen (LH₂) for a lunar lander.',
  predict: {
    prompt: 'If you split 1,000 kg of pure water (H₂O) by electrolysis, roughly how much liquid oxygen (LOX) do you get?',
    options: [
      { id: 'half', label: '500 kg (half O₂, half H₂)' },
      { id: 'most', label: '~888 kg O₂ (and ~112 kg H₂)' },
      { id: 'little', label: '~112 kg O₂ (and ~888 kg H₂)' },
      { id: 'all', label: '1,000 kg O₂' },
    ],
    answer: 'most',
    why: 'Oxygen has atomic mass ~16 g/mol out of H₂O’s ~18 g/mol (16/18 ≈ 88.8% by mass).',
  },
  levels: [
    {
      title: 'Cabeus crater production',
      goal: 'Using LCROSS-grade 5.6% water ice at 8:1 stoichiometric ratio (0% boil-off), scale plant power or days to produce at least 2,000 kg of propellant.',
      reveal: ['power', 'ice', 'days'],
      setup: { ofRatio: '8:1', powerKw: 5, icePct: 5.6, boiloffPct: 0, days: 30, unknownIce: false },
      check: (m) => !m.unknownIce && Math.abs(m.icePct - 5.6) < 0.25 && m.usableProp >= 2000,
      progress: (m) => ({ value: m.usableProp, target: 2000, label: `${Math.round(m.usableProp)} kg of 2,000 kg` }),
      score: { label: 'Plant power', value: (m) => m.powerKw, better: 'lower', bestPossible: 16, format: (v) => `${v} kW` },
      hint: 'Total energy = Power × 24 × Days. Keep ice at 5.6% and increase power or campaign days.',
      explain: {
        prompt: 'What happens to Regolith Mined if you drop ice grade from 5.6% down to 1.0%?',
        options: [
          { text: 'You must dig > 5.6× more dirt and spend more thermal energy per kg of water', correct: true, feedback: 'Yes! Lean 1% ore turns an excavator into a massive strip-mining operation.' },
          { text: 'Water becomes heavier per mole', correct: false, feedback: 'Stoichiometry stays 88.8% O₂ / 11.2% H₂; only excavation mass explodes.' },
          { text: 'Electrolysis stops working below 2%', correct: false, feedback: 'Electrolysis still works, but mining/heating energy per kg rises.' },
        ],
      },
      recap: 'At 5.6 wt% Cabeus ice, modest solar power produces tonnes of propellant without excessive excavation.',
      answer: 'At 5.6% ice, e.g. 16 kW for 30 days (or 10 kW for 45+ days) exceeds 2,000 kg.',
    },
    {
      title: '6:1 Hydrolox O:F reality',
      goal: 'Real hydrolox engines burn fuel-rich (6:1 O:F) with cryogenic boil-off. Produce ≥ 1,000 kg usable propellant at 6:1 O:F with ≥ 5% boil-off.',
      reveal: ['of', 'boil', 'power', 'days'],
      setup: { ofRatio: '6:1', powerKw: 10, icePct: 5.6, boiloffPct: 8, days: 30, unknownIce: false },
      check: (m) => m.ofRatio === '6:1' && m.boiloffPct >= 5 && m.usableProp >= 1000 && m.excessO2 > 0,
      progress: (m) => ({ value: m.ofRatio === '6:1' && m.boiloffPct >= 5 ? m.usableProp : 0, target: 1000, label: `${Math.round(m.usableProp)} kg usable (+${Math.round(m.excessO2)} kg excess O₂)` }),
      hint: 'Notice how LH₂ boil-off shrinks usable fuel even faster at 6:1 because each kg of LH₂ pairs with only 6 kg of LOX.',
      explain: {
        prompt: 'Why is there leftover oxygen when burning at 6:1 O:F from split water?',
        options: [
          { text: 'Water splits at 8:1 O:F by mass, so burning 6:1 leaves ~2 kg of surplus O₂ per kg of H₂', correct: true, feedback: 'Right! Surplus O₂ can be vented—or saved for crew breathing air.' },
          { text: 'Oxygen is created from regolith silicon automatically', correct: false, feedback: 'Only water electrolysis is modeled here.' },
          { text: 'Hydrogen turns into oxygen during boil-off', correct: false, feedback: 'Hydrogen boils off faster, increasing the excess O₂.' },
        ],
      },
      recap: 'Stoichiometric 8:1 water electrolysis produces surplus oxygen when paired with 6:1 hydrolox engines.',
      answer: 'At 6:1 O:F and ≥ 5% boil-off, scale power/days (e.g. 12+ kW for 30 days) for ≥ 1,000 kg usable.',
    },
    {
      title: 'Assay an unknown crater',
      goal: 'Enable Unknown Ice Grade, run the plant, and use the extracted H₂O mass and tonnes of regolith mined to deduce the mystery ice wt%.',
      reveal: ['unknown', 'power', 'days'],
      setup: { ofRatio: '8:1', powerKw: 5, icePct: 5.6, boiloffPct: 0, days: 30, unknownIce: true },
      check: (m) => m.unknownIce && m.soilTonnes > 0 && m.usableProp >= 1000,
      progress: (m) => ({ value: m.unknownIce ? m.usableProp : 0, target: 1000, label: m.unknownIce ? `${Math.round(m.usableProp)} kg H₂O from ${m.soilTonnes.toFixed(1)} t soil` : 'Enable Unknown Ice Grade' }),
      hint: 'wt% = (H₂O mass in kg) / (Soil tonnes × 1,000 kg/t) × 100%.',
      explain: {
        prompt: 'How do you calculate ore grade (wt%) from plant output?',
        options: [
          { text: 'Divide extracted water mass (kg) by total regolith excavated (kg) × 100%', correct: true, feedback: 'Exactly!' },
          { text: 'Multiply solar power by days', correct: false, feedback: 'That gives total kWh energy, not ore grade.' },
          { text: 'Divide LOX by LH₂', correct: false, feedback: 'LOX/LH₂ ratio is fixed by H₂O stoichiometry (8:1).' },
        ],
      },
      recap: 'Ore grade wt% = (m_H2O / m_regolith) × 100%, linking geology directly to mining mass.',
      answer: 'Enable Unknown Ice Grade (3.4 wt%) and divide H₂O kg by regolith kg.',
    },
  ],
  debrief: {
    answer: 'Water splits 88.8% LOX / 11.2% LH₂ by mass; lean regolith (< 2 wt%) multiplies mining mass, while 6:1 engines and H₂ boil-off leave surplus oxygen.',
    mission: 'NASA’s VIPER and PRIME-1 missions were designed to prospect polar ice concentration before committing to full-scale ISRU plants.',
  },
  freePlay: { ofRatio: '6:1', powerKw: 10, icePct: 5.6, boiloffPct: 5, days: 30, unknownIce: false },
  teacher: {
    goal: 'Molar stoichiometry (2 H₂O → 2 H₂ + O₂), limiting reactants (O:F ratio), and mining mass vs. ore grade.',
    misconceptions: ['Splitting water gives equal masses of H₂ and O₂.', '1% ice vs. 5% ice is a small difference.'],
    discuss: ['If you have excess O₂ from a 6:1 engine, how could a lunar base use it?'],
    assumptions: '4.6 kWh/kg base electrolysis + 0.9·(5.6/wt%) thermal extraction; LH₂ boil-off 1×, LOX boil-off 0.25×.',
  },
};
