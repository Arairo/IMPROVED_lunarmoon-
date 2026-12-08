// Academic metadata, concept checks, post-lab prompts, and scatter-plot regression for all 12 labs.

export const LAB_ACADEMIC = {
  solar: {
    question: 'How do latitude and solar-panel orientation affect power generation over a full lunar day?',
    variables: { ind: 'Latitude, panel mode, area, efficiency', dep: 'Array output (W), cos(θ)', ctrl: 'Solar constant I₀ = 1,361 W/m²' },
    conceptCheck: {
      q: 'Why does a flat horizontal solar panel fail at the Moon’s South Pole (−89° S)?',
      options: [
        'Sunlight hits the flat roof at a ~1.5° grazing angle (cos 88.5° ≈ 0.03)',
        'There is no sunlight at the South Pole at any time of year',
        'Solar cells stop working below 0 °C',
      ],
      answerIdx: 0,
      explain: 'At −89° S, the Sun stays near the horizon (~1.5° up), so a flat horizontal panel has an incidence angle near 88.5° and captures < 3% of direct sunlight.',
    },
    postLab: [
      'Compare your recorded power at −89° S for Horizontal vs. Vertical Tracking. Which mission architecture would you choose for Artemis III and why?',
      'Using P = I₀·cos(θ)·A·η, calculate the minimum panel area needed to produce 500 W at 30% efficiency when the Sun is 1.5° above the horizon on a Vertical Tracking panel.',
    ],
    collegePostLab: [
      'Integrate P(φ) = I₀·A·η·cos(θ(φ)) over a 360° polar Sun cycle for Vertical Tracking vs. Fixed Vertical, and explain why the cycle-averaged ratio is π/2 ≈ 1.57× (neglecting 1.5° dark dip).',
      'At latitude −89° S with 1.5° solar elevation, compute the exact ratio P_vert / P_horiz and propagate ±2% sensor noise into an uncertainty bound on your measured array efficiency η.',
    ],
    protocol: [
      { id: 's1', label: 'Log a Horizontal panel trial near the South Pole (≤ −85°)', check: (rows) => rows.some((r) => parseNum(r[0]) <= -85 && /horiz/i.test(String(r[1]))) },
      { id: 's2', label: 'Log a Vertical Tracking trial near the South Pole (≤ −85°)', check: (rows) => rows.some((r) => parseNum(r[0]) <= -85 && /vert/i.test(String(r[1]))) },
      { id: 's3', label: 'Log at least 3 distinct latitudes between 0° and −90°', check: (rows) => new Set(rows.map((r) => Math.round(parseNum(r[0]))).filter(Number.isFinite)).size >= 3 },
    ],
  },
  horizon: {
    question: 'How does mast height change the fraction of the 0.53° solar disk visible over real NASA LOLA terrain?',
    variables: { ind: 'Landing site, mast height (m), day', dep: 'Solar disk visible (%), 30-day sunlit (%)', ctrl: 'LOLA topography, 0.53° solar disk' },
    conceptCheck: {
      q: 'Why does solar power drop gradually over ~1 hour at a polar ridge instead of snapping from 100% to 0%?',
      options: [
        'The Sun is a 0.53° wide disk, so the ridge slices across it as a circular segment',
        'Lunar dust scatters sunlight for several hours after sunset',
        'LOLA elevation data averages out sharp mountain peaks',
      ],
      answerIdx: 0,
      explain: 'Because the Sun has an angular diameter of ~0.53° (radius 0.266°), terrain ridges partially eclipse the disk before full sunset.',
    },
    postLab: [
      'Record 30-day sunlit % at Connecting Ridge for mast heights of 2 m, 10 m, 25 m, and 50 m. Is the gain linear or does it show diminishing returns?',
      'Explain why Shackleton Crater’s floor remains at 0% sunlight all month and why that makes it a cryogenic cold trap for water ice.',
    ],
    collegePostLab: [
      'From your Connecting Ridge mast-height sweep (2 m to 50 m), compute the marginal sunlit-hour gain per metre of mast (Δh / ΔH) and identify the engineering knee of the curve.',
      'Estimate the angular radius of the solar disk (0.266°) and explain why a ridge with slope θ_skyline causes a gradual twilight ramp of Δt ≈ 0.53° / ω_lunar.',
    ],
    protocol: [
      { id: 'h1', label: 'Log Connecting Ridge at ≥ 3 different mast heights (e.g., 2 m, 15 m, 30 m)', check: (rows) => new Set(rows.filter((r) => /ridge/i.test(String(r[0]))).map((r) => parseNum(r[1])).filter(Number.isFinite)).size >= 3 },
      { id: 'h2', label: 'Log a permanently shadowed site showing 0% 30-day sunlight', check: (rows) => rows.some((r) => parseNum(r[4]) === 0) },
      { id: 'h3', label: 'Log at least 4 total trials across sites or days', check: (rows) => rows.length >= 4 },
    ],
  },
  comms: {
    question: 'How do lunar libration, terrain blocking, and antenna gain control the Earth–Moon RF link margin?',
    variables: { ind: 'Landing site, radio band/gain, data rate (kbps)', dep: 'Link margin (dB), line of sight', ctrl: 'DSN 34 m ground dish, Earth–Moon ephemeris' },
    conceptCheck: {
      q: 'If a lander’s link margin drops below 0 dB, what are two ways engineers can restore a clean connection?',
      options: [
        'Lower the data rate (kbps) or switch to a higher-gain antenna (X-band)',
        'Increase the distance to Earth or use a lower-frequency omnidirectional antenna',
        'Wait for a lunar eclipse so Earth’s shadow boosts the signal',
      ],
      answerIdx: 0,
      explain: 'Lowering data rate concentrates more energy per bit (E_b/N_0), and a higher-gain dish focuses the RF beam toward Earth.',
    },
    postLab: [
      'Using your Lab Notebook, explain how Earth’s ~1.28 s one-way light time affects real-time rover teleoperation from Houston.',
      'Why does Chang’e 4 on the lunar far side require a relay satellite (Queqiao) at Earth–Moon L2?',
    ],
    collegePostLab: [
      'Verify from two logged trials at different data rates (e.g., 256 kbps vs. 2,048 kbps) that doubling R_b reduces link margin by 10·log₁₀(2) ≈ 3.01 dB.',
      'Compute the free-space path loss difference ΔFSPL (in dB) between lunar perigee (356,400 km) and apogee (406,700 km) and compare with your notebook readings.',
    ],
    protocol: [
      { id: 'c1', label: 'Log at least 2 different data rates (kbps) with the same antenna', check: (rows) => new Set(rows.map((r) => parseNum(r[2])).filter(Number.isFinite)).size >= 2 },
      { id: 'c2', label: 'Log trials for both S-band and X-band presets', check: (rows) => rows.some((r) => /s-band/i.test(String(r[1]))) && rows.some((r) => /x-band/i.test(String(r[1]))) },
      { id: 'c3', label: 'Log a far-side or blocked-LOS trial', check: (rows) => rows.some((r) => /ce4|chang|no|block/i.test(String(r[0]) + ' ' + String(r[4]))) || rows.length >= 4 },
    ],
  },
  battery: {
    question: 'How much battery capacity (kWh) is required to survive lunar night given solar supply and round-trip losses?',
    variables: { ind: 'Site, continuous load (W), battery (kWh), efficiency (%)', dep: 'Min SOC (%), hours empty', ctrl: '30-day LOLA solar profile' },
    conceptCheck: {
      q: 'Why does lowering one-way battery efficiency from 95% to 75% cause the battery to deplete much faster?',
      options: [
        'Energy is lost as heat both when charging and when discharging (round-trip η²)',
        'Lower efficiency reduces the solar panel’s wattage during the day',
        'The Moon’s gravity drains inefficient batteries faster',
      ],
      answerIdx: 0,
      explain: 'Round-trip efficiency is η_chg × η_dis (~0.75² = 56%), so nearly half of stored solar energy is lost as heat.',
    },
    postLab: [
      'Compare the battery size needed for 100 W continuous load at Connecting Ridge vs. Apollo 11. Why is the equatorial battery so much larger?',
      'If a 20% minimum State of Charge (SOC) reserve is required, what happens to your mission if a dust storm—wait, does the Moon have dust storms? Explain.',
    ],
    collegePostLab: [
      'Derive the minimum battery capacity E_batt(kWh) = (P_load · t_dark) / (η_dis · (1 − SOC_min)) for Apollo 11 (t_dark ≈ 354 h) and compare with your simulated minimum.',
      'Using your logged trials at varying one-way efficiencies η, show why round-trip losses scale as η² and quantify the extra kWh penalty at η = 75% vs. 95%.',
    ],
    protocol: [
      { id: 'b1', label: 'Log a Connecting Ridge trial and an equatorial (Apollo 11) trial', check: (rows) => rows.some((r) => /ridge/i.test(String(r[0]))) && rows.some((r) => /apollo|a11/i.test(String(r[0]))) },
      { id: 'b2', label: 'Log at least 3 different battery capacities (kWh)', check: (rows) => new Set(rows.map((r) => parseNum(r[2])).filter(Number.isFinite)).size >= 3 },
      { id: 'b3', label: 'Log a trial with efficiency below 85% to observe η² loss', check: (rows) => rows.some((r) => parseNum(r[3]) < 85) },
    ],
  },
  rocket: {
    question: 'How do transfer route Δv, launch-pad latitude, and engine Isp govern propellant mass via the Rocket Equation?',
    variables: { ind: 'Route, launch pad, dry mass (kg), Isp (s)', dep: 'Propellant mass (kg), Δv (km/s), trip days', ctrl: 'g₀ = 9.80665 m/s², 5% reserve' },
    conceptCheck: {
      q: 'Why does doubling a lander’s required Δv more than double its required propellant mass?',
      options: [
        'The Tsiolkovsky Rocket Equation is exponential: exp(Δv / v_e) − 1',
        'Air drag in space increases with the square of Δv',
        'Engines lose Isp when carrying heavier tanks',
      ],
      answerIdx: 0,
      explain: 'Because propellant itself has mass that must be accelerated, m_prop grows exponentially with Δv / (g₀·Isp).',
    },
    postLab: [
      'Record propellant mass for Direct vs. Low-Energy routes at 320 s Isp. What trade-off is a mission designer making between fuel mass and trip duration?',
      'Why does launching eastward from Sriharikota (13.7° N) give a larger Earth-spin velocity boost than Kennedy Space Center (28.6° N)?',
    ],
    collegePostLab: [
      'Linearize your Isp sweep by plotting ln(1 + m_prop / (1.05·m_dry)) vs. 1/Isp and verify that the slope equals Δv / g₀.',
      'Compute the payload mass fraction λ = m_dry / m_wet for Direct vs. Low-Energy transfers and explain why small Δv savings compound exponentially.',
    ],
    protocol: [
      { id: 'rk1', label: 'Log all 3 transfer routes (Direct, Phasing, Low-Energy)', check: (rows) => new Set(rows.map((r) => String(r[0]).trim())).size >= 3 },
      { id: 'rk2', label: 'Log at least 3 distinct engine Isp values (s)', check: (rows) => new Set(rows.map((r) => parseNum(r[2])).filter(Number.isFinite)).size >= 3 },
      { id: 'rk3', label: 'Log at least 2 different launch pads', check: (rows) => new Set(rows.map((r) => String(r[1]).trim())).size >= 2 },
    ],
  },
  gravity: {
    question: 'How does 1/6th lunar gravity (1.622 m/s²) with zero air drag change projectile range, height, and flight time?',
    variables: { ind: 'World (g), launch speed v₀, launch angle θ', dep: 'Max range (m), peak height (m), flight time (s)', ctrl: 'Vacuum (zero atmospheric drag)' },
    conceptCheck: {
      q: 'In a vacuum, which launch angle θ maximizes horizontal range R = v₀² sin(2θ) / g?',
      options: ['45° (because sin(90°) = 1)', '30° (to stay closer to the ground)', '60° (to maximize hang time)'],
      answerIdx: 0,
      explain: 'With no air resistance, sin(2θ) peaks at 2θ = 90°, so θ = 45° always gives the maximum horizontal range.',
    },
    postLab: [
      'Test complementary angles (e.g., 30° and 60°) at the same v₀ on the Moon. Do they land at the same range? Why?',
      'If Alan Shepard hit a golf ball at 25 m/s at 45° on the Moon, how many times farther does it travel than on Earth?',
    ],
    collegePostLab: [
      'Plot Range R vs. v₀² (or fit a quadratic R = a·v₀²) on the Moon, extract g_eff = sin(2θ)/a from your regression slope, and compare with 1.622 m/s² (% error).',
      'Using Mystery World measurements at multiple v₀ and θ, calculate g_mystery with uncertainty (± SD) from your replicate trials.',
    ],
    protocol: [
      { id: 'g1', label: 'Log at least 4 different launch speeds v₀ on the Moon to fit R ∝ v₀²', check: (rows) => new Set(rows.filter((r) => /moon/i.test(String(r[0]))).map((r) => parseNum(r[1])).filter(Number.isFinite)).size >= 4 },
      { id: 'g2', label: 'Log the same launch on both Moon and Earth to verify the 6× ratio', check: (rows) => rows.some((r) => /moon/i.test(String(r[0]))) && rows.some((r) => /earth/i.test(String(r[0]))) },
      { id: 'g3', label: 'Log a complementary angle pair (e.g., 30° and 60°)', check: (rows) => { const angs = rows.map((r) => Math.round(parseNum(r[2]))).filter(Number.isFinite); return angs.some((a) => a !== 45 && angs.includes(90 - a)); } },
    ],
  },
  thermal: {
    question: 'How does radiative equilibrium (Stefan-Boltzmann Law) produce extreme lunar day/night temperature swings?',
    variables: { ind: 'Latitude, Bond albedo A, IR emissivity ε, day', dep: 'Surface temperature (°C, K), absorbed flux', ctrl: 'I₀ = 1,361 W/m², σ = 5.67×10⁻⁸ W/m²K⁴' },
    conceptCheck: {
      q: 'Why does the Moon’s equator swing from +120 °C to −170 °C while Earth’s equator stays much milder?',
      options: [
        'The Moon has no atmosphere or oceans to store and circulate heat',
        'The Moon is much closer to the Sun than Earth at noon',
        'Lunar rocks have zero thermal emissivity',
      ],
      answerIdx: 0,
      explain: 'Without an atmosphere, regolith radiates heat directly to 3 K deep space at night and absorbs unattenuated sunlight at noon.',
    },
    postLab: [
      'Use T = [((1−A)·I₀·cos Z + q₀)/(ε·σ)]^(1/4) to explain why raising albedo from 0.12 to 0.70 dramatically cools a lunar habitat.',
      'Why do polar craters stay near 40 K (−233 °C) even though the Sun skims right overhead at −89° S?',
    ],
    collegePostLab: [
      'Linearize Stefan–Boltzmann by plotting T⁴ (or Power-Law T vs. q_abs) in 3. Analyze; verify the exponent k ≈ 0.250 and compute % deviation from theory.',
      'Derive the fractional temperature change ΔT/T for a small albedo shift ΔA using dT/T = −dA / [4(1 − A)].',
    ],
    protocol: [
      { id: 'th1', label: 'Log at least 4 trials across different absorbed fluxes q_abs (via day or albedo)', check: (rows) => new Set(rows.map((r) => { const q = parseNum(r[1]); return Number.isFinite(q) ? Math.round(q) : Math.round(parseNum(r[4])); }).filter(Number.isFinite)).size >= 4 },
      { id: 'th2', label: 'Log both an equatorial noon trial and a polar trial', check: (rows) => rows.some((r) => Math.abs(parseNum(r[0])) <= 15) && rows.some((r) => Math.abs(parseNum(r[0])) >= 75) },
    ],
  },
  eclipse: {
    question: 'How do Earth’s umbra/penumbra shadow cones and orbital inclination govern lunar eclipse totality and solar power?',
    variables: { ind: 'Ecliptic tilt offset (°), Earth–Moon distance (km)', dep: 'Eclipse phase, solar irradiance (W/m²)', ctrl: 'Earth, Moon, and Sun radii' },
    conceptCheck: {
      q: 'Why doesn’t a total lunar eclipse happen every single Full Moon?',
      options: [
        'The Moon’s orbit is tilted 5.145° to the ecliptic, so it usually passes above or below Earth’s shadow',
        'Earth’s shadow is narrower than the Moon at 384,400 km',
        'The Sun’s light bends completely around Earth',
      ],
      answerIdx: 0,
      explain: 'Because of the 5.145° orbital tilt, the Moon only crosses Earth’s shadow cone when Full Moon occurs near a lunar node.',
    },
    postLab: [
      'Compare umbra angular radius at Perigee (356,400 km) vs. Apogee (406,700 km). Which produces longer totality?',
      'What happens to a solar-powered lunar rover’s battery if a 90-minute total lunar eclipse hits during lunar noon?',
    ],
    collegePostLab: [
      'Derive θ_umbra = R_⊕/d − (R_⊙ − R_⊕)/AU geometrically and check your analytical result at 384,400 km against the simulator readout.',
      'Calculate the thermal & battery energy deficit (Wh) for a 150 W lunar lander during a 1.6-hour umbral totality at perigee.',
    ],
    protocol: [
      { id: 'e1', label: 'Log trials at both Perigee (≤ 365,000 km) and Apogee (≥ 400,000 km)', check: (rows) => rows.some((r) => parseNum(r[0]) <= 365000) && rows.some((r) => parseNum(r[0]) >= 400000) },
      { id: 'e2', label: 'Log at least 3 different eclipse phases (Full Sun, Partial/Penumbral, Total)', check: (rows) => new Set(rows.map((r) => String(r[2]).trim())).size >= 3 },
    ],
  },
  rover: {
    question: 'How do soil friction (μ), rolling resistance (C_rr), slope angle (α), and motor power limit (P = F·v) constrain lunar driving?',
    variables: { ind: 'Soil type (μ, C_rr), slope α, speed v, mass m, motor cap', dep: 'F_req / F_max, P_req (W), climb status', ctrl: 'g_moon = 1.622 m/s², η = 78%' },
    conceptCheck: {
      q: 'If your rover’s motor stalls on a steep 16° slope (P_req > P_motor) without slipping, what is the quickest fix?',
      options: [
        'Reduce drive speed v, because P = F · v',
        'Increase rover mass m to press the wheels harder',
        'Increase drive speed v to get up the hill faster',
      ],
      answerIdx: 0,
      explain: 'Required force F_req depends on mass and slope, not speed. Lowering v directly lowers required power P = F·v below the motor limit.',
    },
    postLab: [
      'Derive the maximum climbable slope angle α_max where F_req = μ·F_N (tan α_max = μ − C_rr) for Fluffy Crater Rim (μ = 0.22, C_rr = 0.12).',
      'Compare your calculated α_max against the slope where Wheel Slip triggered in the simulation.',
    ],
    collegePostLab: [
      'Verify tan(α_max) = μ − C_rr by bracketing the slip threshold to ±1° on at least two regolith types and computing the experimental μ − C_rr.',
      'Plot Power Required vs. Drive Speed at fixed slope and mass; show that the slope dP/dv equals F_req / η and extract drivetrain efficiency η.',
    ],
    protocol: [
      { id: 'rv1', label: 'Log at least 4 slope angles or speeds to plot Power vs. Slope/Speed', check: (rows) => rows.length >= 4 },
      { id: 'rv2', label: 'Log trials on at least 2 different regolith soil types', check: (rows) => new Set(rows.map((r) => String(r[0]).trim())).size >= 2 },
    ],
  },
  crater: {
    question: 'How do impactor size, velocity (½mv²), and density control kinetic energy and simple-to-complex crater morphology?',
    variables: { ind: 'Impactor diameter (m), speed (km/s), density (kg/m³)', dep: 'Energy (Mt TNT), crater diameter & depth, morphology', ctrl: 'Lunar crust ρ_t = 2,700 kg/m³, g = 1.622 m/s²' },
    conceptCheck: {
      q: 'If you double an asteroid’s impact velocity v while keeping its mass constant, how does its kinetic energy change?',
      options: ['It quadruples (4×), because E_k = ½mv²', 'It doubles (2×)', 'It increases by 8×'],
      answerIdx: 0,
      explain: 'Kinetic energy scales with v², so doubling speed multiplies impact energy by 2² = 4.',
    },
    postLab: [
      'Plot Crater Diameter vs. Impact Speed in your Lab Notebook. Why does crater diameter grow slower (~v^0.44) than kinetic energy (v²)?',
      'Explain why lunar craters above ~15 km diameter slump into terraced walls and form central peaks.',
    ],
    collegePostLab: [
      'Use Power-Law (or ln D_crater vs. ln v) regression on at least 4 speeds at constant diameter to measure the velocity scaling exponent β and compare with π-group scaling (~0.44).',
      'Estimate the kinetic energy (in Joules and Mt TNT) of the Tycho impactor (~85 km crater) and explain how target gravity g shifts the simple-to-complex transition diameter.',
    ],
    protocol: [
      { id: 'cr1', label: 'Log at least 4 impact speeds (km/s) at fixed diameter to fit the power law', check: (rows) => new Set(rows.map((r) => parseNum(r[1])).filter(Number.isFinite)).size >= 4 },
      { id: 'cr2', label: 'Log both a simple crater (< 15 km) and a complex crater (≥ 15 km)', check: (rows) => rows.some((r) => parseNum(r[3]) < 15) && rows.some((r) => parseNum(r[3]) >= 15) },
    ],
  },
  tides: {
    question: 'How do Earth–Moon–Sun alignment and the 1/d³ tidal law produce Spring/Neap tides and synchronous locking?',
    variables: { ind: 'Orbital day, Earth–Moon distance (km), 1:1 lock', dep: 'Tide phase, 1/d³ force factor, ocean bulge', ctrl: 'Solar tidal ratio = 0.46× lunar' },
    conceptCheck: {
      q: 'Why does tidal force scale as 1/d³ instead of 1/d² like gravitational attraction?',
      options: [
        'Tides depend on the difference (gradient) in gravity across Earth’s diameter, which adds an extra 1/d factor',
        'Ocean water dampens gravity by an extra factor of d',
        'The Moon’s magnetic field weakens as 1/d³',
      ],
      answerIdx: 0,
      explain: 'The derivative of 1/d² with respect to distance d is proportional to 1/d³, making tides extremely sensitive to orbital distance.',
    },
    postLab: [
      'Compare the Moon’s 1/d³ tidal factor at Modern Perigee (356,400 km) vs. Modern Apogee (406,700 km).',
      'Uncheck 1:1 Tidal Locking and play the orbit. Why would Earthlings see all sides of the Moon if it were not tidally locked?',
    ],
    collegePostLab: [
      'Use Power-Law fit (or 1/d³ linearization) on 4+ Earth–Moon distances to verify the inverse-cube tidal gradient law F_tidal ∝ d^(−3.0).',
      'Compute the Spring-to-Neap tidal amplitude ratio from (1 + 0.46) / (1 − 0.46) and compare with your logged bulge measurements.',
    ],
    protocol: [
      { id: 'td1', label: 'Log at least 4 different Earth–Moon distances (km) to verify 1/d³ scaling', check: (rows) => new Set(rows.map((r) => Math.round(parseNum(r[1]))).filter(Number.isFinite)).size >= 4 },
      { id: 'td2', label: 'Log both a Spring Tide and a Neap Tide', check: (rows) => rows.some((r) => /spring/i.test(String(r[2]))) && rows.some((r) => /neap/i.test(String(r[2]))) },
    ],
  },
  isru: {
    question: 'How much solar power, polar regolith, and water-ice grade (wt%) are needed to produce LOX/LH₂ rocket fuel?',
    variables: { ind: 'Solar plant power (kW), ice grade (wt%), days', dep: 'LOX (kg), LH₂ (kg), regolith mined (t)', ctrl: 'Stoichiometry: 88.8% O₂, 11.2% H₂' },
    conceptCheck: {
      q: 'If you electrolyze 1,000 kg of lunar water (H₂O), approximately how much liquid oxygen (LOX) do you get?',
      options: ['~888 kg (because oxygen is 16/18 of H₂O’s molar mass)', '~500 kg (half O₂ and half H₂)', '~112 kg'],
      answerIdx: 0,
      explain: 'H₂O has molar mass 18.015 g/mol, of which oxygen is 15.999 g/mol (88.8% by mass) and hydrogen is 2.016 g/mol (11.2%).',
    },
    postLab: [
      'Record Regolith Mined (tonnes) for 1%, 3%, and 5.6% water ice at fixed power/days. Why does lean 1% ore require vastly more excavation?',
      'If launching 1 kg from Earth to the Moon costs ~10 kg of Earth-launch rocket mass, how much Earth launch mass does 2,000 kg of lunar ISRU fuel save?',
    ],
    collegePostLab: [
      'Perform a stoichiometric limiting-reagent analysis comparing 8:1 (stoichiometric) vs. 6:1 (fuel-rich engine) O:F ratios: which reactant is left over and how does boil-off shift net usable propellant?',
      'Using your regolith-mined vs. ice-grade sweep, verify the inverse relationship M_regolith ∝ 1 / wt% and calculate excavation energy per kg of usable LH₂/LOX.',
    ],
    protocol: [
      { id: 'is1', label: 'Log at least 3 different ice grades (wt%) at fixed power and days', check: (rows) => new Set(rows.map((r) => parseNum(r[1])).filter(Number.isFinite)).size >= 3 },
      { id: 'is2', label: 'Log at least 4 total plant runs to fit Fuel vs. Power or Days', check: (rows) => rows.length >= 4 },
    ],
  },
};

