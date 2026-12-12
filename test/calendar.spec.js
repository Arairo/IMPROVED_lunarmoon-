// Landing calendar wording: every tooltip starts with the name of its legend entry.
import test from 'node:test';
import assert from 'node:assert/strict';
import { describeDay, DAY_LABEL } from '../src/experience/calendar.js';
import { landingCalendar } from '../src/core/planning.js';
import { DEFAULT_CONFIG } from '../src/core/analysis.js';

const RIDGE = { id: 'ridge', name: 'Shackleton connecting ridge', lat: -89.45, lon: -137.31 };

test('calendar tooltips start with the legend name for their colour', () => {
  assert.equal(describeDay({ rating: 'red', sun: false, earth: false, bothH: 0 }), 'No sunlight: the Sun is down at touchdown, so no solar power');
  assert.equal(describeDay({ rating: 'power', sun: true, earth: false, bothH: 0 }), 'Power only: the Sun is up, but Earth is hidden, so no direct radio link');
  assert.equal(describeDay({ rating: 'amber', sun: true, earth: true, earthLow: true, bothH: 0 }, 2), 'Short or low Earth: the Sun is up, but Earth is less than 2° above the skyline, so the radio link is weak');
  assert.equal(describeDay({ rating: 'amber', sun: true, earth: true, earthLow: false, bothH: 26 }), 'Short or low Earth: the Sun and Earth are up together for only 26 h (under 3 days)');
  assert.equal(describeDay({ rating: 'green', sun: true, earth: true, earthLow: false, bothH: 8.1 * 24 }), 'Best: the Sun and Earth are up together for 8.1 days');
  assert.match(describeDay({ rating: 'amber', sun: true, earth: true, earthLow: true, bothH: 0 }, 5), /less than 5°/);
});

test('every day of a real month is described with one of the four legend names', () => {
  const cal = landingCalendar(RIDGE, Date.UTC(2026, 10, 1), 30, DEFAULT_CONFIG, { hourUtc: 22 });
  const names = Object.values(DAY_LABEL);
  for (const d of cal) {
    const text = describeDay(d);
    assert.ok(names.some((n) => text.startsWith(`${n}: `)), text);
    assert.ok(text.startsWith(`${DAY_LABEL[d.rating]}: `), `${d.rating} day described as "${text}"`);
  }
});
