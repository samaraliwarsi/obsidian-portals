import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SectionRenderer, countSectionFoldPreferences, filterVisibleSections, isSectionFolded, type Section } from '../src/utils/sectionsRenderer';

type AnyRecord = Record<string, unknown>;

const buildSections = (app: AnyRecord, plugin: AnyRecord, files: unknown[]): Section[] =>
    (SectionRenderer as unknown as {
        buildSections(app: unknown, plugin: unknown, files: unknown[]): Section[];
    }).buildSections.call(SectionRenderer, app, plugin, files);

function file(path: string, extension: string, ctime = 0, mtime = 0) {
    const name = path.split('/').pop() ?? path;
    return { path, name, extension, stat: { ctime, mtime, size: 0 } } as never;
}

function makePlugin(overrides: AnyRecord = {}) {
    return {
        settings: {
            selectedSpace: null,
            spaceSectionPrefs: {},
            sectionCriterion: 'extension',
            sectionPropertyName: '',
            sortBy: 'name',
            sortOrder: 'asc',
            hiddenItems: {},
            enableSections: true,
            ...overrides,
        },
    } as AnyRecord;
}

function makeApp(frontmatterByPath: Record<string, AnyRecord | undefined>) {
    return {
        metadataCache: {
            getFileCache: (f: { path: string }) => ({
                frontmatter: frontmatterByPath[f.path],
            }),
        },
    } as AnyRecord;
}

test('groups by extension with readable labels', () => {
    const files = [file('a.md', 'md'), file('b.json', 'json'), file('c.md', 'md')];
    const sections = buildSections(makeApp({}), makePlugin(), files);
    assert.deepEqual(sections.map(s => s.key), ['md', 'json']);
    assert.deepEqual(sections.map(s => s.label), ['.md (Markdown)', '.JSON']);
    assert.deepEqual(sections[0]!.files.map(f => (f as { name: string }).name), ['a.md', 'c.md']);
});

test('per-space preferences override the global criterion', () => {
    const files = [file('a.md', 'md'), file('b.md', 'md')];
    const plugin = makePlugin({
        selectedSpace: { path: 'Notes', type: 'folder' },
        spaceSectionPrefs: { 'folder:Notes': { criterion: 'property', propertyName: 'Status' } },
    });
    const app = makeApp({ 'a.md': { Status: 'done' }, 'b.md': { Status: 'todo' } });
    const sections = buildSections(app, plugin, files);
    assert.deepEqual(sections.map(s => s.key).sort(), ['done', 'todo']);
});

test('property sections label missing values as No value', () => {
    const files = [file('a.md', 'md'), file('b.md', 'md'), file('c.md', 'md')];
    const plugin = makePlugin({ sectionCriterion: 'property', sectionPropertyName: 'Status' });
    const app = makeApp({ 'a.md': { Status: 'done' }, 'b.md': { Status: 'done' } });
    const sections = buildSections(app, plugin, files);
    const none = sections.find(s => s.key === 'none');
    assert.ok(none);
    assert.equal(none!.label, 'No value');
    assert.equal(none!.files.length, 1);
});

test('array property values join into one section key', () => {
    const files = [file('a.md', 'md')];
    const plugin = makePlugin({ sectionCriterion: 'property', sectionPropertyName: 'Tags' });
    const app = makeApp({ 'a.md': { Tags: ['x', 'y'] } });
    const sections = buildSections(app, plugin, files);
    assert.deepEqual(sections.map(s => s.key), ['x, y']);
});

test('files inside a section respect the sort setting', () => {
    const files = [file('b.md', 'md'), file('a.md', 'md')];
    const asc = buildSections(makeApp({}), makePlugin(), files);
    assert.deepEqual(asc[0]!.files.map(f => (f as { name: string }).name), ['a.md', 'b.md']);
    const desc = buildSections(makeApp({}), makePlugin({ sortOrder: 'desc' }), files);
    assert.deepEqual(desc[0]!.files.map(f => (f as { name: string }).name), ['b.md', 'a.md']);
});

test('unknown criterion produces no sections', () => {
    const sections = buildSections(makeApp({}), makePlugin({ sectionCriterion: 'nonsense' }), [file('a.md', 'md')]);
    assert.deepEqual(sections, []);
});

test('sections whose files are all hidden are dropped', () => {
    const sections: Section[] = [
        { key: 'a', label: 'A', files: [file('a.md', 'md')] },
        { key: 'b', label: 'B', files: [file('b.md', 'md'), file('c.md', 'md')] },
    ];
    const kept = filterVisibleSections(sections, { 'a.md': true, 'b.md': true });
    assert.deepEqual(kept.map(s => s.key), ['b']);
});

test('renderSections bails when disabled or when nothing would split', () => {
    const disabled = makePlugin({ enableSections: false });
    assert.equal(SectionRenderer.renderSections(makeApp({}) as never, disabled as never, {} as never, [file('a.md', 'md')], '', {} as never, new Set()), false);

    const single = makePlugin();
    (single.settings as AnyRecord).hiddenItems = {};
    const target = { fileSectionCache: new Map<string, string>() };
    const plugin = { settings: single.settings, fileSectionCache: target.fileSectionCache };
    const result = SectionRenderer.renderSections(makeApp({}) as never, plugin as never, {} as never, [file('a.md', 'md')], '', {} as never, new Set());
    assert.equal(result, false, 'one section means no grouping');
    assert.equal(target.fileSectionCache.get('a.md'), 'md');
});
test('manual folds beat the portal default, which beats expanded', () => {
    const plugin = {
        settings: {
            sectionManualFolds: { order: { done: false } },
            sectionFoldDefaults: { 'folder:a': true },
        },
    };
    assert.equal(isSectionFolded(plugin as never, 'folder:a', 'order', 'done'), false, 'manual open wins');
    assert.equal(isSectionFolded(plugin as never, 'folder:a', 'order', 'other'), true, 'portal default folds');
    assert.equal(isSectionFolded({ settings: { sectionManualFolds: {}, sectionFoldDefaults: {} } } as never, 'folder:a', 'order', 'other'), false, 'expanded by default');
});
test('fold preference count sums every manual fold', () => {
    const plugin = { settings: { sectionManualFolds: { a: { x: true, y: false }, b: { z: true } } } };
    assert.equal(countSectionFoldPreferences(plugin as never), 3);
    assert.equal(countSectionFoldPreferences({ settings: { sectionManualFolds: {} } } as never), 0);
});
