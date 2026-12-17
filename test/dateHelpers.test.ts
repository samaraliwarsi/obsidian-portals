import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatDisplayDate, formatLocalDate, getDaysDifference, parseLocalDate } from '../src/utils/dateHelpers';

test('parses YYYY-MM-DD as a local date', () => {
    const d = parseLocalDate('2026-10-18');
    assert.ok(d);
    assert.equal(d.getFullYear(), 2026);
    assert.equal(d.getMonth(), 9);
    assert.equal(d.getDate(), 18);
});

test('parses DD-MM-YYYY when the year is last', () => {
    const d = parseLocalDate('18-10-2026');
    assert.ok(d);
    assert.equal(d.getFullYear(), 2026);
    assert.equal(d.getMonth(), 9);
    assert.equal(d.getDate(), 18);
});

test('invalid or empty input yields null', () => {
    assert.equal(parseLocalDate(''), null);
    assert.equal(parseLocalDate('not a date'), null);
});

test('non-date strings are not coerced by Date heuristics', () => {
    assert.equal(parseLocalDate('1'), null);
    assert.equal(parseLocalDate('2'), null);
    assert.equal(parseLocalDate('Phase 3'), null);
    assert.equal(parseLocalDate('10-25-2026'), null);
});

test('invalid calendar dates do not roll over', () => {
    assert.equal(parseLocalDate('2026-02-31'), null);
    assert.equal(parseLocalDate('2026-13-01'), null);
    assert.equal(parseLocalDate('31-04-2026'), null);
});

test('ISO strings with time still parse', () => {
    const d = parseLocalDate('2026-10-18T10:00:00Z');
    assert.ok(d);
    assert.equal(Number.isNaN(d.getTime()), false);
});

test('local formatting does not shift the day', () => {
    assert.equal(formatLocalDate(new Date(2026, 0, 5)), '2026-01-05');
});

test('display formats follow the setting', () => {
    const d = new Date(2026, 9, 8);
    assert.equal(formatDisplayDate(d, 'YYYY-MM-DD'), '2026-10-08');
    assert.equal(formatDisplayDate(d, 'DD-MM-YYYY'), '08-10-2026');
    assert.equal(formatDisplayDate(d, 'MM-DD-YYYY'), '10-08-2026');
});

test('day difference ignores time of day', () => {
    const base = new Date(2026, 9, 18, 23, 30);
    assert.equal(getDaysDifference(new Date(2026, 9, 21, 0, 5), base), 3);
    assert.equal(getDaysDifference(new Date(2026, 9, 18, 1, 0), base), 0);
    assert.equal(getDaysDifference(new Date(2026, 9, 15), base), -3);
});
