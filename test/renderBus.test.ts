import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TFile } from 'obsidian';
import { RenderBus } from '../src/pipeline/renderBus';

// The bus arms window timers; node has no window object.
(globalThis as unknown as { window: unknown }).window = {
    setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms),
    clearTimeout: (id: number) => clearTimeout(id as unknown as NodeJS.Timeout),
    requestAnimationFrame: (cb: () => void) => setTimeout(cb, 0),
};

interface Harness {
    bus: RenderBus;
    calls: { tree: number; all: number; scroll: number; patches: number; patchedFiles: string[]; panels: string[]; alt: string[] };
    busy: { value: boolean };
}

function harness(): Harness {
    const calls = { tree: 0, all: 0, scroll: 0, patches: 0, patchedFiles: [] as string[], panels: [] as string[], alt: [] as string[] };
    const busy = { value: false };
    const view = {
        isBusy: () => busy.value,
        saveTreeScroll: () => { calls.scroll++; },
        render: (mode: string) => { if (mode === 'tree') calls.tree++; else calls.all++; },
        refreshFileAppearances: () => { calls.patches++; },
        updateFileElement: (file: TFile) => { calls.patches++; calls.patchedFiles.push(file.path); },
    };
    const plugin = {
        app: {
            vault: {
                getAbstractFileByPath: (path: string) => {
                    const file = new TFile();
                    file.path = path;
                    return file;
                },
            },
        },
        getPortalsViews: () => [view],
        isAnyViewBusy: () => busy.value,
        rebuildAltSidePanels: () => {},
        refreshSidePortal: (id: string) => { calls.panels.push(id); },
        refreshAltRightPanelContent: (id: string) => { calls.alt.push(id); },
        refreshFolderLists: () => {},
    };
    return { bus: new RenderBus(plugin as never), calls, busy };
}

test('repeated invalidations for one intent collapse into one render', () => {
    const { bus, calls } = harness();
    for (let i = 0; i < 13; i++) bus.invalidate('tree:structure', { afterMs: 0 });
    bus.flush();
    assert.equal(calls.tree, 1, 'one tree render for 13 requests');
    assert.equal(calls.all, 0);
});

test('scroll is saved once by default, not at all when skipped', () => {
    const first = harness();
    first.bus.invalidate('tree:structure', { afterMs: 0 });
    first.bus.flush();
    assert.equal(first.calls.scroll, 1);

    const second = harness();
    second.bus.invalidate('tree:structure', { afterMs: 0, skipScrollSave: true });
    second.bus.flush();
    assert.equal(second.calls.scroll, 0);
});

test('different intents do not collapse into each other', () => {
    const { bus, calls } = harness();
    bus.invalidate('tree:structure', { afterMs: 0 });
    bus.invalidate('tree:appearance', { afterMs: 0 });
    bus.flush();
    assert.equal(calls.tree, 1);
    assert.equal(calls.patches, 1);
});

test('panel intents are queued per tab', () => {
    const { bus, calls } = harness();
    bus.invalidate('panel', { tabId: 'journal', afterMs: 0 });
    bus.invalidate('panel', { tabId: 'properties', afterMs: 0 });
    bus.flush();
    assert.deepEqual([...calls.panels].sort(), ['journal', 'properties']);
    assert.deepEqual([...calls.alt].sort(), ['journal', 'properties']);
});

test('the same panel twice this batch renders once', () => {
    const { bus, calls } = harness();
    bus.invalidate('panel', { tabId: 'journal', afterMs: 0 });
    bus.invalidate('panel', { tabId: 'journal', afterMs: 0 });
    bus.flush();
    assert.deepEqual(calls.panels, ['journal']);
});

test('work is deferred while a view is busy and runs afterwards', () => {
    const { bus, calls, busy } = harness();
    busy.value = true;
    bus.invalidate('tree:structure', { afterMs: 0 });
    bus.flush();
    assert.equal(calls.tree, 0, 'nothing rendered while busy');

    busy.value = false;
    bus.flush();
    assert.equal(calls.tree, 1, 'runs once the view is free');
});

test('idle resolves immediately when nothing is queued', async () => {
    const { bus } = harness();
    await bus.idle();
});

test('idle waits for a deferred entry to run', async () => {
    const { bus, calls } = harness();
    bus.invalidate('tree:structure', { afterMs: 20 });
    await bus.idle();
    assert.equal(calls.tree, 1);
});

test('cancel drops queued work', () => {
    const { bus, calls } = harness();
    bus.invalidate('all', { afterMs: 0 });
    bus.cancel();
    bus.flush();
    assert.equal(calls.all, 0);
});
test('a slow intent does not hold back a fast one', () => {
    const { bus, calls } = harness();
    bus.invalidate('tree:appearance', { afterMs: 0 });
    bus.invalidate('panel', { tabId: 'journal', afterMs: 10000 });
    bus.flush();
    assert.equal(calls.patches, 1, 'appearance ran');
    assert.deepEqual(calls.panels, [], 'panel still queued');
    bus.cancel();
});

test('a later afterMs pushes the merged deadline out', () => {
    const { bus, calls } = harness();
    bus.invalidate('tree:structure', { afterMs: 0 });
    bus.invalidate('tree:structure', { afterMs: 10000 });
    bus.flush();
    assert.equal(calls.tree, 0, 'not due yet');
    bus.cancel();
});

test('reason and tabId do not create extra queue entries', () => {
    const { bus, calls } = harness();
    bus.invalidate('panel', { tabId: 'journal', reason: 'first', afterMs: 0 });
    bus.invalidate('panel', { tabId: 'journal', reason: 'second', afterMs: 0 });
    bus.flush();
    assert.deepEqual(calls.panels, ['journal']);
});

test('tree:appearance unions batched file lists instead of overwriting', () => {
    const { bus, calls } = harness();
    bus.invalidate('tree:appearance', { files: ['a.md'], afterMs: 0 });
    bus.invalidate('tree:appearance', { files: ['b.md'], afterMs: 0 });
    bus.invalidate('tree:appearance', { files: ['a.md', 'c.md'], afterMs: 0 });
    bus.flush();
    assert.deepEqual(calls.patchedFiles, ['a.md', 'b.md', 'c.md']);
});

test('tree:appearance preserves full-tree refresh when mixed with file-scoped invalidations', () => {
    const { bus, calls } = harness();
    bus.invalidate('tree:appearance', { afterMs: 0 });
    bus.invalidate('tree:appearance', { files: ['a.md'], afterMs: 0 });
    bus.flush();
    assert.equal(calls.patches, 1);
    assert.deepEqual(calls.patchedFiles, []);
});
