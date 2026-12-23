import { App } from 'obsidian';
import PortalsPlugin from '../main';
import { PortalsView } from '../view';
import { FrontmatterClinicRenderer } from '../renderers/frontmatterClinic';
import { RecentFilesRenderer } from '../renderers/recentFiles';
import { HiddenItemsRenderer } from '../renderers/hiddenItems';
import { BookmarksRenderer } from '../renderers/bookmarksRenderer';
import { JournalRenderer } from '../renderers/journalView';
import { ContextNotesRenderer } from '../renderers/contextNotes';
import { TrashRenderer } from '../renderers/trashRenderer';
import { AltSidePanelView } from './RightSideView';
import { RemindersRenderer } from './remindersRenderer';
import { beginRender, endRender } from '../pipeline/probe';

// Every side panel implements this. destroy() must release anything that would
// outlive the DOM: timers, intervals, listeners.
export interface PanelRenderer {
    render(): void | Promise<void>;
    destroy(): void;
    saveScroll?(): void;
}

interface PanelEnv {
    app: App;
    plugin: PortalsPlugin;
    // Functional main view used by renderers for tooltips/file actions.
    view: PortalsView;
    // Lifecycle owner: left PortalsView or right AltSidePanelView. Renderer
    // maps are keyed by this so the two side panels never share state.
    ownerView: PortalsView | AltSidePanelView;
    contentEl: HTMLElement;
}

// A panel that holds no state and no timers only needs the container emptied,
// which the dispatcher already does.
const stateless = (render: () => void | Promise<void>): PanelRenderer => ({
    render,
    destroy: () => { /* nothing to release */ },
});

const journalRenderers = new WeakMap<PortalsView | AltSidePanelView, JournalRenderer>();
const contextRenderers = new WeakMap<PortalsView | AltSidePanelView, ContextNotesRenderer>();
const activeSidePanelRenderers = new WeakMap<HTMLElement, PanelRenderer>();

// Per content element, remember where each tab was scrolled to. Panels rebuild
// from scratch, so without this every switch loses the reader's position.
interface PanelScrollState {
    value: number;
    // A locator for the element that actually scrolls. Class when it has one,
    // tag otherwise: several panels build their scroller as an unclassed div.
    selector: string | null;
}

const panelScroll = new WeakMap<HTMLElement, Map<string, PanelScrollState>>();
const activePanelTab = new WeakMap<HTMLElement, string>();

// Each content element has one panel render at a time, with the latest request
// kept while it runs. This is the same coalescing model as RenderBus, applied
// to panel content where async renderers (journal, clinic, trash, notes) can
// otherwise overlap.
interface PanelRenderRequest {
    app: App;
    plugin: PortalsPlugin;
    contentEl: HTMLElement;
    tabId: string;
    mainView: PortalsView | null;
    ownerView?: PortalsView | AltSidePanelView;
    resolve: () => void;
    reject: (reason?: unknown) => void;
}

interface PanelRenderQueue {
    running: boolean;
    pending: PanelRenderRequest | null;
}

const panelRenderQueues = new WeakMap<HTMLElement, PanelRenderQueue>();

function cancelQueuedPanelRender(contentEl: HTMLElement): void {
    const queue = panelRenderQueues.get(contentEl);
    if (!queue?.pending) return;
    const pending = queue.pending;
    queue.pending = null;
    pending.resolve();
}

function capturePanelScroll(contentEl: HTMLElement): PanelScrollState {
    let host = contentEl;
    if (contentEl.scrollTop === 0) {
        for (const el of Array.from(contentEl.querySelectorAll<HTMLElement>('*'))) {
            if (el.scrollTop > host.scrollTop) host = el;
        }
    }
    const cls = host.classList.item(0);
    return {
        value: host.scrollTop,
        selector: host === contentEl ? null : (cls ? `.${cls}` : host.tagName.toLowerCase()),
    };
}

function restorePanelScroll(contentEl: HTMLElement, state: PanelScrollState): void {
    if (state.value <= 0) return;
    const host = state.selector
        ? contentEl.querySelector<HTMLElement>(state.selector) ?? contentEl
        : contentEl;
    host.scrollTop = state.value;
}

export function getContextRenderer(view: PortalsView | AltSidePanelView): ContextNotesRenderer | undefined {
    return contextRenderers.get(view);
}

export function getJournalRenderer(view: PortalsView | AltSidePanelView): JournalRenderer | undefined {
    return journalRenderers.get(view);
}

