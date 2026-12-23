import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    migratePathPreferencesOnRename,
    removePathPreferences,
    type PathPreferenceSettings,
} from '../src/utils/pathPreferences';

function makeSettings(): PathPreferenceSettings {
    return {
        customIcons: {},
        customColors: {},
        hiddenItems: {},
        customTreeOrder: {},
        previewExcludedFiles: {},
        sectionOrders: {},
        sectionManualFolds: {},
        spaceSectionPrefs: {},
        sectionFoldDefaults: {},
    };
}

test('folder rename migrates every path-keyed preference without touching tag keys or siblings', () => {
    const settings = makeSettings();
    settings.customIcons = { Old: 'a', 'Old/Sub': 'b', 'folder:Old': 'c', 'tag:Old': 'd', Other: 'e' };
    settings.customColors = { Old: '#fff', 'folder:Old': '#000' };
    settings.hiddenItems = { 'Old/hide.md': true, 'Oldish/hide.md': true };
    settings.customTreeOrder = { Old: 1, 'Old/Sub': 2, 'tag:Old': 3 };
    settings.previewExcludedFiles = { 'Old/a.md': true, 'Oldish/a.md': true };
    settings.sectionOrders = {
        'folder:Old/Old/Sub': ['x'],
        'folder:/Old': ['y'],
        'folder:/Oldish': ['keep'],
        'tag:Old/tag:Old': ['z'],
    };
    settings.sectionManualFolds = { 'folder:Old/Old/Sub': { x: true } };
    settings.spaceSectionPrefs = { 'folder:Old': { criterion: 'extension' }, 'tag:Old': {} };
    settings.sectionFoldDefaults = { 'folder:Old': true, 'tag:Old': true };

    const result = migratePathPreferencesOnRename(settings, ['Old'], 'Old', 'New', true);
    assert.equal(result.changed, true);
    assert.equal(result.chromeChanged, true);

    assert.equal(settings.customIcons.New, 'a');
    assert.equal(settings.customIcons['New/Sub'], 'b');
    assert.equal(settings.customIcons['folder:New'], 'c');
    assert.equal(settings.customIcons['tag:Old'], 'd');
    assert.equal(settings.customIcons.Old, undefined);
    assert.equal(settings.customColors['folder:New'], '#000');
    assert.equal(settings.hiddenItems['New/hide.md'], true);
    assert.equal(settings.hiddenItems['Oldish/hide.md'], true);
    assert.equal(settings.customTreeOrder.New, 1);
    assert.equal(settings.customTreeOrder['New/Sub'], 2);
    assert.equal(settings.customTreeOrder['tag:Old'], 3);
    assert.equal(settings.previewExcludedFiles['New/a.md'], true);
    assert.equal(settings.previewExcludedFiles['Oldish/a.md'], true);
    assert.deepEqual(settings.sectionOrders['folder:New/New/Sub'], ['x']);
    assert.deepEqual(settings.sectionOrders['folder:/New'], ['y']);
    assert.deepEqual(settings.sectionOrders['folder:/Oldish'], ['keep']);
    assert.deepEqual(settings.sectionOrders['tag:Old/tag:Old'], ['z']);
    assert.equal(settings.sectionOrders['folder:Old/Old/Sub'], undefined);
    assert.deepEqual(settings.sectionManualFolds['folder:New/New/Sub'], { x: true });
    assert.equal(settings.spaceSectionPrefs['folder:New']?.criterion, 'extension');
    assert.equal(settings.spaceSectionPrefs['folder:Old'], undefined);
    assert.equal(settings.spaceSectionPrefs['tag:Old'] !== undefined, true);
    assert.equal(settings.sectionFoldDefaults['folder:New'], true);
    assert.equal(settings.sectionFoldDefaults['tag:Old'], true);
    assert.equal(settings.sectionFoldDefaults['folder:Old'], undefined);
});

test('child folder rename rewrites section keys for a nested portal parent', () => {
    const settings = makeSettings();
    settings.sectionOrders = { 'folder:Portal/Portal/Sub': ['x'] };
    const result = migratePathPreferencesOnRename(settings, ['Portal'], 'Portal/Sub', 'Portal/New', true);
    assert.equal(result.changed, true);
    assert.deepEqual(settings.sectionOrders['folder:Portal/Portal/New'], ['x']);
    assert.equal(settings.sectionOrders['folder:Portal/Portal/Sub'], undefined);
});

