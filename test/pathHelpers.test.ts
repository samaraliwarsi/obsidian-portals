import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    buildSpaceSectionKey,
    isPathUnderFolder,
    isProtectedPortalFolderPath,
    joinVaultPath,
    migrateLegacySectionKeys,
    normalizeLegacySectionKey,
    renameFolderKey,
    renameFolderPath,
    validateVaultPathComponent,
} from '../src/utils/pathHelpers';

test('joinVaultPath treats both empty and slash root as vault root', () => {
    assert.equal(joinVaultPath('/', 'note.md'), 'note.md');
    assert.equal(joinVaultPath('', 'note.md'), 'note.md');
    assert.equal(joinVaultPath(undefined, 'note.md'), 'note.md');
    assert.equal(joinVaultPath('Folder', 'note.md'), 'Folder/note.md');
    assert.equal(joinVaultPath('/Folder', '/note.md'), 'Folder/note.md');
    assert.equal(joinVaultPath('/', 'Folder/note.md'), 'Folder/note.md');
});

test('isProtectedPortalFolderPath protects root, portals, and portal ancestors', () => {
    const spaces = [
        { type: 'folder', path: 'Portals' },
        { type: 'folder', path: 'Portals/Sub' },
        { type: 'tag', path: 'Portals' },
        { type: 'folder', path: 'Other' },
    ];
    assert.equal(isProtectedPortalFolderPath('/', []), true);
    assert.equal(isProtectedPortalFolderPath('Portals', spaces), true);
    assert.equal(isProtectedPortalFolderPath('Portals/Sub', spaces), true);
    assert.equal(isProtectedPortalFolderPath('Portals/Other', spaces), false);
    assert.equal(isProtectedPortalFolderPath('Portals2', spaces), false);
    assert.equal(isProtectedPortalFolderPath('Other', spaces), true);
    assert.equal(isProtectedPortalFolderPath('Folder', spaces), false);
});

test('buildSpaceSectionKey keeps root-space keys single-slash', () => {
    assert.equal(buildSpaceSectionKey('folder', '/', '/'), 'folder:/');
    assert.equal(buildSpaceSectionKey('folder', '/', 'Portals'), 'folder:/Portals');
    assert.equal(buildSpaceSectionKey('folder', 'Portals', 'Portals'), 'folder:Portals/Portals');
    assert.equal(buildSpaceSectionKey('tag', 'Corner', 'tag:Corner'), 'tag:Corner/tag:Corner');
});

test('normalizeLegacySectionKey collapses old root-space double slashes', () => {
    assert.equal(normalizeLegacySectionKey('folder:///'), 'folder:/');
    assert.equal(normalizeLegacySectionKey('folder://Portals'), 'folder:/Portals');
    assert.equal(normalizeLegacySectionKey('folder:/Portals'), 'folder:/Portals');
    assert.equal(normalizeLegacySectionKey('folder:Portals/Portals'), 'folder:Portals/Portals');
});

test('folder rename rewrites portal paths and folder-scoped keys without touching siblings', () => {
    assert.equal(renameFolderPath('Old', 'Old', 'New'), 'New');
    assert.equal(renameFolderPath('Old/Sub', 'Old', 'New'), 'New/Sub');
    assert.equal(renameFolderPath('Oldish/Sub', 'Old', 'New'), 'Oldish/Sub');
    assert.equal(renameFolderKey('folder:Old/Sub', 'Old', 'New'), 'folder:New/Sub');
    assert.equal(renameFolderKey('folder:Oldish', 'Old', 'New'), 'folder:Oldish');
    assert.equal(renameFolderKey('tag:Old', 'Old', 'New'), 'tag:Old');
});

test('migrateLegacySectionKeys migrates and merges old root keys idempotently', () => {
    const settings: {
        sectionOrders: Record<string, string[]>;
        sectionManualFolds: Record<string, Record<string, boolean>>;
    } = {
        sectionOrders: {
            'folder:///': ['Homepage', 'none', '3diculous'],
            'folder://Portals': ['md', 'base'],
            'folder:/': ['Homepage', 'Corner'],
        },
        sectionManualFolds: {
            'folder:///': { '3diculous': true },
        },
    };
    assert.equal(migrateLegacySectionKeys(settings), true);
    assert.deepEqual(settings.sectionOrders['folder:/'], ['Homepage', 'Corner', 'none', '3diculous']);
    assert.deepEqual(settings.sectionOrders['folder:/Portals'], ['md', 'base']);
    assert.equal(settings.sectionOrders['folder:///'], undefined);
    assert.equal(settings.sectionOrders['folder://Portals'], undefined);
    assert.deepEqual(settings.sectionManualFolds['folder:/'], { '3diculous': true });
    assert.equal(settings.sectionManualFolds['folder:///'], undefined);
    assert.equal(migrateLegacySectionKeys(settings), false);
});

test('validateVaultPathComponent rejects separators, dot segments and control characters', () => {
    assert.equal(validateVaultPathComponent('My Note'), null);
    assert.equal(validateVaultPathComponent('.hidden'), null);
    assert.equal(validateVaultPathComponent('a..b'), null);
    assert.notEqual(validateVaultPathComponent(''), null);
    assert.notEqual(validateVaultPathComponent('   '), null);
    assert.notEqual(validateVaultPathComponent('.'), null);
    assert.notEqual(validateVaultPathComponent('..'), null);
    assert.notEqual(validateVaultPathComponent('a/b'), null);
    assert.notEqual(validateVaultPathComponent('a\\b'), null);
    assert.notEqual(validateVaultPathComponent('line\nbreak'), null);
    assert.notEqual(validateVaultPathComponent('nul\0byte'), null);
});

test('isPathUnderFolder rejects traversal and keeps paths inside the parent', () => {
    assert.equal(isPathUnderFolder('Folder/New', 'Folder'), true);
    assert.equal(isPathUnderFolder('New', '/'), true);
    assert.equal(isPathUnderFolder('New', ''), true);
    assert.equal(isPathUnderFolder('Folder', 'Folder'), false);
    assert.equal(isPathUnderFolder('../outside', 'Folder'), false);
    assert.equal(isPathUnderFolder('/abs/outside', 'Folder'), false);
    assert.equal(isPathUnderFolder('Folder/../outside', 'Folder'), false);
});
