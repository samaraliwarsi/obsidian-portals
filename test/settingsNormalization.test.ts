import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { SpacesSettings } from '../src/settings';
import { normalizeSettings } from '../src/utils/settingsNormalization';

function defaults(): SpacesSettings {
    return {
        spaces: [],
        openFolders: [],
        selectedSpace: null,
        replaceFileExplorer: false,
        pinVaultRoot: false,
        filePaneColorStyle: 'none',
        tabColorEnabled: true,
        portalsTabColorsToSummaries: true,
        sortBy: 'name',
        sortOrder: 'asc',
        tabNameDisplay: 'activeOnly',
        lastExpandedHeight: 200,
        secondaryPanelCollapsed: false,
        sidePanelEnabled: true,
        recentFilesList: [],
        splitViewTabs: ['recent', 'journal'],
        activeSplitTab: 'recent',
        showContextNotesInTree: false,
        enableContextNotes: true,
        tagNotesFolderPath: '_Tag Notes',
        previousTagNotesFolderPath: '_Tag Notes',
        floatingButtonsCollapsed: false,
        expandedGroups: {},
        disableSidePanelOnMobile: false,
        enableFileExtensionNonMD: true,
        contextNoteHighlightStyle: 'icon',
        compactTree: false,
        boldFolderNames: false,
        treeStyle: 'default',
        journalFolderPath: '',
        journalDateFormat: 'DD-MM-YYYY',
        journalQuoteIndicator: 'none',
        markedJournalNotes: [],
        quoteDelimiter: '==',
        customIcons: {},
        expandedTagHierarchy: {},
        customColors: {},
        tagColors: {},
        contextNoteIconClick: false,
        contextNoteFollowActive: 'off',
        hiddenItems: {},
        portalStacks: [],
        tabBarOrder: [],
        hideStackNames: false,
        showStackCount: 'never',
        stackIconAccent: false,
        stackAutoCollapse: false,
        showCurrentPropertyValue: false,
        hideFilteredCount: false,
        clinicState: {
            filters: [],
            clinicSortBy: 'name',
            clinicSortorder: 'asc',
            savedViews: {},
            groupBy: '',
            controlsOpen: true,
            groupStates: {},
        },
        compactTabs: false,
        quickAddIcon: 'desktop-only',
        customTreeOrder: {},
        tabIconPosition: 'right',
        stackIconPosition: 'left',
        showFilePreview: false,
        previewExcludedFiles: {},
        showFileInfoBar: false,
        enableSections: false,
        sectionCriterion: 'extension',
        sectionPropertyName: '',
        sectionOrders: {},
        sectionManualFolds: {},
        sectionFoldDefaults: {},
        spaceSectionPrefs: {},
        userPalette: ['#000000'],
        previousSelectedSpace: null,
        showQuickTabNumbersOnTabs: false,
        showTreeItemToolTips: false,
        journalDefaultCurrentMode: 'random',
        iconLibrary: 'phosphor',
        iconFavorites: [],
        enableAutoBackup: false,
        backupFolderPath: '',
        alternateSideTabs: ['recent'],
        alternateActiveTab: 'recent',
        registerPortalsInCmdPalette: true,
        reminderProperty: 'remind_at',
        previousReminderProperty: '',
        reminderShowOverdue: true,
        reminderOrder: 'overdue-first',
        reminderTabNotification: true,
        reminderTreeIndicator: 'dynamic',
        reminderSectionStates: { overdue: true, today: true, upcoming: true, later: true },
        reminderStartupNotification: 'none',
        autoCollapseTree: false,
        dateDisplayFormat: 'YYYY-MM-DD',
        appearanceRules: [],
        showTaskProgress: 'off',
    };
}

test('normalizeSettings deep-clones defaults and fills missing nested keys', () => {
    const base = defaults();
    const result = normalizeSettings({}, base);
    assert.deepEqual(result, base);
    result.customIcons.x = 'icon';
    result.clinicState.groupStates.overdue = false;
    assert.deepEqual(base.customIcons, {});
    assert.deepEqual(base.clinicState.groupStates, {});
    assert.deepEqual(result.reminderSectionStates, { overdue: true, today: true, upcoming: true, later: true });

    const partial = normalizeSettings({ reminderSectionStates: { overdue: false } }, base);
    assert.equal(partial.reminderSectionStates.overdue, false);
    assert.equal(partial.reminderSectionStates.today, true);
});

