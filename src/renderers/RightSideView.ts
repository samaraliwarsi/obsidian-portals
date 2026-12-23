import { ItemView, WorkspaceLeaf } from 'obsidian';
import PortalsPlugin from '../main';
import Sortable from '../utils/crossDocSortable';
import { renderSideTabs, updateSideTabs } from './sideTabs';
import { PortalsView, VIEW_TYPE_PORTALS } from '../view';
import { destroContextRenderer, destroySidePanelRenderer, getContextRenderer, renderSidePanelContent } from './sidePanelContent';


export const VIEW_TYPE_ALT_SIDE_PANEL = 'portals-alt-side-panel';

export class AltSidePanelView extends ItemView {
    plugin: PortalsPlugin;
    public mainView: PortalsView | null = null;
    public activeTabId: string = '';
    public isDraggingTab = false;
    private contentArea: HTMLElement | null = null;
    private stripSortable: Sortable | null = null;

    public isBusy(): boolean {
        return this.isDraggingTab;
    }
    //private currentContextRenderer: ContextNotesRenderer | null = null;

    constructor(leaf: WorkspaceLeaf, plugin: PortalsPlugin) {
        super(leaf);
        this.plugin = plugin;
    }

    getViewType(): string {
        return VIEW_TYPE_ALT_SIDE_PANEL;
    }

    getDisplayText(): string {
        return 'Portals Side Panel';
    }

    getIcon(): string {
        return 'folder-tree';
    }

    private resolveMainView(): PortalsView | null {
        const mainLeaf = this.app.workspace.getLeavesOfType(VIEW_TYPE_PORTALS)[0];
        return mainLeaf?.view instanceof PortalsView ? mainLeaf.view : null;
    }

    private teardownStripAndPanel(): void {
        this.stripSortable?.destroy();
        this.stripSortable = null;
        destroySidePanelRenderer(this);
        this.contentArea = null;
    }

    private showNoMainView(): void {
        this.contentEl.empty();
        this.contentEl.createEl('p', { text: 'Open the main Portals view first.' });
    }

    // The main Portals view can be closed, deferred or replaced independently of
    // this side panel. Re-resolve it on every layout change, not only while we
    // have no reference.
    private handleLayoutChange(): void {
        const next = this.resolveMainView();
        if (next === this.mainView) return;

        if (this.activeTabId === 'context-notes') {
            const renderer = getContextRenderer(this);
            if (renderer) renderer.saveScroll();
        }
        this.teardownStripAndPanel();
        this.mainView = next;

        if (!next) {
            destroContextRenderer(this);
            this.showNoMainView();
            return;
        }
        const context = getContextRenderer(this);
        if (context) context.setView(next);
        this.refresh();
    }

    async onOpen(): Promise<void> {
        this.mainView = this.resolveMainView();
        this.registerEvent(this.app.workspace.on('layout-change', () => {
            this.handleLayoutChange();
        }));

        if (!this.mainView) {
            this.showNoMainView();
            return;
        }

        this.refresh();
    }

    /** Re‑render the tab bar and content from current settings */
    public refresh() {
        this.mainView = this.resolveMainView();
        if (!this.mainView) {
            this.teardownStripAndPanel();
            destroContextRenderer(this);
            this.showNoMainView();
            return;
        }
        const context = getContextRenderer(this);
        if (context) context.setView(this.mainView);
        if (this.activeTabId === 'context-notes') {
            const renderer = getContextRenderer(this);
            if (renderer) renderer.saveScroll();
        }
        const tabs = this.plugin.settings.alternateSideTabs;
        const active = this.plugin.settings.alternateActiveTab || tabs[0] || '';
        this.activeTabId = active;

        this.buildStrip(tabs, active);
    }

    // Header, tab strip and content pane, built once from the shared builder.
    private buildStrip(tabs: string[], active: string): void {
        this.stripSortable?.destroy();
        this.stripSortable = null;
        // A strip rebuild replaces the content area; release the old panel so a
        // journal/clinic renderer cannot keep running against detached DOM.
        destroySidePanelRenderer(this);
        this.contentEl.empty();

        const header = this.contentEl.createDiv({ cls: 'portals-secondary-header' });
        header.toggleClass('portals-compact-tabs', this.plugin.compactTabsOn());
        const tabContainer = header.createDiv({ cls: 'portals-split-tabs' });

        this.stripSortable = renderSideTabs(tabContainer, this.plugin, {
            tabs,
            activeTabId: active,
            rootColor: this.getRootAccentColor(),
            nameDisplay: this.plugin.settings.tabNameDisplay,
            iconPosition: this.plugin.settings.tabIconPosition,
            compact: this.plugin.compactTabsOn(),
            showTooltip: (text, el, delay) => this.mainView?.showTooltip(text, el, delay),
            hideTooltip: (delay) => this.mainView?.hideTooltip(delay),
            onDragStart: () => { this.isDraggingTab = true; },
            onDragEnd: () => { this.isDraggingTab = false; },
            onSelect: (tabId) => this.switchTab(tabId),
            onReorder: (newOrder) => {
                this.plugin.settings.alternateSideTabs = newOrder;
                void this.plugin.saveData(this.plugin.settings);
            },
        });

        this.contentArea = this.contentEl.createDiv({ cls: 'portals-split-content' });
        this.applySpaceAccent();
        if (this.mainView) {
            void renderSidePanelContent(this.plugin.app, this.plugin, this.contentArea, active, this.mainView, this);
        }
    }

