import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shouldShowTabName } from '../src/utils/tabNames';

test('tab names follow the display mode and active selection', () => {
    // Active-only labels move with the selection.
    assert.equal(shouldShowTabName('activeOnly', 'Projects', true), true);
    assert.equal(shouldShowTabName('activeOnly', 'Projects', false), false);

    // All labels stay visible regardless of selection.
    assert.equal(shouldShowTabName('all', 'Projects', false), true);
    assert.equal(shouldShowTabName('all', 'Projects', true), true);

    // Off means no labels at all.
    assert.equal(shouldShowTabName('none', 'Projects', true), false);

    // The pinned vault root is icon-only in every mode.
    assert.equal(shouldShowTabName('all', '/', false), false);
    assert.equal(shouldShowTabName('activeOnly', '/', true), false);
});
