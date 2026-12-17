import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatHexForDisplay, formatRgba, parseColorValue } from '../src/utils/colorParsing';

test('parses hex colors including short and alpha forms', () => {
    assert.deepEqual(parseColorValue('#abc'), { hex: '#aabbcc', opacity: 1, hasExplicitOpacity: false });
    assert.deepEqual(parseColorValue('#d81b60'), { hex: '#d81b60', opacity: 1, hasExplicitOpacity: false });
    assert.deepEqual(parseColorValue('#ff0080'), { hex: '#ff0080', opacity: 1, hasExplicitOpacity: false });
    const alphaHex = parseColorValue('#ff008080');
    assert.equal(alphaHex?.hex, '#ff0080');
    assert.equal(alphaHex?.hasExplicitOpacity, true);
    assert.ok(Math.abs((alphaHex?.opacity ?? 0) - 128 / 255) < 0.002);
    const shortAlpha = parseColorValue('#f008');
    assert.equal(shortAlpha?.hex, '#ff0000');
    assert.equal(shortAlpha?.hasExplicitOpacity, true);
    assert.ok(Math.abs((shortAlpha?.opacity ?? 0) - 136 / 255) < 0.002);
});

test('parses rgb and rgba with alpha', () => {
    assert.deepEqual(parseColorValue('rgb(1, 2, 3)'), { hex: '#010203', opacity: 1, hasExplicitOpacity: false });
    assert.deepEqual(parseColorValue('rgba(216, 27, 96, 0.3)'), { hex: '#d81b60', opacity: 0.3, hasExplicitOpacity: true });
    assert.deepEqual(parseColorValue('rgba(216, 27, 96, 50%)'), { hex: '#d81b60', opacity: 0.5, hasExplicitOpacity: true });
});

test('handles transparent and invalid values', () => {
    assert.deepEqual(parseColorValue('transparent'), { hex: '#000000', opacity: 0, hasExplicitOpacity: true });
    assert.equal(parseColorValue('not-a-color'), null);
    assert.equal(parseColorValue(''), null);
    assert.equal(parseColorValue(undefined), null);
});

test('formats rgba with clamped alpha and normalized hex', () => {
    assert.equal(formatRgba('#abc', 0.3), 'rgba(170, 187, 204, 0.3)');
    assert.equal(formatRgba('#d81b60', 2), 'rgba(216, 27, 96, 1)');
    assert.equal(formatRgba('bad', 0), 'rgba(50, 140, 236, 0)');
});

test('formats hex display with alpha suffix only when transparent', () => {
    assert.equal(formatHexForDisplay('#abc', 1), '#aabbcc');
    assert.equal(formatHexForDisplay('#abc', 0.3), '#aabbcc4d');
    assert.equal(formatHexForDisplay('#d81b60', 0), '#d81b6000');
});
