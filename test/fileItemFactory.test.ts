import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FileItemFactory, getFileOpenState, getToggledPreviewExclusion, isFilePreviewVisible } from '../src/utils/fileItemFactory';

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
test('tables and callouts count their text, not their syntax', () => {
    assert.equal(countWords('| a | b |\n| - | - |'), 2);
    assert.equal(countWords('> [!note] Title'), 2);
});

test('inline code and CJK text are counted', () => {
    assert.equal(countWords('run `const x` now'), 4);
    assert.equal(countWords('你好 世界'), 2);
});

test('underscored identifiers stay one word', () => {
    assert.equal(countWords('snake_case name'), 2);
});

test('open state is active over open, and inactive only for other open tabs', () => {
    const open = new Set(['active.md', 'other.md']);
    assert.equal(getFileOpenState('active.md', 'active.md', open), 'active');
    assert.equal(getFileOpenState('other.md', 'active.md', open), 'inactive');
    assert.equal(getFileOpenState('closed.md', 'active.md', open), 'none');
});

test('preview visibility follows the collapsed-mode default', () => {
    assert.equal(isFilePreviewVisible(undefined, false), true);
    assert.equal(isFilePreviewVisible(true, false), false);
    assert.equal(isFilePreviewVisible(undefined, true), false);
    assert.equal(isFilePreviewVisible(false, true), true);
    assert.equal(isFilePreviewVisible(true, true), false);
});

test('preview toggle is a single click in collapsed mode', () => {
    assert.equal(getToggledPreviewExclusion(undefined, true), false);
    assert.equal(getToggledPreviewExclusion(false, true), true);
    assert.equal(getToggledPreviewExclusion(undefined, false), true);
});

test('bulk preview toggle uses collapsed state', () => {
    const settings = { previewExcludedFiles: {} as Record<string, boolean> };
    const plugin = {
        settings,
        saveData: () => Promise.resolve(),
    } as unknown as Parameters<typeof FileItemFactory.toggleFilePreview>[0];
    FileItemFactory.toggleFilePreview(plugin, 'note.md', true);
    assert.equal(settings.previewExcludedFiles['note.md'], false);
    FileItemFactory.toggleFilePreview(plugin, 'note.md', true);
    assert.equal(settings.previewExcludedFiles['note.md'], true);
});
