// Dev-only scenario runner for the render pipeline.
//
// It runs inside Obsidian, drives the same entry points the UI uses, and asserts
// on the recorder instead of on pixels. It refuses to touch anything unless the
// current vault contains PORTALS-HARNESS-VAULT, so it can never run against a
// real vault by accident.
//
// Enable once per vault from the developer console:
//     localStorage.setItem('portals-harness', '1')  // then reload the plugin
// Disable: localStorage.removeItem('portals-harness')

import { Notice, Platform, TFolder } from 'obsidian';
import type PortalsPlugin from '../src/main';
import type { PortalsView } from '../src/view';
import { getProbeHandle, type HarnessReport } from '../src/pipeline/probe';

const HARNESS_FLAG = 'portals-harness';
const MARKER = 'PORTALS-HARNESS-VAULT';
const MANY = 'folder-b/many';
const MANY_RENAMED = 'folder-b/many-renamed';

interface Scenario {
    id: string;
    title: string;
    setup?(plugin: PortalsPlugin, view: PortalsView): Promise<void>;
    run(plugin: PortalsPlugin, view: PortalsView): Promise<void>;
    cleanup?(plugin: PortalsPlugin, view: PortalsView): Promise<void>;
    expect(report: HarnessReport[], events: unknown[]): string[];
}

function count(report: HarnessReport[], intent: string): number {
    return report.find(entry => entry.intent === intent)?.count ?? 0;
}

function total(report: HarnessReport[]): number {
    return report.reduce((sum, entry) => sum + entry.count, 0);
}

// --- shared helpers -------------------------------------------------------

function ensureSpace(plugin: PortalsPlugin, path: string, type: 'folder' | 'tag'): void {
    if (plugin.settings.spaces.some(space => space.type === type && space.path === path)) return;
    plugin.settings.spaces.push({ path, type, icon: type === 'folder' ? 'folder' : 'tag', color: 'transparent' });
    if (!plugin.settings.tabBarOrder.includes(`${type}:${path}`)) {
        plugin.settings.tabBarOrder.push(`${type}:${path}`);
    }
}

async function selectAndMount(plugin: PortalsPlugin, view: PortalsView, path: string, type: 'folder' | 'tag' = 'folder'): Promise<void> {
    plugin.settings.selectedSpace = { path, type };
    view.render('all');
}

function flush(plugin: PortalsPlugin): Promise<void> {
    plugin.renderBus.flush();
    return plugin.renderBus.idle();
}

function waitForMetadataIdle(plugin: PortalsPlugin): Promise<void> {
    return new Promise(resolve => {
        let settled = false;
        let timer: number | null = null;
        let ref: ReturnType<typeof plugin.app.metadataCache.on> | null = null;
        const finish = () => {
            if (settled) return;
            settled = true;
            if (timer !== null) window.clearTimeout(timer);
            if (ref) plugin.app.metadataCache.offref(ref);
            resolve();
        };
        ref = plugin.app.metadataCache.on('resolved', finish);
        // File changes can finish before metadataCache emits resolved (for
        // example a no-op rename). Bound the wait so the harness cannot hang.
        timer = window.setTimeout(finish, 500);
    });
}

// --- scenarios ------------------------------------------------------------