export function destroContextRenderer(view: PortalsView | AltSidePanelView): void {
    const renderer = contextRenderers.get(view);
    if (renderer) {
        renderer.destroy();
        contextRenderers.delete(view);
    }
}

export function destroySidePanelRenderer(view: PortalsView | AltSidePanelView): void {
    const splitContent = view.containerEl.querySelector('.portals-split-content');
    if (splitContent instanceof HTMLElement) {
        cancelQueuedPanelRender(splitContent);
        const renderer = activeSidePanelRenderers.get(splitContent);
        renderer?.destroy();
        activeSidePanelRenderers.delete(splitContent);
    }
    const journal = journalRenderers.get(view);
    if (journal) {
        journal.destroy();
        journalRenderers.delete(view);
    }
    // Context notes stay cached across normal full renders, but not when the
    // feature is switched off.
    if (!view.plugin.settings.enableContextNotes) {
        destroContextRenderer(view);
    }
}

type PanelFactory = (env: PanelEnv) => PanelRenderer | null;

// One entry per side-panel tab. Adding a panel is a single factory here;
// lifecycle, scroll and teardown come for free.
const PANELS: Record<string, PanelFactory> = {
    recent: (env) => {
        const renderer = new RecentFilesRenderer(env.app, env.plugin, env.view);
        renderer.setContainer(env.contentEl);
        return stateless(() => renderer.render());
    },

    'context-notes': (env) => {
        if (!env.plugin.settings.enableContextNotes) {
            destroContextRenderer(env.ownerView);
            env.contentEl.createEl('p', { text: 'Context notes are disabled.' });
            return null;
        }
        const existing = contextRenderers.get(env.ownerView);
        if (existing) existing.saveScroll();
        let renderer = existing;
        if (!renderer) {
            const ownerIsActive = () => env.ownerView instanceof AltSidePanelView
                ? env.plugin.settings.alternateActiveTab === 'context-notes'
                : env.plugin.settings.activeSplitTab === 'context-notes';
            renderer = new ContextNotesRenderer(
                env.app,
                env.plugin,
                env.view,
                env.contentEl,
                new Map(),
                ownerIsActive,
            );
            contextRenderers.set(env.ownerView, renderer);
        } else {
            renderer.setView(env.view);
            renderer.setContainer(env.contentEl);
        }
        const notes = renderer;
        return {
            render: () => notes.render(),
            // Kept alive across tab switches; the vault listeners are shared.
            destroy: () => { /* nothing to release */ },
            saveScroll: () => notes.saveScroll(),
        };
    },

    bookmarks: (env) => {
        const refresh = () => {
            void renderSidePanelContent(env.app, env.plugin, env.contentEl, 'bookmarks', env.view, env.ownerView);
        };
        const renderer = new BookmarksRenderer(env.app, env.plugin, env.view, refresh);
        renderer.setContainer(env.contentEl);
        return stateless(() => renderer.render());
    },

    journal: (env) => {
        // Defensive: never overwrite an existing renderer for this owner. A
        // full render or a superseded async render can otherwise leave the old
        // journal interval running with no map entry to reach it.
        const oldJournal = journalRenderers.get(env.ownerView);
        if (oldJournal) {
            oldJournal.destroy();
            journalRenderers.delete(env.ownerView);
        }
        const container = env.contentEl.createDiv();
        const renderer = new JournalRenderer(env.app, env.plugin, container, env.view);
        journalRenderers.set(env.ownerView, renderer);
        return {
            render: () => renderer.render(),
            destroy: () => {
                renderer.destroy();
                if (journalRenderers.get(env.ownerView) === renderer) {
                    journalRenderers.delete(env.ownerView);
                }
            },
        };
    },

    hidden: (env) => {
        const renderer = new HiddenItemsRenderer(env.app, env.plugin, env.view);
        renderer.setContainer(env.contentEl);
        return stateless(() => renderer.render());
    },

    properties: (env) => {
        env.contentEl.addClass('portals-frontmatter-clinic');
        const renderer = new FrontmatterClinicRenderer(env.app, env.plugin, env.contentEl, env.view);
        env.view.clinicRenderer = renderer;
        return {
            render: () => renderer.render(),
            destroy: () => {
                renderer.destroy();
                if (env.view.clinicRenderer === renderer) {
                    env.view.clinicRenderer = null;
                }
            },
        };
    },

    trash: (env) => {
        env.contentEl.addClass('portals-trash-tab');
        const renderer = new TrashRenderer(env.app, env.plugin, env.contentEl, env.view);
        return {
            render: () => renderer.render(),
            destroy: () => renderer.destroy(),
        };
    },

    reminders: (env) => {
        env.contentEl.addClass('portals-reminders-tab');
        const renderer = new RemindersRenderer(env.app, env.plugin, env.view);
        renderer.setContainer(env.contentEl);
        return stateless(() => renderer.render());
    },
};

