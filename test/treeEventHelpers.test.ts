import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TreeEventHelpers } from '../src/utils/treeEventHelpers';

const makeExists = (paths: string[]) => (path: string) => paths.includes(path);

test('a free name is used as-is', () => {
    const path = TreeEventHelpers.uniqueChildPath(makeExists([]), 'photos', 'image.png');
    assert.equal(path, 'photos/image.png');
});

test('collisions get a numeric suffix before the extension', () => {
    const exists = makeExists(['photos/image.png', 'photos/image 1.png']);
    assert.equal(TreeEventHelpers.uniqueChildPath(exists, 'photos', 'image.png'), 'photos/image 2.png');
});

test('extension-less names keep the whole stem', () => {
    const exists = makeExists(['photos/README']);
    assert.equal(TreeEventHelpers.uniqueChildPath(exists, 'photos', 'README'), 'photos/README 1');
});

test('vault root has no leading slash', () => {
    assert.equal(TreeEventHelpers.uniqueChildPath(makeExists([]), '', 'note.md'), 'note.md');
    assert.equal(TreeEventHelpers.uniqueChildPath(makeExists([]), '/', 'note.md'), 'note.md');
    assert.equal(TreeEventHelpers.uniqueChildPath(makeExists(['note.md']), '/', 'note.md'), 'note 1.md');
});