const scenarios: Scenario[] = [
    {
        id: 'S1',
        title: 'tree-only render',
        run: async (_plugin, view) => { view.render('tree'); },
        expect: report => {
            const failures: string[] = [];
            if (count(report, 'view:tree') !== 1) failures.push(`view:tree was ${count(report, 'view:tree')}, expected 1`);
            if (count(report, 'view:all') !== 0) failures.push(`view:all was ${count(report, 'view:all')}, expected 0`);
            return failures;
        },
    },
    {
        id: 'S2',
        title: 'switch portal renders the tree once',
        setup: async plugin => {
            ensureSpace(plugin, 'folder-a', 'folder');
            ensureSpace(plugin, 'folder-b', 'folder');
            await selectAndMount(plugin, plugin.getPortalsViews()[0]!, 'folder-a');
        },
        run: async plugin => {
            plugin.settings.selectedSpace = { path: 'folder-b', type: 'folder' };
            plugin.renderBus.invalidate('tree:structure', { skipScrollSave: true, reason: 'harness portal switch' });
            await flush(plugin);
        },
        expect: report => {
            const failures: string[] = [];
            if (count(report, 'view:tree') !== 1) failures.push(`view:tree was ${count(report, 'view:tree')}, expected 1`);
            if (count(report, 'view:all') !== 0) failures.push(`view:all was ${count(report, 'view:all')}, expected 0`);
            return failures;
        },
    },
    {
        id: 'S3',
        title: 'renaming a folder with 13 descendants does not cascade',
        setup: async (plugin, view) => {
            ensureSpace(plugin, 'folder-b', 'folder');
            await selectAndMount(plugin, view, 'folder-b');
            // A previous aborted run may have left the folder renamed.
            const renamed = plugin.app.vault.getAbstractFileByPath(MANY_RENAMED);
            if (renamed instanceof TFolder) {
                await plugin.app.fileManager.renameFile(renamed, MANY);
                view.render('all');
            }
        },
        run: async plugin => {
            const folder = plugin.app.vault.getAbstractFileByPath(MANY);
            if (!(folder instanceof TFolder)) throw new Error(`${MANY} missing`);
            await plugin.app.fileManager.renameFile(folder, MANY_RENAMED);
            await plugin.renderBus.idle();
        },
        cleanup: async plugin => {
            const renamed = plugin.app.vault.getAbstractFileByPath(MANY_RENAMED);
            if (renamed instanceof TFolder) await plugin.app.fileManager.renameFile(renamed, MANY);
        },
        expect: report => {
            const failures: string[] = [];
            const clinic = count(report, 'panel:clinic');
            if (clinic > 1) failures.push(`panel:clinic rendered ${clinic}× for one rename (cascade)`);
            const requests = count(report, 'intent:tree:structure');
            if (requests > 2) failures.push(`rename fired ${requests} tree requests; expected 1–2`);
            if (count(report, 'view:all') !== 0) failures.push(`view:all was ${count(report, 'view:all')}, expected 0`);
            return failures;
        },
    },
    {
        id: 'S4',
        title: 'folder colour change patches in place',
        setup: async (plugin, view) => {
            ensureSpace(plugin, 'folder-a', 'folder');
            await selectAndMount(plugin, view, 'folder-a');
        },
        run: async (plugin, view) => {
            plugin.settings.customColors['folder-a'] = '#ff0000';
            try {
                if (!view.updateSummaryElement({ path: 'folder-a' })) {
                    throw new Error('folder-a row not mounted: the patch never ran');
                }
            } finally {
                delete plugin.settings.customColors['folder-a'];
                view.updateSummaryElement({ path: 'folder-a' });
            }
        },
        expect: report => total(report) === 0 ? [] : [`expected no render events, saw ${total(report)}`],
    },
    {
        id: 'S7',
        title: 'hiding an item rebuilds the tree once',
        setup: async (plugin, view) => {
            ensureSpace(plugin, 'folder-a', 'folder');
            delete plugin.settings.hiddenItems['folder-a/two.md'];
            await selectAndMount(plugin, view, 'folder-a');
        },
        run: async (_plugin, view) => {
            await view.hideItem('folder-a/two.md', true);
        },
        cleanup: async plugin => {
            delete plugin.settings.hiddenItems['folder-a/two.md'];
            await plugin.saveSettings('tree:structure', { reason: 'harness cleanup' });
        },
        expect: report => {
            const failures: string[] = [];
            if (count(report, 'view:tree') !== 1) failures.push(`view:tree was ${count(report, 'view:tree')}, expected 1`);
            if (count(report, 'view:all') !== 0) failures.push(`view:all was ${count(report, 'view:all')}, expected 0`);
            return failures;
        },
    },
    {
        id: 'S8',
        title: 'adding a note renders the tree once',
        setup: async (plugin, view) => {
            ensureSpace(plugin, 'folder-a', 'folder');
            const leftover = plugin.app.vault.getAbstractFileByPath('folder-a/harness-note.md');
            if (leftover) await plugin.app.fileManager.trashFile(leftover);
            await selectAndMount(plugin, view, 'folder-a');
        },
        run: async plugin => {
            await plugin.app.vault.create('folder-a/harness-note.md', '# harness');
            await plugin.renderBus.idle();
        },
        cleanup: async plugin => {
            const created = plugin.app.vault.getAbstractFileByPath('folder-a/harness-note.md');
            if (created) await plugin.app.fileManager.trashFile(created);
        },
        expect: report => {
            const failures: string[] = [];
            if (count(report, 'view:tree') !== 1) failures.push(`view:tree was ${count(report, 'view:tree')}, expected 1`);
            if (count(report, 'view:all') !== 0) failures.push(`view:all was ${count(report, 'view:all')}, expected 0`);
            return failures;
        },
    },
    {
        id: 'S6',
        title: '100-note tag portal renders the tree once',
        setup: async (plugin, view) => {
            ensureSpace(plugin, 'perf', 'tag');
            if (!plugin.app.vault.getAbstractFileByPath('generated/many/note-001.md')) {
                throw new Error('generated corpus missing: run npm run harness:install');
            }
            await selectAndMount(plugin, view, 'folder-a', 'folder');
        },
        run: async plugin => {
            plugin.settings.selectedSpace = { path: 'perf', type: 'tag' };
            plugin.renderBus.invalidate('tree:structure', { skipScrollSave: true, reason: 'harness perf switch' });
            await flush(plugin);
        },
        expect: report => {
            const failures: string[] = [];
            if (count(report, 'view:tree') !== 1) failures.push(`view:tree was ${count(report, 'view:tree')}, expected 1`);
            if (count(report, 'view:all') !== 0) failures.push(`view:all was ${count(report, 'view:all')}, expected 0`);
            return failures;
        },
    },
    {
        id: 'S9',
        title: 'moving a file renders the tree once',
        setup: async (plugin, view) => {
            ensureSpace(plugin, 'folder-a', 'folder');
            ensureSpace(plugin, 'folder-b', 'folder');
            // Restore the fixture if a previous run died mid-move.
            const stray = plugin.app.vault.getAbstractFileByPath('folder-b/two.md');
            if (stray) await plugin.app.vault.rename(stray, 'folder-a/two.md');
            await selectAndMount(plugin, view, 'folder-a');
        },
        run: async plugin => {
            const file = plugin.app.vault.getAbstractFileByPath('folder-a/two.md');
            if (!file) throw new Error('folder-a/two.md missing');
            await plugin.app.vault.rename(file, 'folder-b/two.md');
            await plugin.renderBus.idle();
        },
        cleanup: async plugin => {
            const moved = plugin.app.vault.getAbstractFileByPath('folder-b/two.md');
            if (moved) await plugin.app.vault.rename(moved, 'folder-a/two.md');
        },
        expect: report => {
            const failures: string[] = [];
            if (count(report, 'view:tree') !== 1) failures.push(`view:tree was ${count(report, 'view:tree')}, expected 1`);
            if (count(report, 'view:all') !== 0) failures.push(`view:all was ${count(report, 'view:all')}, expected 0`);
            return failures;
        },
    },
    {
        id: 'S10',
        title: 'renaming a non-markdown file refreshes the tree',
        setup: async (plugin, view) => {
            ensureSpace(plugin, 'folder-a', 'folder');
            for (const path of ['folder-a/harness.png', 'folder-a/harness-renamed.png']) {
                const leftover = plugin.app.vault.getAbstractFileByPath(path);
                if (leftover) await plugin.app.fileManager.trashFile(leftover);
            }
            await plugin.app.vault.createBinary('folder-a/harness.png', new Uint8Array([137, 80, 78, 71]).buffer);
            await selectAndMount(plugin, view, 'folder-a');
        },
        run: async plugin => {
            const image = plugin.app.vault.getAbstractFileByPath('folder-a/harness.png');
            if (!image) throw new Error('folder-a/harness.png missing');
            await plugin.app.vault.rename(image, 'folder-a/harness-renamed.png');
            await plugin.renderBus.idle();
        },
        cleanup: async plugin => {
            for (const path of ['folder-a/harness.png', 'folder-a/harness-renamed.png']) {
                const leftover = plugin.app.vault.getAbstractFileByPath(path);
                if (leftover) await plugin.app.fileManager.trashFile(leftover);
            }
        },
        expect: report => {
            const failures: string[] = [];
            if (count(report, 'view:tree') !== 1) failures.push(`view:tree was ${count(report, 'view:tree')}, expected 1`);
            if (count(report, 'view:all') !== 0) failures.push(`view:all was ${count(report, 'view:all')}, expected 0`);
            return failures;
        },
    },
    {
        id: 'S11',
        title: 'moving a folder and a file together moves both',
        setup: async (plugin, view) => {
            ensureSpace(plugin, 'folder-a', 'folder');
            ensureSpace(plugin, 'folder-b', 'folder');
            for (const path of ['folder-a/harness-src', 'folder-b/harness-src']) {
                try { await plugin.app.vault.adapter.rmdir(path, true); } catch { /* absent */ }
            }
            for (const path of ['folder-a/harness-file.md', 'folder-b/harness-file.md']) {
                const leftover = plugin.app.vault.getAbstractFileByPath(path);
                if (leftover) await plugin.app.fileManager.trashFile(leftover);
            }
            await plugin.app.vault.createFolder('folder-b/harness-src');
            await plugin.app.vault.create('folder-b/harness-src/inside.md', '# inside');
            await plugin.app.vault.createFolder('folder-b/harness-src/inner');
            await plugin.app.vault.create('folder-b/harness-src/inner/deep.md', '# deep');
            await plugin.app.vault.create('folder-b/harness-file.md', '# file');
            await selectAndMount(plugin, view, 'folder-b');
        },
        run: async (plugin, view) => {
            const target = plugin.app.vault.getAbstractFileByPath('folder-a');
            if (!(target instanceof TFolder)) throw new Error('folder-a missing');
            const { PortalsActions } = await import('../src/utils/portalsActions');
            const moved = await PortalsActions.movePathsToFolder(
                plugin.app,
                plugin,
                view,
                ['folder-b/harness-src', 'folder-b/harness-src/inside.md', 'folder-b/harness-file.md'],
                target,
            );
            if (moved !== 2) throw new Error(`moved ${moved}, expected 2 (folder + file)`);
            if (!plugin.app.vault.getAbstractFileByPath('folder-a/harness-src/inner/deep.md')) {
                throw new Error('folder contents did not move');
            }
            await plugin.renderBus.idle();
        },
        cleanup: async plugin => {
            for (const path of ['folder-a/harness-src', 'folder-b/harness-src']) {
                try { await plugin.app.vault.adapter.rmdir(path, true); } catch { /* absent */ }
            }
            for (const path of ['folder-a/harness-file.md', 'folder-b/harness-file.md']) {
                const leftover = plugin.app.vault.getAbstractFileByPath(path);
                if (leftover) await plugin.app.fileManager.trashFile(leftover);
            }
        },
        expect: report => {
            const failures: string[] = [];
            if (count(report, 'view:tree') < 1) failures.push('no tree render after a mixed move');
            if (count(report, 'view:all') !== 0) failures.push(`view:all was ${count(report, 'view:all')}, expected 0`);
            return failures;
        },
    },
    {
        id: 'S5',
        title: 'chrome setting does not rebuild the view',
        run: async plugin => { await plugin.saveSettings('chrome', { reason: 'harness' }); },
        expect: report => {
            const failures: string[] = [];
            if (count(report, 'view:all') !== 0) failures.push(`view:all was ${count(report, 'view:all')}, expected 0`);
            if (count(report, 'intent:chrome') < 1) failures.push('no intent:chrome was recorded');
            if (count(report, 'panel:content') !== 0) failures.push(`panel:content was ${count(report, 'panel:content')}, expected 0`);
            return failures;
        },
    },
];