export function parseNum(cell) {
  const m = String(cell ?? '').replace(/,/g, '').match(/-?\d+(\.\d+)?/);
  return m ? Number(m[0]) : NaN;
}

function solve3x3(A, b) {
  const M = A.map((r, i) => [...r, b[i]]);
  for (let i = 0; i < 3; i++) {
    let piv = i;
    for (let r = i + 1; r < 3; r++) if (Math.abs(M[r][i]) > Math.abs(M[piv][i])) piv = r;
    [M[i], M[piv]] = [M[piv], M[i]];
    if (Math.abs(M[i][i]) < 1e-12) return null;
    for (let r = i + 1; r < 3; r++) {
      const f = M[r][i] / M[i][i];
      for (let c = i; c < 4; c++) M[r][c] -= f * M[i][c];
    }
  }
  const x = [0, 0, 0];
  for (let i = 2; i >= 0; i--) {
    let s = M[i][3];
    for (let c = i + 1; c < 3; c++) s -= M[i][c] * x[c];
    x[i] = s / M[i][i];
  }
  return x;
}

export function getAcademicForTrack(id, track = 'hs') {
  const entry = LAB_ACADEMIC[id];
  if (!entry) return null;
  const isCollege = track === 'college';
  return {
    ...entry,
    postLab: isCollege && entry.collegePostLab?.length ? entry.collegePostLab : entry.postLab,
    cerTip: isCollege
      ? 'Quantitative analysis: cite fitted equation, R², % error, and uncertainty (± SD).'
      : 'Claim–Evidence–Reasoning: state your claim, cite 2+ logged trials as evidence, and explain the physics.',
  };
}

