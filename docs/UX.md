# How the Professional screen is laid out, and why

People who tried v1.3 said they could not tell where things were, and closed the
welcome window as if it were an advert. This page records the rules the layout
follows since v1.4, so new controls land in the right place.

## Where a control goes

A control sits with the thing it changes.

| It changes… | It goes… | Today |
|---|---|---|
| the whole app | in the header, with its name showing | Plan / Compare, Spacecraft, Ask Lumi, Help, Settings |
| the plan | in one of the six steps on the left | Site, Date, Check, What if, Drive, Report |
| how you look at the Moon | above the Moon | 3D Moon / South-Pole Map, Camera, Map layers |
| the camera, often | on the Moon | +, −, My site |
| the time shown | under the Moon, with the timeline | Play, −1d, +1d, date, speed, Reset date |

Rules for anything new:

1. One place per job. Flight opens from step 2 and Drive is step 5, so their view tabs show only while they are open.
2. Every control has a word on it. Only + and − go without.
3. One filled blue button: the step's Next. Helpers such as Ask Lumi are outlined.
4. At least 24 px each way on a laptop; on touch screens the main buttons are 40 px or more.
5. Nothing covers the app on arrival. Help sits in the page and is remembered when closed.
6. Phones open on Steps, where the next action is.
7. A bad result comes with a way out: Check offers a working date or another site, and Undo.
8. The answer is open, the working is folded. What someone opens stays open for them.
9. Long lists are grouped, and only the group in use is open. No second set of filters for the same groups.
10. Plain words on screen. Abbreviations (DSN, DTE, LTV) are explained where they are first used.

`test/smoke-e2e.cjs` checks 1, 2 (no two controls share a name), 4, 5 and 6 at five screen sizes, and 7, 8 and 9 at laptop size.

## The start guide

It replaces the "Welcome to Professional mode" window. It is a box at the top of
step 1: what to do first, why the example is GO or NO GO, a one-minute tour and
the video as a text link. Help → "Show the start guide" brings it back.

## What this rests on

- Nielsen Norman Group, hidden navigation (2016, 179 people, 6 websites): hiding the main navigation made tasks slower and it was used less. https://www.nngroup.com/articles/hamburger-menus/
- Nielsen Norman Group, banner blindness (2018): useful content that looks like an advert is ignored. https://www.nngroup.com/articles/banner-blindness-old-and-new-findings/
- Nielsen Norman Group, onboarding (2023): put help beside the step and make it easy to reopen. https://www.nngroup.com/articles/onboarding-tutorials/
- PhET interface study (about 2008): students read a few words at a time and were overwhelmed by a busy opening screen. https://phet.colorado.edu/publications/archive/Phet%20Interview%20Paper.htm
- WCAG 2.2, target size. https://www.w3.org/TR/WCAG22/

- Nielsen Norman Group, progressive disclosure (2006): show the few options most people need, and the rest on request. https://www.nngroup.com/articles/progressive-disclosure/
- Nivala, Brewster and Sarjakoski (2007), four public map sites: the most common problems were in searching for places. https://icaci.org/files/documents/ICC_proceedings/ICC2007/abstracts/html/12_Oral7_2.htm

None of these tested a Moon planner. The layout still has to be tried by new users.

## Measured, before and after (1366 × 820, first visit, connecting ridge)

| Step | Words | Height of the step |
|---|---|---|
| Site | 395 → 151 | 2,428 → 844 px |
| Check | 350 → 232 | 1,645 → 979 px |
| Report | 80 → 56 | 446 → 358 px |

Shorter is not proof of easier. That needs people.

## Next, in this order

1. **Watch five new people use it.** One laptop or phone each, 15 minutes, no help. Tasks: (a) find a site and date that gets GO; (b) say why the first plan was NO GO; (c) find out how much sunlight Malapert Massif gets; (d) plan a 2 km drive; (e) send someone the plan. Write down where each person stops, what they press first and what they say. Fix what two or more people hit.
2. **Drive step:** the vehicle limits, reach note and slope text are three blocks before the first action. Put "Where to?" first and fold the limits. LTV needs its full name.
3. **What if step:** the row names Move, Date and Land are too short to explain themselves. Write them as questions.
4. **Terrain 3D** has its own site list, time bar, compare drawer and assessment, so two pages do one job. Keep there only what needs 3D terrain: camera, relief, standing at the site, drive replay.
5. **Two compare systems** (Professional and Terrain 3D) should become one.