async function renderPanelContent(
    app: App,
    plugin: PortalsPlugin,
    contentEl: HTMLElement,
    tabId: string,
    mainView: PortalsView | null,
    ownerView?: PortalsView | AltSidePanelView,
): Promise<void> {
    const previous = activeSidePanelRenderers.get(contentEl);
    if (previous) {
        previous.destroy();
        activeSidePanelRenderers.delete(contentEl);
    }

    const store = panelScroll.get(contentEl) ?? new Map<string, PanelScrollState>();
    const previousTab = activePanelTab.get(contentEl);
    // Context notes and journal keep their own richer scroll/cache handling.
    if (previousTab && previousTab !== 'context-notes' && previousTab !== 'journal') {
        store.set(previousTab, capturePanelScroll(contentEl));
    }
    panelScroll.set(contentEl, store);

    contentEl.empty();
    contentEl.className = 'portals-split-content';

    if (tabId !== 'context-notes' && tabId !== 'journal') {
        contentEl.addClass(`portals-tree-style-${plugin.settings.treeStyle}`);
    }

    if (!mainView) return;
    const factory = PANELS[tabId];
    if (!factory) return;

    const panel = factory({ app, plugin, view: mainView, ownerView: ownerView ?? mainView, contentEl });
    if (!panel) return;
    activeSidePanelRenderers.set(contentEl, panel);
    try {
        await panel.render();
    } catch (err) {
        if (activeSidePanelRenderers.get(contentEl) === panel) {
            try {
                panel.destroy();
            } finally {
                activeSidePanelRenderers.delete(contentEl);
            }
        }
        throw err;
    }

    // The content element can be detached by a full render or panel rebuild
    // while an async renderer is awaiting.
    if (!contentEl.isConnected) return;

    activePanelTab.set(contentEl, tabId);
    const saved = store.get(tabId);
    if (saved && saved.value > 0) {
        contentEl.win.requestAnimationFrame(() => restorePanelScroll(contentEl, saved));
    }
}

async function runPanelRenderQueue(queue: PanelRenderQueue): Promise<void> {
    if (queue.running) return;
    queue.running = true;
    try {
        while (queue.pending) {
            const request = queue.pending;
            queue.pending = null;
            try {
                if (request.contentEl.isConnected) {
                    const probe = beginRender('panel:content', {
                        detail: request.tabId,
                        root: request.contentEl,
                        scrollSelector: '.portals-split-content',
                    });
                    try {
                        await renderPanelContent(
                            request.app,
                            request.plugin,
                            request.contentEl,
                            request.tabId,
                            request.mainView,
                            request.ownerView,
                        );
                    } finally {
                        endRender(probe);
                    }
                }
                request.resolve();
            } catch (err) {
                request.reject(err);
            }
        }
    } finally {
        queue.running = false;
        if (queue.pending) void runPanelRenderQueue(queue);
    }
}

export function renderSidePanelContent(
    app: App,
    plugin: PortalsPlugin,
    contentEl: HTMLElement,
    tabId: string,
    mainView: PortalsView | null,
    ownerView?: PortalsView | AltSidePanelView,
): Promise<void> {
    if (!contentEl.isConnected) return Promise.resolve();
    let queue = panelRenderQueues.get(contentEl);
    if (!queue) {
        queue = { running: false, pending: null };
        panelRenderQueues.set(contentEl, queue);
    }
    return new Promise<void>((resolve, reject) => {
        // Only the latest queued request matters; a rapid tab switch replaces
        // the previous pending one instead of rendering it first.
        if (queue.pending) {
            const superseded = queue.pending;
            queue.pending = null;
            superseded.resolve();
        }
        queue.pending = {
            app,
            plugin,
            contentEl,
            tabId,
            mainView,
            ownerView,
            resolve,
            reject,
        };
        if (!queue.running) void runPanelRenderQueue(queue);
    });
}