    // Mirrors the left panel: Portals style draws file/folder left borders from
    // --space-border-color, and without it the right panel fell back to the
    // accent colour even when tab colours were on.
    private applySpaceAccent(): void {
        if (!this.contentArea) return;
        const accent = this.plugin.tabColorsDriveSummaries() ? this.getRootAccentColor() : null;
        this.contentArea.setCssProps({ '--space-border-color': accent ?? '' });
    }

    // Strip-only update for chrome renders: labels, colours, icon position and
    // compact sizing, without recreating the content pane.
    public updateStrip(): void {
        const header = this.contentEl.querySelector<HTMLElement>('.portals-secondary-header');
        const strip = this.contentEl.querySelector<HTMLElement>('.portals-split-tabs');
        if (!header || !strip) {
            this.refresh();
            return;
        }
        const compact = this.plugin.compactTabsOn();
        header.toggleClass('portals-compact-tabs', compact);
        strip.toggleClass('portals-compact-tabs', compact);
        updateSideTabs(strip, {
            activeTabId: this.activeTabId,
            rootColor: this.getRootAccentColor(),
            nameDisplay: this.plugin.settings.tabNameDisplay,
            iconPosition: this.plugin.settings.tabIconPosition,
        });
        this.applySpaceAccent();
    }

    // Selecting a tab updates the strip in place; it never rebuilds the panel.
    private switchTab(tabId: string): void {
        if (tabId === this.activeTabId) return;
        this.activeTabId = tabId;
        this.plugin.settings.alternateActiveTab = tabId;
        void this.plugin.saveData(this.plugin.settings);
        this.applyActiveTab(tabId);
        void this.refreshContent();
    }

    public async refreshContent() {
        const next = this.resolveMainView();
        if (!next) {
            this.mainView = null;
            this.teardownStripAndPanel();
            destroContextRenderer(this);
            this.showNoMainView();
            return;
        }
        if (next !== this.mainView) {
            this.mainView = next;
            const context = getContextRenderer(this);
            if (context) context.setView(next);
        }
        this.applySpaceAccent();
        if (!this.mainView || !this.contentArea || !this.activeTabId) return;

        if (this.activeTabId !== 'context-notes') {
            const renderer = getContextRenderer(this);
            if (renderer) renderer.saveScroll();
        }
        // Settings-driven refreshes must also refresh the tab labels, which live
        // in the strip and are otherwise only updated on a rebuild.
        this.applyActiveTab(this.activeTabId);
        await renderSidePanelContent(
            this.plugin.app,
            this.plugin,
            this.contentArea,
            this.activeTabId,
            this.mainView,
            this
        );     
    }

    // In-place active state, so switching tabs does not rebuild the strip.
    // Mirrors what the strip builder applies, otherwise the accent colour would
    // only ever land on the tab that happened to be active at build time.
    private applyActiveTab(activeTabId: string): void {
        // Header-level look lives outside the tabs, so sync it on every refresh
        // rather than only when the strip is rebuilt.
        const compact = this.plugin.compactTabsOn();
        const header = this.contentEl.querySelector<HTMLElement>('.portals-secondary-header');
        if (header) header.toggleClass('portals-compact-tabs', compact);

        const strip = this.contentEl.querySelector<HTMLElement>('.portals-split-tabs');
        if (!strip) return;
        strip.toggleClass('portals-compact-tabs', compact);
        // Delegated: the per-tab look must not be re-implemented here, or a
        // setting like icon position applies to one panel and not the other.
        updateSideTabs(strip, {
            activeTabId,
            rootColor: this.getRootAccentColor(),
            nameDisplay: this.plugin.settings.tabNameDisplay,
            iconPosition: this.plugin.settings.tabIconPosition,
        });
    }

    // The accent used by the side tabs: the pinned root portal's colour, when
    // tab colours are enabled.
    private getRootAccentColor(): string | null {
        if (!this.plugin.settings.pinVaultRoot || !this.plugin.tabColorsDriveSummaries()) return null;
        const rootSpace = this.plugin.settings.spaces.find(s => s.path === '/' && s.type === 'folder');
        if (!rootSpace?.color || rootSpace.color === 'transparent') return null;
        return rootSpace.color;
    }

    async onClose() {
        this.stripSortable?.destroy();
        this.stripSortable = null;
        destroySidePanelRenderer(this);
        destroContextRenderer(this);
        this.contentEl.empty();
    }
}