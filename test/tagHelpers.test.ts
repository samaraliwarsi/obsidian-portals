import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getFrontmatterTags } from '../src/utils/tagHelpers';

test('no cache or no frontmatter yields no tags', () => {
    assert.deepEqual(getFrontmatterTags(null), []);
    assert.deepEqual(getFrontmatterTags({}), []);
    assert.deepEqual(getFrontmatterTags({ frontmatter: {} }), []);
});

test('array form keeps only strings', () => {
    assert.deepEqual(
        getFrontmatterTags({ frontmatter: { tags: ['one', 2, null, 'two'] } }),
        ['one', 'two'],
    );
});

test('single string form becomes a one-item array', () => {
    assert.deepEqual(getFrontmatterTags({ frontmatter: { tags: 'solo' } }), ['solo']);
});

test('other shapes are ignored', () => {
    assert.deepEqual(getFrontmatterTags({ frontmatter: { tags: { a: 1 } } }), []);
    assert.deepEqual(getFrontmatterTags({ frontmatter: { tags: 42 } }), []);
});

test('empty array yields empty', () => {
    assert.deepEqual(getFrontmatterTags({ frontmatter: { tags: [] } }), []);
});

test('strips leading #, splits comma/space strings, and reads legacy tag key', () => {
    assert.deepEqual(
        getFrontmatterTags({ frontmatter: { tags: ['#work', 'home/sub'], tag: '#legacy, extra' } }),
        ['work', 'home/sub', 'legacy', 'extra'],
    );
});
