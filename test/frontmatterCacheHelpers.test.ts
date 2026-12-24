import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    buildCachedFrontmatter,
    reconcileFileFrontmatterCache,
    removeFrontmatterFileCache,
    type FrontmatterCacheState,
} from '../src/utils/frontmatterCacheHelpers';

function makeState(): FrontmatterCacheState {
    return {
        properties: new Map(),
        noFrontmatterPaths: new Set(),
        refs: {
            counts: new Map(),
            fileFrontmatter: new Map(),
        },
    };
}

test('repeated updates keep unchanged frontmatter refcounts at one', () => {
    const state = makeState();
    for (let i = 0; i < 10; i++) {
        reconcileFileFrontmatterCache(state, 'note.md', buildCachedFrontmatter({
            status: 'open',
            tags: ['a', 'b'],
        }));
    }
    assert.equal(state.refs.counts.get('status')?.get('open'), 1);
    assert.equal(state.refs.counts.get('tags')?.get('a'), 1);
    assert.equal(state.refs.counts.get('tags')?.get('b'), 1);
    assert.deepEqual([...state.properties.get('status')!], ['open']);
    assert.deepEqual([...state.properties.get('tags')!].sort(), ['a', 'b']);
});

test('changing a value removes the old option after one update', () => {
    const state = makeState();
    reconcileFileFrontmatterCache(state, 'note.md', buildCachedFrontmatter({ stage: 'draft' }));
    reconcileFileFrontmatterCache(state, 'note.md', buildCachedFrontmatter({ stage: 'draft' }));
    reconcileFileFrontmatterCache(state, 'note.md', buildCachedFrontmatter({ stage: 'final' }));
    assert.equal(state.refs.counts.get('stage')?.get('draft'), undefined);
    assert.equal(state.refs.counts.get('stage')?.get('final'), 1);
    assert.deepEqual([...state.properties.get('stage')!], ['final']);
});

test('changing one array item keeps shared refs correct across files', () => {
    const state = makeState();
    reconcileFileFrontmatterCache(state, 'a.md', buildCachedFrontmatter({ tags: ['x', 'y'] }));
    reconcileFileFrontmatterCache(state, 'b.md', buildCachedFrontmatter({ tags: ['x', 'z'] }));
    reconcileFileFrontmatterCache(state, 'a.md', buildCachedFrontmatter({ tags: ['x', 'y'] }));
    reconcileFileFrontmatterCache(state, 'a.md', buildCachedFrontmatter({ tags: ['x', 'w'] }));
    assert.equal(state.refs.counts.get('tags')?.get('x'), 2);
    assert.equal(state.refs.counts.get('tags')?.get('y'), undefined);
    assert.equal(state.refs.counts.get('tags')?.get('w'), 1);
    assert.equal(state.refs.counts.get('tags')?.get('z'), 1);
});

test('removing file or emptying frontmatter clears its contribution', () => {
    const state = makeState();
    reconcileFileFrontmatterCache(state, 'note.md', buildCachedFrontmatter({ status: 'open', tags: ['a'] }));
    reconcileFileFrontmatterCache(state, 'note.md', new Map());
    assert.equal(state.properties.has('status'), false);
    assert.equal(state.noFrontmatterPaths.has('note.md'), true);
    reconcileFileFrontmatterCache(state, 'note.md', buildCachedFrontmatter({ status: 'open' }));
    removeFrontmatterFileCache(state, 'note.md');
    assert.equal(state.properties.has('status'), false);
    assert.equal(state.noFrontmatterPaths.has('note.md'), false);
});

test('buildCachedFrontmatter drops null, empty arrays and object values', () => {
    const cache = buildCachedFrontmatter({
        status: 'open',
        count: 2,
        flag: false,
        empty: [],
        nothing: null,
        missing: undefined,
        object: { a: 1 },
        mixed: ['x', null, { y: 2 }, 3],
        emptyOnly: [null, undefined],
    });
    assert.deepEqual([...cache.entries()], [
        ['status', 'open'],
        ['count', '2'],
        ['flag', 'false'],
        ['mixed', ['x', '3']],
    ]);
});

test('empty arrays do not leak property keys into the cache', () => {
    const state = makeState();
    reconcileFileFrontmatterCache(state, 'a.md', buildCachedFrontmatter({ tags: [], note: null }));
    assert.equal(state.properties.size, 0);
    assert.equal(state.refs.counts.size, 0);
    assert.equal(state.noFrontmatterPaths.has('a.md'), true);

    reconcileFileFrontmatterCache(state, 'b.md', buildCachedFrontmatter({ tags: ['one'], status: 'open' }));
    assert.deepEqual([...state.properties.get('tags') ?? []], ['one']);
    assert.deepEqual([...state.properties.get('status') ?? []], ['open']);
    removeFrontmatterFileCache(state, 'b.md');
    assert.equal(state.properties.size, 0);
    assert.equal(state.refs.fileFrontmatter.size, 0);
});