test('file rename migrates only exact path keys and does not flag chrome', () => {
    const settings = makeSettings();
    settings.customIcons = { 'a.md': 'a', 'b.md': 'b' };
    settings.hiddenItems = { 'a.md': true };
    settings.previewExcludedFiles = { 'a.md': true };
    settings.sectionOrders = { 'folder:Portal/Portal/a.md': ['x'] };
    const result = migratePathPreferencesOnRename(settings, ['Portal'], 'a.md', 'renamed.md', false);
    assert.equal(result.changed, true);
    assert.equal(result.chromeChanged, false);
    assert.equal(settings.customIcons['renamed.md'], 'a');
    assert.equal(settings.customIcons['b.md'], 'b');
    assert.equal(settings.hiddenItems['a.md'], undefined);
    assert.equal(settings.hiddenItems['renamed.md'], true);
    assert.equal(settings.previewExcludedFiles['renamed.md'], true);
    assert.deepEqual(settings.sectionOrders['folder:Portal/Portal/a.md'], ['x']);
});

test('folder deletion removes descendants while preserving matching tag keys', () => {
    const settings = makeSettings();
    settings.customIcons = { Old: 'a', 'Old/Sub': 'b', 'folder:Old': 'c', 'folder:Old/Sub': 'd', 'tag:Old': 'e' };
    settings.hiddenItems = { 'Old/hide.md': true, 'Oldish/hide.md': true };
    settings.previewExcludedFiles = { 'Old/a.md': true };
    settings.sectionOrders = {
        'folder:Old/Old/Sub': ['x'],
        'folder:/Old': ['y'],
        'folder:/Oldish': ['keep'],
        'tag:Old/tag:Old': ['z'],
    };
    settings.sectionManualFolds = { 'folder:Old/Old/Sub': { x: true } };
    settings.spaceSectionPrefs = { 'folder:Old': {}, 'tag:Old': {} };
    settings.sectionFoldDefaults = { 'folder:Old': true, 'tag:Old': true };

    assert.equal(removePathPreferences(settings, ['Old'], 'Old', true), true);
    assert.equal(settings.customIcons.Old, undefined);
    assert.equal(settings.customIcons['Old/Sub'], undefined);
    assert.equal(settings.customIcons['folder:Old'], undefined);
    assert.equal(settings.customIcons['folder:Old/Sub'], undefined);
    assert.equal(settings.customIcons['tag:Old'], 'e');
    assert.equal(settings.hiddenItems['Old/hide.md'], undefined);
    assert.equal(settings.hiddenItems['Oldish/hide.md'], true);
    assert.equal(settings.previewExcludedFiles['Old/a.md'], undefined);
    assert.equal(settings.sectionOrders['folder:Old/Old/Sub'], undefined);
    assert.equal(settings.sectionOrders['folder:/Old'], undefined);
    assert.deepEqual(settings.sectionOrders['folder:/Oldish'], ['keep']);
    assert.deepEqual(settings.sectionOrders['tag:Old/tag:Old'], ['z']);
    assert.equal(settings.sectionManualFolds['folder:Old/Old/Sub'], undefined);
    assert.equal(settings.spaceSectionPrefs['folder:Old'], undefined);
    assert.equal(settings.spaceSectionPrefs['tag:Old'] !== undefined, true);
    assert.equal(settings.sectionFoldDefaults['folder:Old'], undefined);
    assert.equal(settings.sectionFoldDefaults['tag:Old'], true);
});

test('file deletion removes exact keys only', () => {
    const settings = makeSettings();
    settings.customIcons = { 'a.md': 'a', 'a.md.bak': 'b' };
    settings.hiddenItems = { 'a.md': true };
    settings.previewExcludedFiles = { 'a.md': true };
    assert.equal(removePathPreferences(settings, [], 'a.md', false), true);
    assert.equal(settings.customIcons['a.md'], undefined);
    assert.equal(settings.customIcons['a.md.bak'], 'b');
    assert.equal(settings.hiddenItems['a.md'], undefined);
    assert.equal(settings.previewExcludedFiles['a.md'], undefined);
});
