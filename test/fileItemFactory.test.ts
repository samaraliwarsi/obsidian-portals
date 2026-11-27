import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FileItemFactory } from '../src/utils/fileItemFactory';

// countWords is private; the tooltip is its only caller.
const countWords = (content: string): number =>
    (FileItemFactory as unknown as { countWords(c: string): number }).countWords(content);

test('plain prose counts whitespace-separated words', () => {
    assert.equal(countWords('Hello world'), 2);
});

test('frontmatter is excluded', () => {
    assert.equal(countWords('---\ntitle: x\n---\nHello'), 1);
});

test('code blocks are counted, unlike the old behaviour', () => {
    assert.equal(countWords('```js\nconst x = 1;\n```'), 4);
});

test('wiki links and link text are counted', () => {
    // See, Note (wiki target), and, text, url — five tokens.
    assert.equal(countWords('See [[Note]] and [text](url)'), 5);
});

test('heading and list markers are stripped, their text is kept', () => {
    assert.equal(countWords('# Title'), 1);
    assert.equal(countWords('- item'), 1);
    assert.equal(countWords('1. first'), 1);
});

test('numbers count as words, empty content is zero', () => {
    assert.equal(countWords('42'), 1);
    assert.equal(countWords('   '), 0);
    assert.equal(countWords(''), 0);
});
