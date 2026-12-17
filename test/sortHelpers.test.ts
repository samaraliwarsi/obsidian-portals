import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sortFilesBySetting, sortStringsNaturally } from '../src/utils/sortHelpers';

function file(name: string, ctime: number, mtime: number) {
    return { name, basename: name.replace(/\.md$/, ''), extension: 'md', stat: { ctime, mtime, size: 0 } } as never;
}

test('natural string sort orders numbers inside names', () => {
    const sorted = ['File 10', 'File 2', 'File 1'].sort(sortStringsNaturally);
    assert.deepEqual(sorted, ['File 1', 'File 2', 'File 10']);
});

test('name sort is case-insensitive and natural', () => {
    const files = [file('Zebra.md', 1, 1), file('apple.md', 2, 2), file('File 10.md', 3, 3), file('File 2.md', 4, 4)];
    const asc = sortFilesBySetting(files, { sortBy: 'name', sortOrder: 'asc' } as never);
    assert.deepEqual(asc.map(f => (f as { name: string }).name), ['apple.md', 'File 2.md', 'File 10.md', 'Zebra.md']);
});

test('name sort respects order and stays natural', () => {
    const files = [file('Note 10.md', 3, 3), file('Note 2.md', 1, 1), file('Note 1.md', 2, 2)];
    const asc = sortFilesBySetting(files, { sortBy: 'name', sortOrder: 'asc' } as never);
    assert.deepEqual(asc.map(f => (f as { name: string }).name), ['Note 1.md', 'Note 2.md', 'Note 10.md']);

    const desc = sortFilesBySetting(files, { sortBy: 'name', sortOrder: 'desc' } as never);
    assert.deepEqual(desc.map(f => (f as { name: string }).name), ['Note 10.md', 'Note 2.md', 'Note 1.md']);
});

test('created and modified sorts use ctime and mtime', () => {
    const a = file('a.md', 1, 30);
    const b = file('b.md', 2, 20);
    const c = file('c.md', 3, 10);

    const byCreated = sortFilesBySetting([c, a, b], { sortBy: 'created', sortOrder: 'asc' } as never);
    assert.deepEqual(byCreated.map(f => (f as { name: string }).name), ['a.md', 'b.md', 'c.md']);

    const byModifiedDesc = sortFilesBySetting([a, b, c], { sortBy: 'modified', sortOrder: 'desc' } as never);
    assert.deepEqual(byModifiedDesc.map(f => (f as { name: string }).name), ['a.md', 'b.md', 'c.md']);
});

test('the input array is not mutated', () => {
    const files = [file('b.md', 1, 1), file('a.md', 2, 2)];
    const sorted = sortFilesBySetting(files, { sortBy: 'name', sortOrder: 'asc' } as never);
    assert.notEqual(sorted, files);
    assert.deepEqual(files.map(f => (f as { name: string }).name), ['b.md', 'a.md']);
});
