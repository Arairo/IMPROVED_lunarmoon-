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

export function renderScatterPlot(cols, rows, xIdx, yIdx, fitType = 'linear') {
  const pts = rows
    .map((r) => ({ x: parseNum(r[xIdx]), y: parseNum(r[yIdx]) }))
    .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));

  if (pts.length < 2) {
    return '<p class="lb-nb-empty">Record at least 2 numeric runs to plot X vs. Y with a curve fit and R².</p>';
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

  if (fitType === 'power') {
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
      <text x="${(pL + pR) / 2}" y="${pB + 15}" text-anchor="middle" fill="#cbd5e1" font-size="10">${cols[xIdx]} → ${cols[yIdx]}</text>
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