export function applyAxisTransform(val, mode = 'raw') {
  if (!Number.isFinite(val)) return NaN;
  if (mode === 'sq') return val * val;
  if (mode === 'ln') return val > 0 ? Math.log(val) : NaN;
  if (mode === 'inv3') return val !== 0 ? 1 / (val * val * val) : NaN;
  if (mode === 'pow4') return Math.pow(val, 4);
  return val;
}

export function formatAxisLabel(col, mode = 'raw') {
  if (mode === 'sq') return `(${col})²`;
  if (mode === 'ln') return `ln(${col})`;
  if (mode === 'inv3') return `1/(${col})³`;
  if (mode === 'pow4') return `(${col})⁴`;
  return col;
}

export function computeReplicateStats(cols, rows, xIdx, yIdx) {
  const groups = new Map();
  for (const r of rows) {
    const xRaw = String(r[xIdx] ?? '').trim();
    const y = parseNum(r[yIdx]);
    if (!xRaw || !Number.isFinite(y)) continue;
    if (!groups.has(xRaw)) groups.set(xRaw, []);
    groups.get(xRaw).push(y);
  }
  const out = [];
  for (const [xLabel, ys] of groups.entries()) {
    if (ys.length < 2) continue;
    const n = ys.length;
    const mean = ys.reduce((a, b) => a + b, 0) / n;
    const variance = ys.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1);
    out.push({ xLabel, n, mean, sd: Math.sqrt(variance) });
  }
  return out;
}