test('normalizeSettings rejects wrong types and enum values', () => {
    const result = normalizeSettings({
        treeStyle: 'not-a-theme',
        showFilePreview: 'yes',
        sortBy: 'bogus',
        lastExpandedHeight: '150',
        unknownKey: true,
        activeSplitTab: 'bogus',
        splitViewTabs: ['recent', 'bogus', 'recent'],
    }, defaults());
    assert.equal(result.treeStyle, 'default');
    assert.equal(result.showFilePreview, false);
    assert.equal(result.sortBy, 'name');
    assert.equal(result.lastExpandedHeight, 200);
    assert.equal(Object.prototype.hasOwnProperty.call(result, 'unknownKey'), false);
    assert.equal(result.activeSplitTab, 'recent');
    assert.deepEqual(result.splitViewTabs, ['recent']);
});

test('normalizeSettings normalizes spaces, stacks, rules and filters', () => {
    const result = normalizeSettings({
        spaces: [
            { path: 'Folder', type: 'folder', icon: 'x', color: 'red', groupTags: ['a', 1], quickTabNumber: 3 },
            { path: 'Tag', type: 'tag' },
            { path: '', type: 'folder' },
            { path: 'Bad', type: 'other' },
        ],
        portalStacks: [{ id: 's1', name: 'Stack' }, { id: '', name: 'bad' }],
        appearanceRules: [
            { id: 'r1', property: 'status', value: 'open', icon: 'file', color: '#fff', fileValues: ['a', 2] },
            { id: '', property: 'status' },
        ],
    }, defaults());
    assert.equal(result.spaces.length, 2);
    assert.deepEqual(result.spaces[0]!.groupTags, ['a']);
    assert.equal(result.spaces[0]!.quickTabNumber, 3);
    assert.equal(result.spaces[1]!.icon, 'tag');
    assert.equal(result.spaces[1]!.color, 'transparent');
    assert.equal(result.portalStacks.length, 1);
    assert.equal(result.portalStacks[0]!.color, 'transparent');
    assert.equal(result.appearanceRules.length, 1);
    assert.deepEqual(result.appearanceRules[0]!.fileValues, ['a']);
});

test('normalizeSettings migrates the legacy single-filter clinic shape', () => {
    const result = normalizeSettings({
        clinicState: {
            selectedProperty: 'status',
            selectedValue: 'open',
            clinicSortBy: 'modified',
            clinicSortorder: 'desc',
        },
    }, defaults());
    assert.deepEqual(result.clinicState.filters, [{ property: 'status', value: 'open' }]);
    assert.equal(result.clinicState.clinicSortBy, 'modified');
    assert.equal(result.clinicState.clinicSortorder, 'desc');
    assert.equal(result.clinicState.controlsOpen, true);
    assert.deepEqual(result.clinicState.groupStates, {});
});

test('normalizeSettings filters record values and preserves valid entries', () => {
    const result = normalizeSettings({
        customIcons: { good: 'file', bad: 3 },
        hiddenItems: { good: true, bad: 'yes' },
        customTreeOrder: { good: 2, bad: 'x' },
        sectionOrders: { good: ['a', 2], bad: 'no' },
        sectionManualFolds: { good: { folded: true, bad: 1 }, bad: 'no' },
        expandedGroups: { group: ['a', false] },
        spaceSectionPrefs: { key: { criterion: 'property', propertyName: 'status', bad: 1 } },
        userPalette: [],
    }, defaults());
    assert.deepEqual(result.customIcons, { good: 'file' });
    assert.deepEqual(result.hiddenItems, { good: true });
    assert.deepEqual(result.customTreeOrder, { good: 2 });
    assert.deepEqual(result.sectionOrders, { good: ['a'] });
    assert.deepEqual(result.sectionManualFolds, { good: { folded: true } });
    assert.deepEqual(result.expandedGroups, { group: ['a'] });
    assert.deepEqual(result.spaceSectionPrefs, { key: { criterion: 'property', propertyName: 'status' } });
    assert.deepEqual(result.userPalette, ['#000000']);
});