export function harnessEnabled(): boolean {
    try {
        return activeDocument.defaultView?.localStorage?.getItem(HARNESS_FLAG) === '1';
    } catch {
        return false;
    }
}

export function registerHarness(plugin: PortalsPlugin): void {
    if (!harnessEnabled()) return;
    plugin.addCommand({
        id: 'run-render-harness',
        name: 'Run render harness',
        callback: () => { void runHarness(plugin); },
    });
}

export async function runHarness(plugin: PortalsPlugin): Promise<void> {
    if (Platform.isMobile) {
        new Notice('Render harness is desktop only.');
        return;
    }
    const view = plugin.getPortalsViews()[0];
    if (!view) {
        new Notice('Open a Portals view before running the harness.');
        return;
    }
    if (!plugin.app.vault.getAbstractFileByPath(MARKER)) {
        new Notice(`Open the fixture vault (${MARKER} missing here).`);
        return;
    }
    const handle = getProbeHandle();
    if (!handle) {
        new Notice('Recorder not installed. Run npm run probe:on and rebuild.');
        return;
    }

    // A scenario's cleanup can finish before Obsidian's metadata resolution or
    // delayed panel refresh events fire. Track vault changes so the runner can
    // drain those between scenarios instead of charging them to the next one.
    let vaultChanged = false;
    const vaultRefs = [
        plugin.app.vault.on('create', () => { vaultChanged = true; }),
        plugin.app.vault.on('delete', () => { vaultChanged = true; }),
        plugin.app.vault.on('rename', () => { vaultChanged = true; }),
    ];

    const results: { id: string; title: string; failures: string[]; report: HarnessReport[] }[] = [];
    try {
        for (const scenario of scenarios) {
            const failures: string[] = [];
            let report: HarnessReport[] = [];
            try {
                if (scenario.setup) await scenario.setup(plugin, view);
                if (vaultChanged) {
                    vaultChanged = false;
                    await waitForMetadataIdle(plugin);
                    plugin.renderBus.cancel();
                    await plugin.renderBus.idle();
                }
                handle.reset();
                handle.enable();
                await scenario.run(plugin, view);
                await plugin.renderBus.idle();
                report = handle.report();
                failures.push(...scenario.expect(report, handle.snapshot()));
            } catch (error) {
                failures.push(`threw: ${String(error)}`);
            } finally {
                // Keep the fixture vault reusable even after a failed run.
                try {
                    if (scenario.cleanup) await scenario.cleanup(plugin, view);
                } catch {
                    // Cleanup failures are reported by the next run's setup.
                }
                handle.disable();
                // Drop anything the scenario or its cleanup queued, so it cannot be
                // counted against the next scenario.
                plugin.renderBus.cancel();
                await plugin.renderBus.idle();
                if (vaultChanged) {
                    vaultChanged = false;
                    await waitForMetadataIdle(plugin);
                    plugin.renderBus.cancel();
                    await plugin.renderBus.idle();
                }
            }
            results.push({ id: scenario.id, title: scenario.title, failures, report });
        }
    } finally {
        for (const ref of vaultRefs) plugin.app.vault.offref(ref);
    }

    results.sort((a, b) => a.id.localeCompare(b.id));

    const summary = {
        at: new Date().toISOString(),
        vault: plugin.app.vault.getName(),
        results,
    };
    try {
        await plugin.app.vault.adapter.mkdir('.portals-harness');
    } catch {
        // Already exists (or cannot be created): the write below reports the truth.
    }
    try {
        await plugin.app.vault.adapter.write('.portals-harness/results.json', JSON.stringify(summary, null, 2));
    } catch {
        // Results are a convenience; the notice below is the primary report.
    }

    // Keep the full JSON available for inspection without logging it to the console.
    (window as unknown as { __portalsHarnessResult?: unknown }).__portalsHarnessResult = summary;

    const failed = results.filter(entry => entry.failures.length > 0);
    console.log('Portals render harness results:\n' + JSON.stringify(summary, null, 2));
    console.log('DevTools: copy(window.__portalsHarnessResult)');
    new Notice(failed.length === 0
        ? `Render harness: all ${results.length} scenarios passed.\nDetails in DevTools console / .portals-harness/results.json`
        : `Render harness: ${failed.length}/${results.length} failed.\n`
          + failed.map(entry => `${entry.id}: ${entry.failures.join('; ')}`).join('\n')
          + '\nDetails in DevTools console / .portals-harness/results.json',
    12000);
}
