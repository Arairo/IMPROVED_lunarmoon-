# Classroom Labs rework: a question, a challenge and an answer in every lab

Status: **plan, waiting for a go.** The Labs are Pratyush's work (`labs.html`, `src/labs/`),
so check this with him before building.

## What is wrong now

The 12 labs are good simulations, but they lack a reason to play and a destination.

- **Many "challenges" give the answer away.** For example "Set launch angle to 45°", or
  "Switch to Chang'e 4 to verify…". The student follows an instruction instead of finding
  anything out.
- **Nothing asks for a prediction first,** so nobody notices that they were surprised.
- **There is no ending.** Nothing says "so the answer to the question is…".
- **The labs don't connect to each other** or to the planner.

## What the research says works

1. **Predict, observe, explain.** Commit to a guess, watch what happens, explain the gap.
   Studies with physics simulations show gains in achievement and in the quality of
   explanations. Short prompts that ask for a prediction and an explanation helped students
   correct misconceptions ([TU Delft summary](https://interactivetextbooks.tudelft.nl/showthephysics/Pedagogy/PoE.html);
   [just-in-time prompts study](https://www.doi.org/10.12973/EU-JER.10.2.989)).
2. **Guide through the design, not the instructions.** The PhET group calls this "implicit
   scaffolding": the controls that are on show, and the limits on them, steer students so
   they don't feel led ([Podolefsky, Moore & Perkins](https://arxiv.org/pdf/1306.6544)).
   Their research also says a simulation works best when the student's own question drives
   it (National Academies, *Learning Science Through Computer Games and Simulations*). So
   each lab starts from a question, and controls are revealed in stages.
3. **Challenge first, explanation after.** Trying a problem before being taught, even
   unsuccessfully, helps students learn the idea afterwards ("productive failure",
   [Kapur et al. 2023](https://www.nature.com/articles/s41539-023-00165-y.pdf)). So the
   explanation comes after the challenge, never before.
4. **Levels that build up.** PhET's game modes use short levels of increasing difficulty
   that work towards the learning goals ([Build an Atom teacher guide](https://phet.colorado.edu/files/teachers-guide/build-an-atom-html-guide_en.pdf)).

## The shape every lab will have (about 15 minutes)

| Stage | What the student sees | Why |
|---|---|---|
| **1. Mission brief** | One driving question, tied to a real mission or problem, in one or two sentences | A reason to care; a question to answer |
| **2. Predict** | A quick guess (multiple choice or a slider) before the controls unlock. It is saved | Puts their idea on record so the surprise lands |
| **3. Challenge ladder** | Three levels, each a design problem with a target and a limit: "make X with the least Y". Controls appear level by level. Checked live, with a score where it makes sense (mass, energy, time) | Discovering instead of following; budgets force a trade-off |
| **4. Explain** | After each level: "Why did that work?", with 3–4 explanations to choose from and feedback on each | Turns "I got it" into "I understand it" |
| **5. Debrief** | The driving question answered in one sentence, their prediction beside the result, the real mission link, and "try it in the planner" | Closes the loop; connects to the real tool |

**No challenge will say what to set.** It states a goal ("reach 120 m with a 20 m/s throw"),
and the student finds the setting (45°).

**Teacher view:** a collapsed "For teachers" panel in each lab with the learning goal, the
misconceptions it targets, the answers, and discussion questions.

**Flow across labs:** the 12 labs are grouped as one mission story, in a suggested order.
Each finished lab gets a badge on the catalogue, and nothing is locked.

1. **Get there:** Rocket equation.
2. **Land:** Gravity (landing dust), Impact craters.
3. **Power:** Solar panels, Horizons and masts, Battery, Eclipse.
4. **Operate:** Radio link, Temperature, Rover mobility, Ice mining.
5. **The big picture:** Tides.

## The 12 labs

### 1. Solar Power & Panel Geometry
**Question:** *At the south pole the Sun never climbs more than a few degrees. How do you get
the most energy from a fixed area of solar panels?*

**Predict:** which makes the most power at 89.5° S: flat, tilted 45°, or vertical?

**Levels:**
1. **Make 400 W from 4 m² at 89.5° S** (only the panel tilt can change). The student finds
   that power follows the cosine of the angle between the panel and the Sun: a flat panel
   catches almost nothing.
2. **Most energy over a whole lunar day.** Choose fixed vertical, one-axis tracking or
   two-axis tracking. Tracking adds mass and motor power, so the score is energy per kg,
   not peak watts.
3. **Same goal, but landing at the equator.** The best design flips to flat panels. Why did
   Apollo use flat panels and polar landers use vertical ones?

**Explain:** sunlight striking at a grazing angle spreads over a large area (the cosine law),
and at the pole the Sun circles the horizon all day.

**Mission link:** Lockheed Martin's vertical solar arrays for the pole, up to about 20 m tall
([Lockheed Martin](https://www.lockheedmartin.com/en-us/news/features/2025/powering-the-moon--vertical-solar-arrays-charge-the-way-.html)).
The NASA VIPER page doesn't say whether VIPER's own panels are vertical, so the lab won't claim it.

### 2. Horizons, Shadows & Mast Height
**Question:** *Why is one ridge lit 80% of the time while a crater floor 10 km away never sees
the Sun? And how much light does a taller mast buy?*

**Predict:** the yearly sunlight at the Connecting Ridge (slider, 0–100%).

**Levels:**
1. **Find a site lit more than 60% of the month** (site picker only). The student finds that
   height and openness to the horizon matter more than latitude.
2. **Get the most sunlight from the shortest mast.** The curve shows diminishing returns:
   the first metres help most.
3. **VIPER's rule.** Find the longest dark spell at a site and bring it under 50 hours, the
   most darkness VIPER can survive, with a mast of 10 m or less.

**Explain:** the Sun is 0.53° wide and skims the horizon, so a ridge a few hundred metres
high can hide it for days.

**Real data:** the app's own NASA LOLA skylines. Peaks lit over 80% of the time
([Bussey et al. 2010, via arXiv](https://arxiv.org/pdf/1608.01989)). VIPER's 50-hour
darkness limit ([NASA VIPER](https://science.nasa.gov/mission/viper/in-depth)).

### 3. Earth Libration & RF Link Budget
**Question:** *Can a lander at the south pole call home whenever it needs to?*

**Predict:** is Earth always in view from the pole? (Yes, no, or half the time.)

**Levels:**
1. **Find a 7-day window with Earth in view** by scrubbing the month. The student finds that
   Earth bobs up and down about every two weeks (libration).
2. **Send 1 Mbps with at least 3 dB margin using the smallest dish.** Trade dish size
   against transmitter power and band (S or X).
3. **Plan a 28-day comms schedule:** what share of the month can data get home? Then add a
   relay (Gateway in its NRHO orbit) to fill the gaps, and compare the two.

**Explain:** the Moon keeps one face to Earth, but its tilt and slightly oval orbit make
Earth wobble about ±7° in its sky. That is enough to dip below the polar hills.

**Mission link:** NASA plans assume Earth in view for roughly two weeks, then out of view
for two weeks, at the pole, and Gateway as a relay for crews there
([NASA HLS](https://ntrs.nasa.gov/api/citations/20230005904/downloads/PlatteCity_Artemis.pdf);
[NASA Gateway comms](https://ntrs.nasa.gov/api/citations/20210018935/downloads/GW_Comm_ICSSC_Paper.pdf)).

### 4. Energy Balance & Battery Sizing
**Question:** *How big must the battery be for the lander to survive the dark?*

**Predict:** the battery needed at the ridge (slider, kWh).

**Levels:**
1. **Survive 30 days at the ridge with the lightest battery.** Score: battery mass.
2. **Move to Apollo 11's site** and try to survive the 14-day night. The battery becomes
   absurdly heavy, which is why long lunar nights need nuclear power or fuel cells.
3. **Lowest total mass at a site of your choice.** Panel area, battery size and switching
   instruments off at night all count. LRO switches instruments off during eclipses to save
   its battery.

**Explain:** energy in must equal energy out, and long darkness, not low power, is what
drives battery size.

**Mission link:** LRO switches nearly everything off for eclipses that last up to about 3–4
hours ([NASA SVS](https://svs.gsfc.nasa.gov/3835); [LROC](https://www.lroc.asu.edu/posts/1004)).

### 5. Rocket Equation & Lunar Trajectories
**Question:** *Why does a 1-tonne lander need a rocket many times heavier to reach the Moon?*

**Predict:** propellant mass for 1 t of dry mass (1 t, 3 t, 10 t or 30 t).

**Levels:**
1. **Land 1 t with less than 3 t of propellant.** Only the engine Isp (efficiency) can
   change. The student finds the exponential: each extra km/s multiplies the propellant,
   it doesn't add to it.
2. **Crew under 5 days, or cargo with the least fuel.** Choose direct, phasing or low-energy.
   The student finds the trade between time and fuel.
3. **Refuel in lunar orbit** with lunar ice (link to lab 12). How much less needs to leave Earth?

**Explain:** the fuel has to accelerate the fuel still unburned.

**Real numbers:** about 3.2 km/s to leave Earth orbit, about 0.9 km/s to enter lunar orbit,
and about 2 km/s to land ([Δv budget](https://en.wikipedia.org/wiki/Delta-v_budget)).

### 6. Lunar Gravity & Projectile Motion → rework as **landing dust**
**Question:** *When a lander touches down, how far does the blasted dust fly, and how far
away should the next lander park?*

**Predict:** how far a rock flies on the Moon compared with Earth, at the same throw
(the same, twice, 6× or more than 6×).

**Levels:**
1. **Hit a target 120 m away with a 20 m/s throw.** Only the angle can change, so the
   student finds 45° without being told.
2. **Apollo 12 landed 180 m from Surveyor 3, and Surveyor 3 was sandblasted.** Plume dust
   leaves at only 1–3° above the ground. Where does it land? Then turn on Earth's air and
   compare.
3. **Plume dust can leave at over 1.5 km/s,** almost the Moon's orbital speed (about
   1.68 km/s). Choose a safe parking distance, and find that the fastest dust never comes down.

**Explain:** range depends on speed²/g, and with no air on the Moon nothing slows the dust.

**Mission link:** plume dust at 1.5–2.7 km/s, 1–3° above the ground, and Surveyor 3's
scoured surface ([NASA, arXiv 2104.07669](https://pdf.arxiv.org/pdf/2104.07669);
[NASA NTRS](https://ntrs.nasa.gov/api/citations/20205007525/downloads/High-Velocity%20Dust%20Mitigation.pdf)).

### 7. Surface Temperature & Radiative Balance
**Question:** *Where on the Moon could ice survive for billions of years?*

**Predict:** the coldest temperature measured on the Moon (−50 °C, −150 °C or −250 °C).

**Levels:**
1. **Find a spot above +110 °C and one below −170 °C.** The student finds equator noon and
   equator night.
2. **Find conditions where ice could last (below about −160 °C, 110 K) even at "noon".**
   They find permanently shadowed crater floors.
3. **Keep a rover's electronics between −40 and +50 °C through one day at a site,** with the
   least heater energy. Choose a white coating (albedo) and insulation.

**Explain:** with no air to hold or spread heat, temperature follows sunlight directly.

**Real data:** NASA's Diviner instrument measured almost 400 K at noon and under 100 K at
night at the equator, and 25 K in the floor of Hermite crater, the coldest measured
anywhere in the Solar System ([Diviner, UCLA](https://www.diviner.ucla.edu/science);
[NASA](https://science.nasa.gov/resource/nighttime-temperatures-at-the-moons-north-pole/)).

### 8. Lunar Eclipses & Earth's Umbra
**Question:** *What happens to a solar-powered spacecraft when Earth blocks the Sun, and why
doesn't it happen every month?*

**Predict:** how long a total lunar eclipse lasts (10 minutes, 1 hour or 1 day).

**Levels:**
1. **Make a total eclipse** by moving the Moon (no days given).
2. **Explain why most full Moons miss.** Tilt the orbit to its real 5° and find how far from
   the node (the crossing point of the orbits) an eclipse can still happen.
3. **Keep a lander alive through the eclipse** using the smallest battery: switch off
   instruments, like LRO.

**Explain:** the Moon's orbit is tilted about 5° to Earth's, so Sun, Earth and Moon only
line up near the nodes.

**Mission link:** LRO's eclipse operations ([NASA](https://www.nasa.gov/missions/nasas-lunar-reconnaissance-orbiters-dance-with-eclipses)).

### 9. Rover Mobility & Crater Slopes
**Question:** *Can your rover climb out of this crater, and what's the smartest way up?*

**Predict:** the steepest slope a rover can climb on loose rim soil (10°, 20° or 35°).

**Levels:**
1. **Find where the wheels start slipping on two soils.** The student finds that slipping
   starts when tan(slope) reaches the grip of the soil.
2. **Climb 15° without stalling or slipping, with the smallest motor.** Trade speed against
   power.
3. **Straight up, or zig-zag?** Get to the rim with the least energy. Zig-zags make the
   climb gentler but the path longer.

**Explain:** gravity pulls you back along the slope by g·sin(slope), and the soil can only
push back so hard.

**Link:** the app's Drive planner uses 15° for VIPER-class rovers and 20° for the crewed LTV.
CMU research found diagonal climbs can succeed where straight-up climbs fail
([CMU thesis](https://publications.ri.cmu.edu/storage/publications/pub_files/2016/8/MSThesis_Hiroaki.pdf)).

### 10. Impact Crater Scaling & Energy
**Question:** *How big was the rock that made Shackleton crater?* This one works backwards.

**Predict:** the impactor's size, as a fraction of the crater's width (1/2, 1/10 or 1/50).

**Levels:**
1. **Make a 21 km crater (Shackleton).** Many answers are right. The student finds that speed
   counts more than size (energy grows with speed²).
2. **Find the size where craters start to have central peaks.** About 15–20 km on the Moon.
3. **Same energy, different rocks:** a slow iron asteroid or a fast icy comet. Which makes
   the bigger crater, and why?

**Explain:** above a certain size the crater floor rebounds, like a drop of water splashing
up in a pond.

**Real data:** the simple-to-complex crater change at about 15–20 km
([NASA](https://science.nasa.gov/moon/lunar-craters/); [AGU abstract](https://ui.adsabs.harvard.edu/abs/2015AGUFM.P53B2124C)).

### 11. Earth–Moon Tides & Tidal Locking
**Question:** *Why do we always see the same face of the Moon, and is the Moon moving away?*

**Predict:** does the Moon spin? (No; yes, once a day; yes, once a month.)

**Levels:**
1. **Find the Moon's spin that keeps the same face to Earth.** The student finds one turn per
   orbit.
2. **Make the biggest and the smallest ocean tides** (no days given). They find spring tides
   (Sun and Moon lined up) and neap tides (at right angles).
3. **The Moon moves away 3.8 cm a year.** Bring it closer and see tides grow with 1/distance³.
   How strong were tides when it was 20% closer?

**Explain:** tides pull hardest on the near side; Earth's tidal bulge is pulled slightly ahead
of the Moon and tugs it forward, so it moves outward.

**Real data:** laser ranging to the Apollo reflectors gives 3.83 ± 0.009 cm per year
([arXiv 1001.0097](https://arxiv.org/pdf/1001.0097); [NASA](https://eclipse.gsfc.nasa.gov/help/ApolloLaser.html)).
The lab will say the rate hasn't always been the same.

### 12. Lunar Ice Mining & Propellant (ISRU)
**Question:** *How much lunar dirt do you have to dig up to refuel one lander?*

**Predict:** tonnes of soil for 1 t of water at Cabeus (1 t, 20 t or 200 t).

**Levels:**
1. **Make 1,000 kg of water from Cabeus-grade soil** (5.6% ice). The student finds about 18 t
   of soil per tonne of water.
2. **The real measurement is 5.6 ± 2.9%.** Plan a dig that still delivers if the ice is only
   2.7%. That is planning under uncertainty.
3. **Make enough propellant in 30 days with a 10 kW plant.** The bottleneck turns out to be
   power (splitting water), not digging.

**Explain:** low ore grade multiplies the digging. Splitting water takes at least about
5 kWh per kg of oxygen, and real plants need several times that.

**Real data:** LCROSS measured 5.6 ± 2.9% water by mass at Cabeus (Colaprete et al. 2010,
*Science*; [AAAS](https://www.aaas.org/news/science-lcross-impact-ejects-minerals-and-frozen-water-crater-moon)).
A NASA oxygen-plant estimate of 1.63 kg/h at 25.8 kW is about 16 kWh/kg; that is our
arithmetic, and the lab will say so ([NASA NTRS](https://ntrs.nasa.gov/api/citations/20190025283/downloads/20190025283.pdf)).

## How it would be built

1. **One shared challenge engine,** `src/labs/challenge.js`: brief → predict → three levels →
   explain → debrief, plus a teacher panel and badges. Each lab gets a short definition:
   question, prediction options, levels with their goal and score, explanation choices,
   debrief text and sources. The simulations themselves mostly stay; only their wrapper and
   the order controls appear in change.
2. **Two pilot labs first:** Solar (1) and Horizons (2), since they use the app's real data.
   Check them with you and Pratyush, then do the other 10.
3. **Tests:**
   - Every level can be completed.
   - No challenge text names the setting it is looking for.
   - Predictions and badges are saved.
   - The browser smoke test opens one lab end to end.

**Effort:** about a day for the engine and two pilots, then about half a day per lab: roughly
a week in total. The labs are Pratyush's code, so agree the plan with him first.