export function rowsToTsv(cols, rows) {
  return [cols, ...rows]
    .map((r) => r.map((v) => String(v ?? '').replace(/[\t\r\n]+/g, ' ')).join('\t'))
    .join('\n');
}

export function renderScatterPlot(cols, rows, xIdx, yIdx, fitType = 'linear', opts = {}) {
  const xTx = opts.xTransform || 'raw';
  const yTx = opts.yTransform || 'raw';
  const pts = rows
    .map((r) => ({ x: applyAxisTransform(parseNum(r[xIdx]), xTx), y: applyAxisTransform(parseNum(r[yIdx]), yTx) }))
    .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));

  if (pts.length < 2) {
    return '<p class="lb-nb-empty">Record at least 2 valid numeric runs for the selected axes/transforms to plot X vs. Y with a curve fit and R².</p>';
  }

  const W = 640, H = 200, pL = 52, pR = 616, pT = 18, pB = 166;
  let minX = Math.min(...pts.map((p) => p.x)), maxX = Math.max(...pts.map((p) => p.x));
  let minY = Math.min(...pts.map((p) => p.y)), maxY = Math.max(...pts.map((p) => p.y));
  if (minX === maxX) { minX -= 1; maxX += 1; }
  if (minY === maxY) { minY -= 1; maxY += 1; }
  const padX = (maxX - minX) * 0.08, padY = (maxY - minY) * 0.12;
  minX -= padX; maxX += padX; minY -= padY; maxY += padY;

  const xOf = (x) => pL + ((x - minX) / (maxX - minX)) * (pR - pL);
  const yOf = (y) => pB - ((y - minY) / (maxY - minY)) * (pB - pT);

  const n = pts.length;
  const mx = pts.reduce((a, p) => a + p.x, 0) / n;
  const my = pts.reduce((a, p) => a + p.y, 0) / n;
  const ssTot = pts.reduce((a, p) => a + (p.y - my) ** 2, 0);

  let fitLabel = '', predictFn = null, ssRes = 0;

  if (fitType === 'exponential') {
    const pos = pts.filter((p) => p.y > 0);
    if (pos.length >= 2) {
      const lx = pos.map((p) => p.x);
      const ly = pos.map((p) => Math.log(p.y));
      const mlx = lx.reduce((a, v) => a + v, 0) / pos.length;
      const mly = ly.reduce((a, v) => a + v, 0) / pos.length;
      let num = 0, den = 0;
      for (let i = 0; i < pos.length; i++) { num += (lx[i] - mlx) * (ly[i] - mly); den += (lx[i] - mlx) ** 2; }
      const b = den > 0 ? num / den : 0;
      const a = Math.exp(mly - b * mlx);
      predictFn = (x) => a * Math.exp(b * x);
      fitLabel = `y = ${a.toPrecision(3)} · e^(${b.toFixed(4)}x)`;
    } else {
      fitLabel = 'Exponential fit requires y > 0';
    }
  } else if (fitType === 'power') {
    const pos = pts.filter((p) => p.x > 0 && p.y > 0);
    if (pos.length >= 2) {
      const lx = pos.map((p) => Math.log(p.x)), ly = pos.map((p) => Math.log(p.y));
      const mlx = lx.reduce((a, v) => a + v, 0) / pos.length;
      const mly = ly.reduce((a, v) => a + v, 0) / pos.length;
      let num = 0, den = 0;
      for (let i = 0; i < pos.length; i++) { num += (lx[i] - mlx) * (ly[i] - mly); den += (lx[i] - mlx) ** 2; }
      const k = den > 0 ? num / den : 0;
      const a = Math.exp(mly - k * mlx);
      predictFn = (x) => (x > 0 ? a * Math.pow(x, k) : NaN);
      fitLabel = `y = ${a.toExponential(2)} · x^(${k.toFixed(3)})`;
    } else {
      fitLabel = 'Power fit requires x > 0 & y > 0';
    }
  } else if (fitType === 'quadratic' && n >= 3) {
    let s1 = 0, s2 = 0, s3 = 0, s4 = 0, sy = 0, sxy = 0, sx2y = 0;
    for (const p of pts) {
      const x2 = p.x * p.x;
      s1 += p.x; s2 += x2; s3 += x2 * p.x; s4 += x2 * x2;
      sy += p.y; sxy += p.x * p.y; sx2y += x2 * p.y;
    }
    const coef = solve3x3([[n, s1, s2], [s1, s2, s3], [s2, s3, s4]], [sy, sxy, sx2y]);
    if (coef) {
      const [c, b, a] = coef;
      predictFn = (x) => a * x * x + b * x + c;
      fitLabel = `y = ${a.toFixed(3)}x² ${b >= 0 ? '+' : '−'} ${Math.abs(b).toFixed(2)}x ${c >= 0 ? '+' : '−'} ${Math.abs(c).toFixed(2)}`;
    }
  }

  if (!predictFn) {
    let num = 0, den = 0;
    for (const p of pts) { num += (p.x - mx) * (p.y - my); den += (p.x - mx) ** 2; }
    const slope = den > 0 ? num / den : 0;
    const intercept = my - slope * mx;
    predictFn = (x) => slope * x + intercept;
    if (!fitLabel) fitLabel = `y = ${slope.toFixed(3)}x ${intercept >= 0 ? '+' : '−'} ${Math.abs(intercept).toFixed(2)}`;
  }

  for (const p of pts) {
    const yp = predictFn(p.x);
    if (Number.isFinite(yp)) ssRes += (p.y - yp) ** 2;
  }
  const r2 = ssTot > 0 ? Math.max(0, 1 - ssRes / ssTot) : 1;

  let curvePath = '';
  for (let i = 0; i <= 40; i++) {
    const x = minX + (i / 40) * (maxX - minX);
    const y = predictFn(x);
    if (Number.isFinite(y)) {
      const py = Math.max(pT, Math.min(pB, yOf(y)));
      curvePath += `${curvePath ? 'L' : 'M'}${xOf(x).toFixed(1)} ${py.toFixed(1)} `;
    }
  }
  const dots = pts.map((p) => `<circle cx="${xOf(p.x).toFixed(1)}" cy="${yOf(p.y).toFixed(1)}" r="4.5" fill="#38bdf8" stroke="#070a12" stroke-width="1.5"/>`).join('');

  return `
    <div class="lb-plot-meta">
      <span>Fit: <b>${fitLabel}</b></span>
      <span>R² = <b>${r2.toFixed(3)}</b></span>
    </div>
    <svg viewBox="0 0 ${W} ${H}" class="lb-plot-svg" role="img" aria-label="Lab Notebook scatter plot">
      <rect x="${pL}" y="${pT}" width="${pR - pL}" height="${pB - pT}" rx="6" fill="#0c1220" stroke="rgba(255,255,255,0.1)"/>
      ${curvePath ? `<path d="${curvePath}" fill="none" stroke="#fbbf24" stroke-width="1.8" stroke-dasharray="5 4" opacity="0.9"/>` : ''}
      ${dots}
      <text x="${pL - 6}" y="${pT + 8}" text-anchor="end" fill="#64748b" font-size="9.5">${maxY.toFixed(1)}</text>
      <text x="${pL - 6}" y="${pB}" text-anchor="end" fill="#64748b" font-size="9.5">${minY.toFixed(1)}</text>
      <text x="${pL}" y="${pB + 15}" fill="#94a3b8" font-size="10">${minX.toFixed(1)}</text>
      <text x="${(pL + pR) / 2}" y="${pB + 15}" text-anchor="middle" fill="#cbd5e1" font-size="10">${formatAxisLabel(cols[xIdx], xTx)} → ${formatAxisLabel(cols[yIdx], yTx)}</text>
      <text x="${pR}" y="${pB + 15}" text-anchor="end" fill="#94a3b8" font-size="10">${maxX.toFixed(1)}</text>
    </svg>`;
}

