import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeBookmarkUrl } from '../src/utils/bookmarkUrl';

test('sanitizeBookmarkUrl allows web, mail and Obsidian links', () => {
    assert.equal(sanitizeBookmarkUrl('https://example.com/a?b=1'), 'https://example.com/a?b=1');
    assert.equal(sanitizeBookmarkUrl('mailto:someone@example.com'), 'mailto:someone@example.com');
    assert.equal(sanitizeBookmarkUrl('obsidian://open?vault=Note'), 'obsidian://open?vault=Note');
});

test('sanitizeBookmarkUrl rejects unsafe or malformed URLs', () => {
    assert.equal(sanitizeBookmarkUrl('javascript:alert(1)'), null);
    assert.equal(sanitizeBookmarkUrl('data:text/html,hi'), null);
    assert.equal(sanitizeBookmarkUrl('file:///etc/passwd'), null);
    assert.equal(sanitizeBookmarkUrl('not a url'), null);
    assert.equal(sanitizeBookmarkUrl(''), null);
    assert.equal(sanitizeBookmarkUrl(undefined), null);
});
