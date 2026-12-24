import { test } from 'node:test';
import assert from 'node:assert/strict';
import { portalCommandId } from '../src/utils/commandIds';

test('portalCommandId disambiguates paths that slug identically', () => {
    assert.notEqual(portalCommandId('folder', 'A/B'), portalCommandId('folder', 'A-B'));
    assert.notEqual(portalCommandId('folder', 'My Folder'), portalCommandId('tag', 'My Folder'));
});

test('portalCommandId is stable and safe', () => {
    const id = portalCommandId('folder', 'A/B');
    assert.equal(id, portalCommandId('folder', 'A/B'));
    assert.match(id, /^switch-portal-folder-A-B-[a-z0-9]+$/);
});