export const LAB_TEACHER_META = {
  solar: { standards: 'NGSS HS-PS3-3 · AP Physics 1/2 Optics & Energy', pacing: '15 min mini-lab (HS) · 35 min with cosine derivation & power curve (College)' },
  horizon: { standards: 'NGSS HS-ESS1-4 · Intro Astronomy Coordinate Systems', pacing: '20 min (HS) · 40 min with mast-height sensitivity table (College)' },
  comms: { standards: 'NGSS HS-PS4-5 · AP Physics / RF Systems Engineering', pacing: '20 min (HS) · 45 min link-budget dB accounting (College)' },
  battery: { standards: 'NGSS HS-PS3-1 · Conservation of Energy', pacing: '20 min (HS) · 40 min round-trip efficiency & sizing (College)' },
  rocket: { standards: 'NGSS HS-PS2-1 · AP Physics C Mechanics / Astrodynamics', pacing: '25 min (HS) · 45 min exponential Δv & payload fraction λ (College)' },
  gravity: { standards: 'NGSS HS-PS2-1 · AP Physics 1 Kinematics', pacing: '15–20 min (HS) · 35 min mystery-world g deduction (College)' },
  thermal: { standards: 'NGSS HS-PS3-4 · AP Physics 2 Thermodynamics', pacing: '20 min (HS) · 45 min Stefan-Boltzmann T ∝ q^0.25 log-log fit (College)' },
  eclipse: { standards: 'NGSS MS/HS-ESS1-1 · Intro Astronomy Geometry', pacing: '15–20 min (HS) · 35 min umbra angular radius analysis (College)' },
  rover: { standards: 'NGSS HS-PS2-1 · AP Physics 1 Forces & Inclines', pacing: '20 min (HS) · 45 min traction vs. motor-power stall & unknown μ (College)' },
  crater: { standards: 'NGSS HS-ESS1-6 · Planetary Geology & Scaling Laws', pacing: '20 min (HS) · 45 min log-log α/β power-law regression (College)' },
  tides: { standards: 'NGSS HS-ESS1-4 · AP Physics 1 Gravitation', pacing: '15–20 min (HS) · 40 min 1/d³ tidal gradient verification (College)' },
  isru: { standards: 'NGSS HS-PS1-7 · Stoichiometry & Space Systems', pacing: '20 min (HS) · 40 min O:F mixture boil-off & unknown ore grade (College)' },
};

