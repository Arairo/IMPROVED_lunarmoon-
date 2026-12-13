// Built-in client-side Study Loop for all 12 Lunar Science Labs:
//   - Quiz tab: 4 conceptual & viva-style MCQs per lab with instant formula-linked feedback
//   - Key Cards tab: 5 interactive flashcards per lab (principle, formula, units, trap, mission)
// State persists in localStorage and degrades into flat, scannable study notes in Efficient mode.

const QUIZ_KEY = 'lsp.labs.quiz';
const CARDS_KEY = 'lsp.labs.cards';
const LETTERS = ['A', 'B', 'C', 'D'];
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function loadStore(key) {
  try { return JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch { return {}; }
}
function saveStore(key, obj) {
  try { localStorage.setItem(key, JSON.stringify(obj)); } catch {}
}

export const STUDY_DATA = {
  solar: {
    quiz: [
      {
        tag: 'Concept',
        q: 'Why does a flat horizontal solar panel produce only ~15 W out of 592 W at −89° S?',
        opts: [
          'Solar rays graze at ~1.5° elevation, making cos(88.5°) ≈ 0.026',
          'The solar constant I₀ drops to 30 W/m² near the lunar poles',
          'Cold lunar temperatures stop electrons from moving in silicon',
          'Earth permanently shades the South Pole',
        ],
        ans: 0,
        explain: 'P = I₀·cos(θ)·A·η = 1361 × cos(88.5°) × 1.5 × 0.29 ≈ 15.5 W. Only the cosine incidence angle changes.',
      },
      {
        tag: 'Formula check',
        q: 'A 2.0 m² vertical tracking wing (η = 30%) faces a 1.5° polar Sun directly head-on. What power does it output?',
        opts: ['~21 W', '~408 W', '~816 W', '~1,361 W'],
        ans: 2,
        explain: 'Head-on θ = 1.5°, so cos(1.5°) ≈ 0.9997. P ≈ 1361 × 1.0 × 2.0 × 0.30 ≈ 816 W.',
      },
      {
        tag: 'Cycle average',
        q: 'At −89° S, why does a Fixed Vertical panel average roughly half the daily energy of a Vertical Tracking panel?',
        opts: [
          'Tracking panels heat up faster in vacuum',
          'For 180° of the Sun’s loop, rays hit the dark backplate and produce 0 W',
          'Vertical tracking rotates at 100 rpm to cool the cells',
          'Fixed panels reflect all wavelengths except UV',
        ],
        ans: 1,
        explain: 'Integrating cos(φ) over [−90°, +90°] gives 1/π of peak over 360°, losing the entire back half of the cycle.',
      },
      {
        tag: 'Viva check',
        q: 'Why did Apollo equatorial landers use horizontal roof panels instead of tall tracking towers?',
        opts: [
          'The Sun climbs high overhead at equatorial noon, so flat panels face the beam',
          'Solar cells did not rotate in the 1960s',
          'Upright panels only work in the southern hemisphere',
          'Equatorial sunlight has twice the irradiance',
        ],
        ans: 0,
        explain: 'At 0° latitude the Sun rises to ~90° at noon; horizontal mounting aligns the normal straight up toward noon Sun.',
      },
    ],
    cards: [
      { tag: 'Core Law', front: 'Lambert’s Cosine Law for Photovoltaics', back: 'Intercepted sunlight drops as cos(θ), where θ is the angle between the Sun beam and the panel perpendicular normal (⊥).' },
      { tag: 'Formula', front: 'P = I₀ · cos(θ) · A · η', back: 'P = output power (W); I₀ = 1,361 W/m²; cos(θ) = n̂ · ŝ (clamped ≥ 0); A = area (m²); η = conversion efficiency (0–1).' },
      { tag: 'Constant', front: '1,361 W/m² & 1.54° Obliquity', back: 'Space irradiance at 1 AU stays 1,361 W/m² everywhere on the Moon. The 1.54° spin tilt keeps polar Sun paths near 0°–2° elevation.' },
      { tag: 'Common Trap', front: 'Peak Az = 0° ≠ Cycle Average', back: 'Never judge a fixed vertical wall from a single Az = 0° snapshot—sweep all 360° or half the lunar day disappears.' },
      { tag: 'Mission Link', front: 'Lockheed Martin Vertical Polar Arrays', back: 'Modern south-pole designs unfold 10–20 m vertical rotating solar masts above foreground boulder and ridge shadows.' },
    ],
  },

  horizon: {
    quiz: [
      {
        tag: 'Optics',
        q: 'Why does solar power ramp down over roughly an hour at a polar ridge instead of snapping off instantly?',
        opts: [
          'Thick lunar atmosphere refracts twilight rays',
          'The Sun spans a ~0.53° disk, so ridges slice across it gradually',
          'LOLA altimeters smooth out all mountain peaks',
          'Light travels slower near high elevation',
        ],
        ans: 1,
        explain: 'With solar angular radius r_sun ≈ 0.266°, the disk transitions through partial-segment eclipse before 0% visibility.',
      },
      {
        tag: 'Engineering trade',
        q: 'On Connecting Ridge, raising a mast from 2 m to 20 m cuts darkness sharply, whereas 35 m to 50 m adds very little. Why?',
        opts: [
          'Higher masts are blocked by Earth’s shadow',
          'Local foreground humps are cleared early, leaving only far mountains whose horizon angle barely shifts',
          'Photons lose energy above 25 m altitude',
          'Distant hills rise faster than mast height',
        ],
        ans: 1,
        explain: 'Clearing nearby terrain yields immediate horizon drops Δel ≈ Δh / d; distant ridges at many km distance show diminishing returns.',
      },
      {
        tag: 'PSR physics',
        q: 'Why cannot even a 50 m mast bring sunlight to the floor of Shackleton Crater?',
        opts: [
          'Crater walls tower kilometres above the floor, far steeper than a 1.5° polar Sun',
          'Basalt rock absorbs all light above 10 m',
          'The Sun never reaches southern latitudes',
          'Dust clouds fill every polar crater',
        ],
        ans: 0,
        explain: 'Deep crater walls elevate the local horizon well above 2°, forming a Permanently Shadowed Region (PSR) ~40 K cold trap.',
      },
      {
        tag: 'Viva check',
        q: 'In horizon modeling, why do polar sites swing in sunlit percentage between January and October?',
        opts: [
          'The Moon orbits twice as fast in winter',
          'The 1.54° lunar axial tilt shifts sub-solar latitude across the year',
          'Comets dim the Sun seasonally',
          'Radio interference alters solar elevation',
        ],
        ans: 1,
        explain: 'Even a tiny ±1.5° sub-solar latitude shift decides whether a grazing Sun clears or dips behind crater rims.',
      },
    ],
    cards: [
      { tag: 'Principle', front: 'Local Horizon vs. Sun Elevation', back: 'Direct solar disk center clears terrain only when el_sun > el_horizon(azimuth). Partial disk edges span ±0.266°.' },
      { tag: 'Formula', front: 'visibleDisk = f((el_sun − el_hor) / 0.266°)', back: 'Circular-segment occlusion formula yielding smooth 0–100% power transitions across crater rims.' },
      { tag: 'Dataset', front: 'NASA LRO LOLA Altimetry & 0.53° Sun', back: 'Combines 20 m polar tiles & global DEM skylines with the ~0.53° angular diameter of the Sun at 1 AU.' },
      { tag: 'Common Trap', front: '“Just Build a Taller Tower Anywhere”', back: 'Mast height helps on ridge crests to clear nearby boulders/ridges—never inside a deep kilometre-scale crater floor.' },
      { tag: 'Mission Link', front: 'VIPER Safe Havens (< 50 h Dark Limit)', back: 'Polar rovers jump between sunlit ridges where dark periods stay under ~50 hours before batteries freeze.' },
    ],
  },

  comms: {
    quiz: [
      {
        tag: 'Geometry',
        q: 'If the same face of the Moon always points toward Earth, why can a polar lander lose direct radio sight?',
        opts: [
          'Optical libration causes Earth to bob ±7° in azimuth and elevation behind ridges',
          'Solar wind blows radio beams off course every night',
          'The Deep Space Network shuts off after sunset',
          'Earth rotates away from the Moon for 14 days',
        ],
        ans: 0,
        explain: 'Because the Moon’s orbit is elliptical and inclined, optical libration moves Earth across local polar mountains over 27.3 days.',
      },
      {
        tag: 'Link budget',
        q: 'Holding distance and transmitter fixed, how does halving data rate (e.g., 1024 → 512 kbps) change link margin?',
        opts: [
          'Drops margin by −3 dB',
          'Boosts margin by +3.0 dB (twice as much energy per bit)',
          'Doubles margin to 2× dB',
          'No change—bandwidth does not affect SNR',
        ],
        ans: 1,
        explain: 'Required power scales linearly with bit rate: 10·log₁₀(2) ≈ 3.01 dB more margin when data rate is halved.',
      },
      {
        tag: 'Latency',
        q: 'What is the approximate round-trip radio light delay between Houston and the Moon?',
        opts: ['~0.05 s', '~1.28 s', '~2.56 s', '~8.3 min'],
        ans: 2,
        explain: 'One-way light time at 384,400 km is 3.844×10⁸ / c ≈ 1.28 s, making round-trip command-and-confirm delay ~2.56 s.',
      },
      {
        tag: 'Viva check',
        q: 'Why did Chang’e 4 require the Queqiao relay satellite at Earth–Moon L2?',
        opts: [
          'To boost X-band frequency upward',
          'Earth is permanently hidden below the horizon on the far side',
          'To shield electronics from cosmic rays',
          'Far-side dust blocks S-band waves above 10 km',
        ],
        ans: 1,
        explain: 'A lander in Von Kármán crater on the far side has the entire Moon between it and Earth—zero direct line of sight.',
      },
    ],
    cards: [
      { tag: 'Principle', front: 'Free-Space Path Loss & Line of Sight', back: 'RF waves weaken with distance squared (1/d²) over ~384,400 km and suffer knife-edge diffraction loss near terrain ridges.' },
      { tag: 'Formula', front: 'Margin = EIRP + G/T − FSPL − 10·log₁₀(R_b) − k_B − req', back: 'EIRP (dBW) = Tx power + antenna gain; FSPL = 20·log₁₀(4πd/λ); Margin ≥ +3 dB ensures a clean link.' },
      { tag: 'Units & Delay', front: 'Decibels (dB) & ~1.28 s One-Way', back: '+3 dB = 2× signal margin; +10 dB = 10×. Earth–Moon light delay runs ~1.25–1.35 s one-way.' },
      { tag: 'Common Trap', front: 'Earth Limb Visible ≠ Clean RF Center Link', back: 'When Earth skims right at the skyline, terrain grazing can still cost up to 6 dB before Earth’s center is fully blocked.' },
      { tag: 'Mission Link', front: 'NASA DSN 34 m Dishes & Queqiao Relays', back: 'Goldstone, Madrid, and Canberra provide continuous coverage as Earth rotates; orbital relays cover shadowed far-side sites.' },
    ],
  },

  battery: {
    quiz: [
      {
        tag: 'Efficiency',
        q: 'Why does dropping one-way charge/discharge efficiency from 95% to 75% rapidly shrink usable storage?',
        opts: [
          'Solar panels generate 25% fewer Watts',
          'Heat losses apply both going in and coming out, so round-trip efficiency is 0.75² ≈ 56%',
          'Load power automatically triples at low efficiency',
          'Space vacuum cools batteries into higher voltage',
        ],
        ans: 1,
        explain: 'Charging multiplies ΔE by η_chg and discharging divides load by η_dis, compounding losses to η².',
      },
      {
        tag: 'Sizing math',
        q: 'Roughly how much usable energy must a battery supply for an 80 W load across a 354-hour equatorial night?',
        opts: ['~2.8 kWh', '~8.0 kWh', '~28.3 kWh (before reserve & losses)', '~354 kWh'],
        ans: 2,
        explain: 'E = P · t = 0.08 kW × 354 h = 28.32 kWh. Adding 20% SOC reserve pushes capacity well past 35 kWh.',
      },
      {
        tag: 'Comparison',
        q: 'Why can Connecting Ridge survive 30 days on an ~18 kWh battery (120 W) while Apollo 11 needs > 45 kWh?',
        opts: [
          'Connecting Ridge shadows last only ~2–4 days instead of 14.8 continuous days',
          'Apollo 11 sits farther from the Sun',
          'Polar batteries weigh half as much per kWh',
          'Moon dust powers rovers at night near the pole',
        ],
        ans: 0,
        explain: 'Battery capacity is proportional to longest continuous darkness duration, not total monthly darkness.',
      },
      {
        tag: 'Viva check',
        q: 'What does “Min SOC ≥ 20%” guard against in lunar spacecraft engineering?',
        opts: [
          'Deep-discharge cell damage and keeps reserve margin for survival heaters',
          'Overcharging above 100% during midnight',
          'Sunlight blinding optical sensors',
          'Excess gravitational drag on heavy packs',
        ],
        ans: 0,
        explain: 'Lithium-ion cells degrade rapidly if drained to 0%, leaving zero margin for unexpected shadow extensions.',
      },
    ],
    cards: [
      { tag: 'Conservation', front: 'Day Surplus vs. Night Deficit', back: 'When P_solar > P_load, excess power charges the battery up to 100%; when P_solar < P_load, the battery drains to sustain the load.' },
      { tag: 'Formula', front: 'ΔE_chg = (P_sol−P_load)η·Δt  |  ΔE_dis = −(P_load−P_sol)/η·Δt', back: 'Round-trip delivered energy scales as η_chg × η_dis = η², penalizing low-efficiency packs twice.' },
      { tag: 'Benchmarks', front: '~354 h Equatorial Night vs. Ridge Shadows', back: 'At 100 W, equatorial survival consumes ~35.4 kWh per night; polar ridges only need ~5–15 kWh depending on month.' },
      { tag: 'Common Trap', front: 'Matching Load W with Battery Wh', back: 'Power (Watts) × Time (hours) = Energy (Wh). A 100 W load drains a 10 kWh battery in 100 h (~4.2 days), not 14 days!' },
      { tag: 'Mission Link', front: 'Apollo LRV Single-Day Design & Polar Safe Havens', back: 'Apollo 15–17 avoided 354-hour night survival; modern polar landers target bright ridges or carry Radioisotope Heater Units.' },
    ],
  },

  rocket: {
    quiz: [
      {
        tag: 'Equation behavior',
        q: 'Why does doubling spacecraft Δv increase required propellant far more than 2×?',
        opts: [
          'Propellant grows exponentially (exp(Δv/v_e) − 1) because fuel itself has mass that must be accelerated earlier',
          'Air drag grows quadratically in cislunar space',
          'Earth gravity strengthens when launching twice as fast',
          'Liquid oxygen boils twice as fast during long burns',
        ],
        ans: 0,
        explain: 'Every extra kg of fuel needed for late-mission burns forces earlier burns to push that extra fuel mass too.',
      },
      {
        tag: 'Launch site physics',
        q: 'Why does launching eastward from Sriharikota (13.7° N) beat Kennedy Space Center (28.6° N) for rotational speed boost?',
        opts: [
          'Surface speed ω·R·cos(latitude) is larger near the equator',
          'The Moon orbits exclusively above 13.7° N latitude',
          'Sea-level gravity is 50% weaker at Sriharikota',
          'Tropical ocean water pushes rockets upward',
        ],
        ans: 0,
        explain: 'Earth’s eastward rotational velocity peaks at 0° equator (~0.465 km/s) and drops with cos(latitude).',
      },
      {
        tag: 'Mission trade',
        q: 'How can a ~100-day Low-Energy trajectory deliver higher payload fraction λ than a 3-day Direct transfer?',
        opts: [
          'It flies faster past Mars to gather mass',
          'Solar gravity perturbations shape the orbit for gentler lunar capture (smaller LOI Δv)',
          'Engines gain extra Isp after 30 days in vacuum',
          'The Moon moves closer during slow transfers',
        ],
        ans: 1,
        explain: 'Weak stability boundary trajectories borrow Sun-Earth tidal gravity to enter lunar orbit with smaller braking Δv.',
      },
      {
        tag: 'Viva check',
        q: 'In the payload fraction λ = m_dry / m_wet, what raises λ toward 0.45+ for a fixed Δv?',
        opts: [
          'Higher engine specific impulse I_sp (higher exhaust velocity v_e = g₀·I_sp)',
          'Heavier structural mass m_dry',
          'Launching westward against Earth’s rotation',
          'Adding extra propellant reserve margin',
        ],
        ans: 0,
        explain: 'Since λ = 1 / exp(Δv / v_e) (neglecting reserve), raising I_sp cuts the exponent and frees mass for science payload.',
      },
    ],
    cards: [
      { tag: 'Core Law', front: 'Tsiolkovsky Rocket Equation', back: 'Fuel needed accelerates both dry payload and unburned propellant, driving exponential wet-mass growth with Δv.' },
      { tag: 'Formula', front: 'm_prop = m_dry · (exp(Δv / (g₀ · I_sp)) − 1) · 1.05', back: 'g₀ = 9.80665 m/s²; v_e = g₀·I_sp is exhaust speed; 1.05 includes a 5% propellant reserve.' },
      { tag: 'Units', front: 'I_sp (seconds) & λ = m_dry / m_wet', back: 'Storable hypergolics ~310–320 s; Hydrolox ~450 s. Payload fraction λ drops steeply if wet mass balloons.' },
      { tag: 'Common Trap', front: 'Fastest Trip ≠ Smallest Fuel Tank', back: 'Direct transfers arrive in ~3–4 days (essential for crew) but demand larger braking Δv than ballistic low-energy routes.' },
      { tag: 'Mission Link', front: 'CAPSTONE, Danuri & Chandrayaan-3', back: 'Smaller unmanned spacecraft use Phasing Loops or Weak-Stability Low-Energy paths to maximize science mass inside launcher caps.' },
    ],
  },

  gravity: {
    quiz: [
      {
        tag: 'Scaling law',
        q: 'Ignoring air drag, if a ball reaches 20 m on Earth, how far does the exact same launch reach on the Moon (g ≈ g_⊕ / 6)?',
        opts: ['~3.3 m', '~20 m', '~40 m', '~120 m (6× farther)'],
        ans: 3,
        explain: 'R = v₀² sin(2θ) / g is inversely proportional to g. With 1/6th gravity (1.622 vs. 9.807 m/s²), range scales 6.05×.',
      },
      {
        tag: 'Angle check',
        q: 'On the Moon at v₀ = 20 m/s, which two complementary launch angles hit the exact same target distance?',
        opts: ['15° and 45°', '30° and 60°', '20° and 80°', '45° and 90°'],
        ans: 1,
        explain: 'sin(2×30°) = sin(60°) = sin(120°) = sin(2×60°). Complementary angles share identical range; 45° gives the peak.',
      },
      {
        tag: 'Velocity power',
        q: 'Doubling launch velocity v₀ at fixed angle multiplies horizontal range by:',
        opts: ['2×', '4× (since R ∝ v₀²)', '6×', '8×'],
        ans: 1,
        explain: 'Both horizontal speed and hang time double, multiplying range R = (v₀ cosθ)(2v₀ sinθ/g) by 2 × 2 = 4×.',
      },
      {
        tag: 'Viva check',
        q: 'In Apollo 15’s vacuum drop test, why did a heavy falcon feather hit lunar soil at the same instant as a hammer?',
        opts: [
          'Astronaut Dave Scott threw the feather harder',
          'Without air drag, gravitational acceleration g = 1.622 m/s² acts identically regardless of mass',
          'The Moon has weak magnetic buoyancy',
          'Feathers gain extra mass in vacuum',
        ],
        ans: 1,
        explain: 'In F = m·g = m·a, mass cancels completely, leaving every object accelerating downward at exact g.',
      },
    ],
    cards: [
      { tag: 'Core Physics', front: 'Zero-Drag Parabolic Kinematics', back: 'Horizontal speed v_x remains constant while vertical speed decelerates at constant g, producing a clean symmetric parabola.' },
      { tag: 'Formula', front: 'R = v₀² sin(2θ)/g  ·  H = (v₀ sinθ)²/(2g)  ·  T = 2v₀ sinθ/g', back: 'g_moon = 1.622 m/s²; g_mars = 3.721 m/s²; g_earth = 9.807 m/s².' },
      { tag: 'Key Check', front: 'Deducing Unknown g from R & T', back: 'From measured v₀, θ, and hang time T: g = 2·v₀·sin(θ) / T. Or from peak range: g = v₀²·sin(2θ) / R.' },
      { tag: 'Common Trap', front: 'Assuming Heavy Objects Drop Faster', back: 'Air resistance causes feathers to flutter on Earth—on the airless Moon, hammer and feather strike simultaneously.' },
      { tag: 'Mission Link', front: 'Apollo 14 Golf Shot & Ballistic Regolith Spray', back: 'Kicked or rover-flung lunar dust travels in sharp ballistic vacuum arcs with zero billowing dust clouds.' },
    ],
  },

  thermal: {
    quiz: [
      {
        tag: 'Climate comparison',
        q: 'Why does the Moon’s equator swing +120 °C to −170 °C over a month while Earth’s stays mild?',
        opts: [
          'The Moon lacks an atmosphere or oceans to absorb, store, and circulate thermal energy',
          'Earth stays farther from the Sun than the Moon at night',
          'Lunar basalt has infinite thermal conductivity',
          'Solar irradiance triples at the Moon',
        ],
        ans: 0,
        explain: 'In vacuum, sunlight heats regolith straight to local radiative balance and night drops unimpeded toward 3 K space.',
      },
      {
        tag: 'Stefan-Boltzmann',
        q: 'According to T = (q_abs / εσ)^(1/4), what happens to equilibrium Kelvin temperature if absorbed flux q_abs rises 16×?',
        opts: [
          'Temperature rises 16×',
          'Temperature rises 4×',
          'Temperature doubles (2×, since 16^0.25 = 2)',
          'Temperature rises by 16 K',
        ],
        ans: 2,
        explain: 'Radiated power scales as T⁴, so Kelvin temperature grows very slowly with absorbed flux: T ∝ q^0.25.',
      },
      {
        tag: 'Thermal control',
        q: 'Increasing a habitat roof’s Bond albedo A from 0.12 to 0.70 cools it sharply because:',
        opts: [
          'Only (1 − A) = 30% of incoming sunlight is absorbed instead of 88%',
          'Higher albedo blocks gravitational heating',
          'It stops infrared emission',
          'Albedo reduces solar elevation angle',
        ],
        ans: 0,
        explain: 'Absorbed solar flux q = (1 − A)·I₀·cos Z drops nearly 3× when A jumps from 0.12 to 0.70.',
      },
      {
        tag: 'Viva check',
        q: 'What causes temperatures just after lunar sunset to drop gradually instead of plunging instantly to 40 K?',
        opts: [
          'Earthshine radiates +50 °C',
          'Thermal inertia C·dT/dt of the top centimeters of regolith releases stored daytime heat',
          'Deep volcanic vents open at sunset',
          'Refracted twilight slows cooling',
        ],
        ans: 1,
        explain: 'Regolith thermal skin stores sensible heat during lunar noon and conducts/radiates it out over early night.',
      },
    ],
    cards: [
      { tag: 'Core Law', front: 'Stefan–Boltzmann Radiative Equilibrium', back: 'Every surface radiates energy σ·ε·T⁴ back to space; temperature stabilizes where outgoing IR balances absorbed sunlight.' },
      { tag: 'Formula', front: 'T = [ ((1 − A)·I₀·cos Z + q₀) / (ε·σ) ]^(1/4)', back: 'σ = 5.67×10⁻⁸ W/(m²·K⁴); A = Bond albedo; ε = IR emissivity (~0.95); always compute T in Kelvin first!' },
      { tag: 'Extremes', front: '+120 °C Noon · −170 °C Night · 40 K PSRs', back: 'Basalt albedo (0.12) heats to ~393 K at equatorial noon; permanently shadowed polar craters cool to ~40 K (−233 °C).' },
      { tag: 'Common Trap', front: 'Plugging Celsius Directly into T⁴', back: 'T⁴ radiation math MUST use absolute Kelvin (K = °C + 273.15). Halving °C does not halve T⁴ radiation!' },
      { tag: 'Mission Link', front: 'LRO Diviner Thermal Mapping', back: 'Diviner measured cooling rates across lunar night to map rocky vs. powdery regolith and confirm ~40 K ice cold traps.' },
    ],
  },

  eclipse: {
    quiz: [
      {
        tag: 'Orbit geometry',
        q: 'Why don’t we observe a total lunar eclipse every single month at Full Moon?',
        opts: [
          'The Moon’s orbit is tilted ~5.145° to the ecliptic, so it usually passes above or below Earth’s shadow cone',
          'Earth’s umbra is narrower than the Moon at 384,400 km',
          'New Moon is the phase that aligns with Earth’s shadow',
          'The Sun switches off during syzygy',
        ],
        ans: 0,
        explain: 'A lunar eclipse only occurs when Full Moon happens near one of the two orbital nodes crossing the ecliptic plane.',
      },
      {
        tag: 'Shadow cones',
        q: 'Where is Earth’s umbral angular radius θ_umbra wider (~0.76° vs ~0.64°)?',
        opts: [
          'At apogee (406,700 km)',
          'At perigee (356,400 km), closer to Earth where the tapering shadow cone is thicker',
          'Both have identical umbra angular width',
          'Only at 90° quadrature',
        ],
        ans: 1,
        explain: 'Since Earth is wider than the Moon, its umbra tapers slowly; closer to Earth (perigee) the shadow cone is wider.',
      },
      {
        tag: 'Power impact',
        q: 'Why is a total lunar eclipse a critical battery emergency for a lunar lander even at equatorial noon?',
        opts: [
          'Direct solar irradiance plunges from 1,361 W/m² to 0 W/m² across the near side for ~1–1.7 hours',
          'Lunar dust melts off solar cells',
          'The Moon’s gravity spikes 3× inside Earth’s umbra',
          'Eclipses last 14 days continuously',
        ],
        ans: 0,
        explain: 'Earth physically blocks the Sun mid-day; surface temperatures plunge rapidly while solar arrays output zero Watts.',
      },
      {
        tag: 'Viva check',
        q: 'Why does the Moon glow copper-red (“Blood Moon”) instead of disappearing pitch-black inside Earth’s umbra?',
        opts: [
          'Rayleigh scattering in Earth’s atmosphere filters blue light and refracts red sunset wavelengths into the umbra',
          'Moon rocks glow red from impact friction',
          'Solar panels reflect red light backward',
          'Lunar volcanoes illuminate the surface',
        ],
        ans: 0,
        explain: 'Earth’s atmosphere acts as a red ring lens, bending sunlight through Rayleigh-reddened sunrise/sunset angles.',
      },
    ],
    cards: [
      { tag: 'Geometry', front: 'Penumbra vs. Central Umbra Cone', back: 'In the Penumbra only part of Earth blocks the Sun; inside the inner Umbra 100% of direct solar disk light is cut off.' },
      { tag: 'Formula', front: 'θ_umbra ≈ (R_⊕ / d) − (R_⊙ − R_⊕) / AU', back: 'Yields ~0.69° at mean distance 384,400 km—more than twice the Moon’s ~0.26° angular radius (diameter ~0.52°).' },
      { tag: 'Key Tilt', front: '5.145° Ecliptic Inclination', back: 'Eclipses require separation sep = √(x² + offset²) < θ_umbra + r_moon, happening only near eclipse seasons.' },
      { tag: 'Common Trap', front: 'Confusing Lunar Phase with Shadow', back: 'Lunar eclipses happen ONLY at Full Moon (Earth between Sun & Moon), whereas monthly phases come from viewing angle.' },
      { tag: 'Mission Link', front: 'Blue Ghost M1 Total Eclipse (March 2025)', back: 'Landers survive ~100 minutes of daytime umbral darkness solely on batteries and thermal blankets until sunlight returns.' },
    ],
  },

  rover: {
    quiz: [
      {
        tag: 'Force balance',
        q: 'On a 16° slope with loose regolith, why does adding heavy ballast mass NOT cure wheel slip?',
        opts: [
          'Added mass lowers battery voltage immediately',
          'Both downhill force and max tire grip scale with mass m, so weight cancels out in F_req ≤ μ·F_N',
          'Regolith friction coefficient μ drops to zero under heavy loads',
          'Gravity disappears on inclines',
        ],
        ans: 1,
        explain: 'm·g·(sinα + C_rr·cosα) ≤ μ·m·g·cosα simplifies cleanly to tan(α) ≤ μ − C_rr—independent of mass m!',
      },
      {
        tag: 'Motor stalls',
        q: 'Your 600 kg rover grips cleanly on a 14° slope, yet its 500 W motor stalls mid-climb. What fixes it without lightening cargo?',
        opts: [
          'Slow down (reduce speed v), since traction motor power is P = F_req · v / η',
          'Drive faster so momentum carries it up instantaneously',
          'Add 200 kg of ballast rocks',
          'Switch off the Free-Body Diagram',
        ],
        ans: 0,
        explain: 'Force demand F_req is fixed by mass and slope. Halving drive speed v halves required mechanical Wattage!',
      },
      {
        tag: 'Range optimization',
        q: 'Why does crawling very slowly (0.25 m/s) shrink a rover’s 5 kWh range compared to a moderate cruise (~1.5 m/s)?',
        opts: [
          'Motors freeze below 0.5 m/s',
          'Steady 65 W avionics & heater power drains the battery for hours while covering very little distance',
          'Tire friction doubles at walking speed',
          'Lunar gravity is stronger when moving slowly',
        ],
        ans: 1,
        explain: 'Total hours = E / (P_drive + 65 W). Crawling wastes huge fractions of battery energy keeping computers and heaters alive.',
      },
      {
        tag: 'Viva check',
        q: 'Using tan(α_max) = μ − C_rr, roughly what is the maximum climbable slope on Fluffy Crater Rim (μ = 0.22, C_rr = 0.12)?',
        opts: ['~5.7°', '~14°', '~22°', '~45°'],
        ans: 0,
        explain: 'arctan(0.22 − 0.12) = arctan(0.10) ≈ 5.7°—explaining why deep powdery crater rims trap rovers easily!',
      },
    ],
    cards: [
      { tag: 'Two Limits', front: 'Wheel Slip (Traction) vs. Motor Stall (Power)', back: 'Slip occurs when uphill force > soil grip (μ·F_N); Motor Stall occurs when P_req = F_req·v/η + 65 W exceeds motor Watts.' },
      { tag: 'Formulas', front: 'F_req = mg(sinα + C_rr cosα)  |  tan α_max = μ − C_rr', back: 'g = 1.622 m/s²; drivetrain efficiency η = 0.78; baseline avionics/heaters P_base = 65 W.' },
      { tag: 'Soil Regimes', front: 'Highland μ=0.48 · Mare μ=0.32 · Rim μ=0.22', back: 'Fluffy dust also raises rolling resistance C_rr from 0.04 to 0.12, eating motor power on every metre.' },
      { tag: 'Common Trap', front: '“Heavier Vehicles Always Grip Better”', back: 'In linear Coulomb soil traction, mass cancels out completely. Only gentler slope angles or grouser-friendly soil stop slip!' },
      { tag: 'Mission Link', front: 'Apollo LRV (~745 W) & VIPER Traverse Limits', back: 'Lunar traverse planners route around slopes steeper than ~15–20° and balance speed between motor heat and heater time.' },
    ],
  },

  crater: {
    quiz: [
      {
        tag: 'Kinetic energy',
        q: 'An asteroid hits at 40 km/s instead of 20 km/s with the same mass. How does impact energy change?',
        opts: ['2× higher', '4× higher (since E_k = ½mv²)', '8× higher', '0.44× higher'],
        ans: 1,
        explain: 'Velocity is squared in ½mv², so doubling impact speed quadruples kinetic energy.',
      },
      {
        tag: 'Morphology threshold',
        q: 'At roughly what rim-to-rim diameter do lunar craters shift from simple bowls to terraced walls + central peaks?',
        opts: ['~1 km', '~5 km', '~15 km', '~100 km'],
        ans: 2,
        explain: 'Above ~15 km on the Moon, steep transient cavity walls slump into terraces and compressed bedrock rebounds into a central peak.',
      },
      {
        tag: 'Scaling law',
        q: 'Why does crater diameter scale slower with speed (~v^0.44) than impact kinetic energy (v²)?',
        opts: [
          'Excavating wider craters lifts rock volume ∝ D³ against planetary gravity',
          'Fast asteroids vaporize completely before touching down',
          'Ice impactors bounce back into orbit',
          'Gravity pulls faster projectiles horizontally',
        ],
        ans: 0,
        explain: 'Pi-group gravity scaling balances kinetic energy (~D_c³·g·ρ) against impactor momentum/energy, compressing exponents.',
      },
      {
        tag: 'Viva check',
        q: 'Compare two 500 m projectiles at 20 km/s: porous ice (1,000 kg/m³) vs. iron (7,800 kg/m³). How much more energy does iron carry?',
        opts: ['1.3×', '2.8×', '7.8× more energy', '60× more energy'],
        ans: 2,
        explain: 'Since mass m = ρ·V and speed is fixed, impact energy scales linearly with projectile density ρ (7,800 / 1,000 = 7.8×).',
      },
    ],
    cards: [
      { tag: 'Morphology', front: 'Simple Bowl (< 15 km) vs. Complex Peak (≥ 15 km)', back: 'Small impacts leave smooth parabola bowls; large craters undergo gravitational wall slumping and elastic floor uplift.' },
      { tag: 'Formulas', front: 'E_k = ½ m v²  |  D_c ≈ 1.16 (ρ_i/ρ_t)^(1/3) D_i^0.78 v^0.44 g^(−0.22)', back: 'E_k converted to Megatonnes TNT via 1 Mt = 4.184×10¹⁵ J; lunar target crust ρ_t ≈ 2,700 kg/m³.' },
      { tag: 'Density Tiers', front: 'Ice 1,000 · Rock 3,000 · Iron 7,800 kg/m³', back: 'Diameter also triples energy by D³ (m ∝ r³), making big iron asteroids disproportionately devastating.' },
      { tag: 'Common Trap', front: 'Thinking Central Peaks Are Volcanoes', back: 'Crater central peaks like Tycho’s are deep basement rock blasted upward by plastic/elastic rebound—not volcanic vents!' },
      { tag: 'Mission Link', front: 'LROC Tycho (85 km) & Lunar Chronology', back: 'Counting crater size-frequency distributions via LROC photography dates planetary surfaces across the Solar System.' },
    ],
  },

  tides: {
    quiz: [
      {
        tag: 'Physics law',
        q: 'Why does tidal force depend on 1/d³ instead of 1/d² like Newtonian gravitational pull?',
        opts: [
          'Tides arise from the difference (spatial gradient) in gravity across Earth’s diameter, introducing an extra 1/d factor',
          'Seawater shields gravity proportionally to distance',
          'Moonlight pressure subtracts 1/d',
          'Centrifugal force cancels Earth’s mass',
        ],
        ans: 0,
        explain: 'd/dd (GM/d²) = −2GM/d³: because Earth spans width 2R, the near side feels stronger pull than center, stretching oceans.',
      },
      {
        tag: 'Superposition',
        q: 'With solar tidal amplitude = 0.46× lunar, what is the Spring Tide vs. Neap Tide net ocean bulge ratio?',
        opts: [
          '1.46× Spring vs. 0.54× Neap (~2.7× ratio)',
          '1.00× Spring vs. 0.00× Neap',
          '2.00× Spring vs. 1.00× Neap',
          '0.46× Spring vs. 1.46× Neap',
        ],
        ans: 0,
        explain: 'New & Full Moon align Sun and Moon bulges (1 + 0.46 = 1.46×); Quarter Moon cancels partially (1 − 0.46 = 0.54×).',
      },
      {
        tag: 'Historical Moon',
        q: 'Four billion years ago, when the Moon orbited at half today’s distance (~192,200 km), how strong were lunar tides?',
        opts: ['2× stronger', '4× stronger', '8× stronger (2³ = 8)', 'Unchanged'],
        ans: 2,
        explain: 'By 1/d³, halving orbital separation multiplies tidal stresses by 2³ = 8×.',
      },
      {
        tag: 'Viva check',
        q: 'If a moon orbits Earth without rotating on its own axis at all (0 spins per orbit), what would Earthlings see?',
        opts: [
          'Still only the near side',
          'All sides of that moon over one month—meaning 1:1 tidal locking actually requires spinning once per orbit!',
          'Only the north pole',
          'Zero tides',
        ],
        ans: 1,
        explain: 'To keep one hemisphere perpetually pointed toward the center of a circle, an object must rotate 360° once per revolution.',
      },
    ],
    cards: [
      { tag: 'Core Physics', front: 'Dual Bulges Along Earth–Moon Line', back: 'Gravity gradient pulls water toward the sub-lunar point and leaves a second symmetric bulge on the opposite hemisphere.' },
      { tag: 'Formulas', front: 'a_tide = 2 G M R / d³  |  Spring = 1 + 0.46  |  Neap = 1 − 0.46', back: 'Mean Earth–Moon separation d₀ = 384,400 km; solar tidal strength ≈ 46% of modern lunar tide.' },
      { tag: 'Synchrony', front: '1:1 Tidal Locking = Spin Period Matches Orbit', back: 'Earth’s tidal torque slowed early lunar spin until 1 rotation = 1 orbital revolution (27.3 days).' },
      { tag: 'Common Trap', front: '“Spring Tides Happen Only in Springtime / Full Moon”', back: 'Spring tides refer to “springing forth” twice a month—occurring equally at BOTH New Moon and Full Moon!' },
      { tag: 'Mission Link', front: 'Apollo Retroreflectors (+3.8 cm/year Drift)', back: 'Tidal friction drags Earth’s rotational energy into the Moon’s orbit, pushing the Moon outward ~3.8 cm every year.' },
    ],
  },

  isru: {
    quiz: [
      {
        tag: 'Stoichiometry',
        q: 'Splitting 900 kg of pure lunar water (H₂O → H₂ + ½O₂) yields approximately how much liquid oxygen (LOX) and liquid hydrogen (LH₂)?',
        opts: [
          '450 kg LOX + 450 kg LH₂',
          '~799 kg LOX (88.8%) + ~101 kg LH₂ (11.2%)',
          '~101 kg LOX + ~799 kg LH₂',
          '900 kg LOX + 0 kg LH₂',
        ],
        ans: 1,
        explain: 'Molar masses: O ≈ 15.999 g/mol out of H₂O ≈ 18.015 g/mol (88.8% oxygen mass fraction, 11.2% hydrogen).',
      },
      {
        tag: 'Ore grade impact',
        q: 'If crater regolith contains 1.0 wt% ice instead of LCROSS-grade 5.6 wt%, how does mining mass change per tonne of water?',
        opts: [
          'Requires 5.6× more excavated regolith (100 t of soil per tonne H₂O vs. ~17.9 t)',
          'Needs 5.6× less dirt',
          'Changes oxygen/hydrogen ratio to 6:1',
          'Produces zero boil-off loss',
        ],
        ans: 0,
        explain: 'M_soil = M_H2O / (wt%/100). Poor ore multiplies excavation mass & thermal heating losses per kg extracted.',
      },
      {
        tag: 'Engine ratio',
        q: 'Why does a fuel-rich 6:1 O:F hydrolox rocket engine create surplus leftover oxygen from split water?',
        opts: [
          'Water splits at an ~8:1 O:F mass ratio, so pairing 1 kg H₂ with only 6 kg O₂ leaves ~2 kg O₂ spare',
          'Oxygen freezes solid while hydrogen stays liquid',
          'Electrolyzers create extra O₂ from solar radiation',
          '6:1 burns nitrogen from lunar vacuum',
        ],
        ans: 0,
        explain: 'Excess oxygen doesn’t go to waste on a lunar base—it can supply habitat breathing air and life support!',
      },
      {
        tag: 'Viva check',
        q: 'Why does cryogenic LH₂ boil-off severely penalize usable hydrolox propellant even though H₂ is only 11.2% of water by mass?',
        opts: [
          'H₂ is the limiting reactant: losing 1 kg of boiled-off LH₂ strands 6–8 kg of usable paired LOX',
          'LOX stops burning without Earth atmosphere',
          'H₂ weighs more than O₂ per mole',
          'Hydrogen makes tanks heavier',
        ],
        ans: 0,
        explain: 'Because hydrogen boils at 20 K and gates total O:F propellant combustion, small H₂ leaks shrink total usable thrust fuel dramatically.',
      },
    ],
    cards: [
      { tag: 'Electrolysis', front: '2 H₂O + Electrical Energy → 2 H₂ + O₂', back: 'Solar power sublimates crater ice and splits liquid/vapor water via PEM electrolyzers into LOX and LH₂ propellants.' },
      { tag: 'Stoichiometry', front: '88.8% LOX (16/18)  ·  11.2% LH₂ (2/18)', back: 'At 8:1 O:F every atom matches water stoichiometry; at fuel-rich 6:1 O:F, hydrogen availability caps usable fuel and vents surplus O₂.' },
      { tag: 'Energy Cost', front: '~4.6–5.5+ kWh per kg H₂O', back: 'Lean regolith (< 2 wt%) increases thermal mining energy per kg of vapor plus mechanical excavation volume (M_soil = m_H2O / wt%).' },
      { tag: 'Common Trap', front: 'Assuming Water Splits 50/50 by Weight', back: 'Volume gas ratio is 2:1 H₂:O₂, yet by MASS oxygen dominates nearly 9:1 because an O atom weighs ~16× a single H atom!' },
      { tag: 'Mission Link', front: 'LCROSS Cabeus Crater (~5.6 wt% Water Ice)', back: 'In 2009 NASA confirmed water ice in permanently shadowed polar craters—enabling Moon-made lander propellant.' },
    ],
  },
};

export function getQuizScore(labId) {
  const qs = STUDY_DATA[labId]?.quiz || [];
  const saved = loadStore(QUIZ_KEY)[labId] || {};
  let answered = 0, correct = 0;
  qs.forEach((item, idx) => {
    const pick = saved[String(idx)];
    if (pick != null) {
      answered++;
      if (pick === item.ans) correct++;
    }
  });
  return { correct, answered, total: qs.length };
}

export function renderQuiz({ container, lab, onNavigate }) {
  const data = STUDY_DATA[lab.id];
  if (!data) { container.innerHTML = '<p>Quiz unavailable.</p>'; return; }
  const all = loadStore(QUIZ_KEY);
  const picked = all[lab.id] ? { ...all[lab.id] } : {};

  const draw = () => {
    const score = data.quiz.reduce((acc, q, i) => (picked[String(i)] === q.ans ? acc + 1 : acc), 0);
    const done = Object.keys(picked).length;
    const isEff = typeof document !== 'undefined' && document.documentElement.hasAttribute('data-efficient');

    container.innerHTML = `
      <div class="qz-wrap">
        <div class="qz-head">
          <div>
            <span class="er-badge">Study Loop · Concept &amp; Viva Quiz</span>
            <h1>${esc(lab.title)}</h1>
            <p>${isEff
              ? 'Efficient mode active: all questions, formulas, and explanations are shown expanded.'
              : 'Test your grasp of the lab’s governing equations, traps, and mission data with instant explanations.'}</p>
          </div>
          <div class="qz-score-box">
            <span class="qz-score-pill" data-qz-score>${score} / ${data.quiz.length} correct</span>
            <button type="button" class="lb-btn" data-qz-retry>Retry Missed</button>
            <button type="button" class="lb-btn" data-qz-reset>Reset</button>
            <button type="button" class="lb-btn is-primary" data-go-lab>Back to Lab →</button>
          </div>
        </div>
        <div class="er-formula">${esc(lab.formula)}</div>
        <div class="qz-list">
          ${data.quiz.map((item, qi) => {
            const k = String(qi);
            const hasPick = picked[k] != null;
            const userIdx = picked[k];
            const isOk = hasPick && userIdx === item.ans;
            const showAns = hasPick || isEff;
            return `
              <article class="qz-card ${hasPick ? (isOk ? 'is-correct' : 'is-wrong') : ''}" data-qi="${qi}">
                <div class="qz-q-meta">
                  <span>Question ${qi + 1} of ${data.quiz.length} · ${esc(item.tag)}</span>
                  <span>${hasPick ? (isOk ? '✓ Correct' : '✕ Review explanation') : isEff ? 'Answer shown' : 'Select one'}</span>
                </div>
                <p class="qz-q-text">${esc(item.q)}</p>
                <div class="qz-opts" role="radiogroup" aria-label="Question ${qi + 1} choices">
                  ${item.opts.map((opt, oi) => {
                    const cls = hasPick
                      ? (oi === item.ans ? 'is-picked-ok' : oi === userIdx ? 'is-picked-bad' : '')
                      : (isEff && oi === item.ans ? 'is-picked-ok' : '');
                    return `<button type="button" class="qz-opt ${cls}" data-q="${qi}" data-o="${oi}">
                      <span class="qz-opt-key">${LETTERS[oi] || oi + 1}</span>
                      <span>${esc(opt)}</span>
                    </button>`;
                  }).join('')}
                </div>
                ${showAns ? `<div class="qz-feedback" aria-live="polite"><b>${hasPick ? (isOk ? 'Correct!' : `Answer: ${LETTERS[item.ans]}.`) : `Answer (${LETTERS[item.ans]}):`}</b> ${esc(item.explain)}</div>` : ''}
              </article>`;
          }).join('')}
        </div>
        ${done === data.quiz.length ? `
          <div class="er-card is-accent" style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
            <div>
              <b>Quiz complete: ${score} / ${data.quiz.length}</b>
              <p style="margin:4px 0 0;font-size:13.5px;color:var(--lb-ink-2)">Review flashcards next to lock in units, common errors, and mission takeaways.</p>
            </div>
            <button type="button" class="lb-btn is-primary" data-go-cards>Open Key Cards →</button>
          </div>` : ''}
      </div>`;

    container.querySelectorAll('.qz-opt').forEach((btn) => {
      btn.addEventListener('click', () => {
        const qi = btn.dataset.q;
        picked[qi] = Number(btn.dataset.o);
        all[lab.id] = picked;
        saveStore(QUIZ_KEY, all);
        draw();
      });
    });
    container.querySelector('[data-qz-retry]')?.addEventListener('click', () => {
      for (const [qi, q] of data.quiz.entries()) {
        if (picked[String(qi)] !== q.ans) delete picked[String(qi)];
      }
      all[lab.id] = picked;
      saveStore(QUIZ_KEY, all);
      draw();
    });
    container.querySelector('[data-qz-reset]')?.addEventListener('click', () => {
      Object.keys(picked).forEach((k) => delete picked[k]);
      all[lab.id] = {};
      saveStore(QUIZ_KEY, all);
      draw();
    });
    container.querySelector('[data-go-lab]')?.addEventListener('click', () => onNavigate('lab'));
    container.querySelector('[data-go-cards]')?.addEventListener('click', () => onNavigate('cards'));
  };

  draw();
}

export function renderKeyCards({ container, lab, onNavigate }) {
  const data = STUDY_DATA[lab.id];
  if (!data) { container.innerHTML = '<p>Key Cards unavailable.</p>'; return; }
  const all = loadStore(CARDS_KEY);
  const reviewed = all[lab.id] ? { ...all[lab.id] } : {};
  const flipped = new Set();

  const draw = () => {
    const revCount = data.cards.filter((_, i) => reviewed[String(i)]).length;
    const isEff = typeof document !== 'undefined' && document.documentElement.hasAttribute('data-efficient');

    container.innerHTML = `
      <div class="kc-wrap">
        <div class="kc-head">
          <div>
            <span class="er-badge">Study Loop · Active Recall Key Cards</span>
            <h1>${esc(lab.title)}</h1>
            <p>${isEff
              ? 'Efficient mode active: all cards are shown expanded side-by-side without flip animations.'
              : 'Click any card to flip between the concept prompt, equation details, and mission takeaway.'}</p>
          </div>
          <div class="kc-controls">
            <span class="qz-score-pill" data-kc-count>${revCount} / ${data.cards.length} reviewed</span>
            <button type="button" class="lb-btn" data-kc-flip-all ${isEff ? 'hidden' : ''}>${flipped.size === data.cards.length ? 'Show Fronts' : 'Flip All'}</button>
            <button type="button" class="lb-btn" data-kc-reset>Reset</button>
            <button type="button" class="lb-btn is-primary" data-go-quiz>Take Quiz →</button>
          </div>
        </div>
        <div class="kc-grid">
          ${data.cards.map((card, i) => {
            const isFlipped = flipped.has(i) || isEff;
            const isDone = !!reviewed[String(i)];
            return `
              <div class="kc-card ${isFlipped ? 'is-flipped' : ''}" data-kc-idx="${i}">
                <button type="button" class="kc-card-btn" aria-pressed="${isFlipped}" aria-label="Flip key card ${i + 1}: ${esc(card.front)}">
                  <div class="kc-inner">
                    <div class="kc-face kc-front">
                      <span class="kc-tag">${i + 1} / ${data.cards.length} · ${esc(card.tag)}</span>
                      <h3 class="kc-front-title">${esc(card.front)}</h3>
                      <span class="kc-hint-foot">Click to reveal answer ↻</span>
                    </div>
                    <div class="kc-face kc-back">
                      <span class="kc-tag">${esc(card.tag)} · Answer</span>
                      <p class="kc-back-body">${esc(card.back)}</p>
                      <div class="kc-foot-row">
                        <span class="kc-hint-foot">Click card to flip back</span>
                      </div>
                    </div>
                  </div>
                </button>
                <div style="margin-top:6px;display:flex;justify-content:flex-end">
                  <button type="button" class="kc-review-btn ${isDone ? 'is-done' : ''}" data-kc-done="${i}">${isDone ? '✓ Reviewed' : 'Mark Reviewed'}</button>
                </div>
              </div>`;
          }).join('')}
        </div>
      </div>`;

    container.querySelectorAll('.kc-card-btn').forEach((btn) => {
      if (isEff) return;
      btn.addEventListener('click', () => {
        const idx = Number(btn.closest('.kc-card')?.dataset.kcIdx);
        if (flipped.has(idx)) flipped.delete(idx);
        else flipped.add(idx);
        draw();
      });
    });
    container.querySelectorAll('[data-kc-done]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const k = btn.dataset.kcDone;
        if (reviewed[k]) delete reviewed[k];
        else reviewed[k] = true;
        all[lab.id] = reviewed;
        saveStore(CARDS_KEY, all);
        draw();
      });
    });
    container.querySelector('[data-kc-flip-all]')?.addEventListener('click', () => {
      if (flipped.size === data.cards.length) flipped.clear();
      else data.cards.forEach((_, i) => flipped.add(i));
      draw();
    });
    container.querySelector('[data-kc-reset]')?.addEventListener('click', () => {
      flipped.clear();
      Object.keys(reviewed).forEach((k) => delete reviewed[k]);
      all[lab.id] = {};
      saveStore(CARDS_KEY, all);
      draw();
    });
    container.querySelector('[data-go-quiz]')?.addEventListener('click', () => onNavigate('quiz'));
  };

  draw();
}
