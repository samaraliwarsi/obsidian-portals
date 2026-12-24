import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TooltipCache } from '../src/utils/tooltipCache';

test('TooltipCache evicts the oldest entry over its limit', () => {
    const cache = new TooltipCache(2);
    cache.set('a', { wordCount: 1, mtime: 1 });
    cache.set('b', { wordCount: 2, mtime: 2 });
    cache.set('c', { wordCount: 3, mtime: 3 });
    assert.equal(cache.pathCount, 2);
    assert.equal(cache.get('a'), undefined);
    assert.deepEqual(cache.get('b'), { wordCount: 2, mtime: 2 });
    cache.get('b');
    cache.set('b', { wordCount: 20, mtime: 2 });
    cache.set('d', { wordCount: 4, mtime: 4 });
    assert.equal(cache.get('c'), undefined);
    assert.deepEqual(cache.get('b'), { wordCount: 20, mtime: 2 });
});

test('TooltipCache forgets files and folder descendants', () => {
    const cache = new TooltipCache(10);
    cache.set('Folder/a.md', { wordCount: 1, mtime: 1 });
    cache.set('Folder/sub/b.md', { wordCount: 2, mtime: 2 });
    cache.set('Folderish/c.md', { wordCount: 3, mtime: 3 });
    cache.forget('Folder', true);
    assert.equal(cache.get('Folder/a.md'), undefined);
    assert.equal(cache.get('Folder/sub/b.md'), undefined);
    assert.deepEqual(cache.get('Folderish/c.md'), { wordCount: 3, mtime: 3 });
    cache.forget('Folderish/c.md');
    assert.equal(cache.get('Folderish/c.md'), undefined);
});
