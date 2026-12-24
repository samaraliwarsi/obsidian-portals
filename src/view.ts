import { ItemView, WorkspaceLeaf, TFile, TFolder, Notice, Platform, View } from 'obsidian';
import PortalsPlugin from './main';
import Sortable from './utils/crossDocSortable';
import { renderSideTabs, updateSideTabs } from './renderers/sideTabs';
import { SpaceConfig } from './types';
import { AddPortalModal } from './modals/addPortalModal';
import { PortalStack } from './types';
import { FrontmatterClinicRenderer } from './renderers/frontmatterClinic';
import { ContextMenuFactory } from './utils/contextMenuFactory';
import { PortalsActions } from './utils/portalsActions';
import { FolderTreeRenderer } from './trees/foldertreeRenderer';
import { TagTreeRenderer } from './trees/tagtreeRenderer';
import { FloatingButtonsRenderer } from './renderers/floatingButtonRenderer';
import { ReorderItemsModal } from './modals/native/reorderItemsModal';
import { FrontmatterPopup } from './modals/frontmatterPopup';
import { FileItemFactory, getFileOpenState, isFilePreviewVisible } from './utils/fileItemFactory';
import { RenamePortalModal } from './modals/renamePortalModal';
import { RemovePortalModal } from './modals/removePortalModal';
import { SidePortalModal } from './modals/sidePortalModal';
import { destroContextRenderer, destroySidePanelRenderer, getContextRenderer, renderSidePanelContent } from './renderers/sidePanelContent';
import { AltSidePanelView, VIEW_TYPE_ALT_SIDE_PANEL } from './renderers/RightSideView';
import { getFrontmatterTags } from './utils/tagHelpers';
import { shouldShowTabName } from './utils/tabNames';
import { beginRender, endRender } from './pipeline/probe';
import { TreeEventHelpers } from './utils/treeEventHelpers';
import { Rows, setPreviewVisibility } from './pipeline/rows';
import { isProtectedPortalFolderPath, joinVaultPath } from './utils/pathHelpers';

const MIN_EXPANDED_HEIGHT = 150;

type TabBarItem = 
    | { type: 'stack-group'; stack: PortalStack; portals: SpaceConfig[] }
    | { type: 'portal'; space: SpaceConfig; stackId?: string };

export const VIEW_TYPE_PORTALS = 'portals-view';


export class PortalsView extends ItemView {
    plugin: PortalsPlugin;
    public tooltipEl: HTMLElement | null = null;
    private tooltipTimeout: number | null = null;
    private tooltipShowTimeout: number | null = null;
    private collapseIconSpecialTooltipShown = false;
    public renaming: boolean = false;
    public selectedItems: Set<string> = new Set();
    private isDraggingSplitter: boolean = false;
    private currentSecondaryPanel: HTMLElement | null = null;
    private currentSplitter: HTMLElement | null = null;
    private sortableInstances: Sortable[] = [];
    private tabBarSortables: Sortable[] = [];
    private isDraggingTab: boolean = false;
    public floatingBtnCollapseTooltipShown = false;
    public floatingBtnSectionTooltipShown = false;
    public _activeOutsideClickListener: ((e: MouseEvent) => void) | null = null;
    public fileElementMap = new Map<string, HTMLElement>();
    public scrollToRestore: number | null = null;
    private spaceScrollCache = new Map<string, number>();
    private scrollCaptureResumeAt = 0;
    private lastRenderedSpaceKey: string = '';
    private scrollAnchor: { selector: string; offset: number; path?: string; isTag?: boolean } | null = null;
    private multiSelectToolbar: HTMLElement | null = null;
    public rangeSelectionAnchor: string | null = null;
    public previewsCollapsed = false;
    public clinicRenderer: FrontmatterClinicRenderer | null = null;
    public activeGroupTag: string | null = null;
    public get doc(): Document {
        return this.containerEl.doc;
    }
    public get win(): Window {
        return this.containerEl.win;
    }
    public getTagGroupKey(mainTag: string, groupTag: string): string {
        return `tag:${mainTag}/group:${groupTag}`;
    }

    public refreshTabBarVisuals() {
        const tabBar = this.containerEl.querySelector('.portals-tab-bar');
        if (!tabBar) return;

        tabBar.querySelectorAll<HTMLElement>('.portals-tab:not(.portals-stack-header-tab)').forEach(tabEl => {
            const type = tabEl.dataset.type as 'folder' | 'tag';
            const path = tabEl.dataset.path;
            if (!type || !path) return;

            const space = this.plugin.settings.spaces.find(s => s.type === type && s.path === path);
            if (!space) return;

            const compositeKey = `${type}:${path}`;

            const iconSpan = tabEl.querySelector('.portals-tab-icon');
            if (iconSpan instanceof HTMLElement) {
                iconSpan.empty();
                const defaultIcon = space.icon || (type === 'folder' ? 'folder-simple' : 'tag');
                this.plugin.renderCustomIcon(iconSpan, compositeKey, defaultIcon);
            }

            if (this.plugin.settings.tabColorEnabled && space.color && space.color !== 'transparent') {
                if (tabEl.classList.contains('is-active')) {
                    tabEl.setCssProps({ '--tab-active-color': space.color });
                } else {
                    tabEl.setCssProps({ '--tab-active-color': '' });
                }
            } else {
                tabEl.setCssProps({ '--tab-active-color': '' });
            }
        });

        // Update stack headers
        tabBar.querySelectorAll<HTMLElement>('.portals-stack-header-tab').forEach(header => {
            const stackId = header.dataset.stackId;
            if (!stackId) return;
            const stack = this.plugin.settings.portalStacks.find(s => s.id === stackId);
            if (!stack) return;

            const stackKey = `stack:${stack.id}`;
            const iconSpan = header.querySelector('.portals-tab-icon');
            if (iconSpan instanceof HTMLElement) {
                iconSpan.empty();
                this.plugin.renderCustomIcon(iconSpan, stackKey, 'stack');
            }
        });
    }

    private getSpaceDisplayName(space: SpaceConfig): string {
        if (space.displayName) return space.displayName;
        if (space.type === 'folder') {
            if (space.path === '/') return this.app.vault.getName();
            const folder = this.app.vault.getAbstractFileByPath(space.path);
            return folder instanceof TFolder ? folder.name : space.path;
        }
        return '#' + space.path;
    }

    private ensureTabTooltip(tab: HTMLElement, displayName: string): void {
        tab.dataset.tabDisplayName = displayName;
        if (Platform.isMobile || tab.dataset.tabTooltipWired === '1') return;
        tab.dataset.tabTooltipWired = '1';
        tab.addEventListener('mouseenter', () => {
            if (tab.querySelector(':scope > .portals-tab-name')) return;
            this.showTooltip(tab.dataset.tabDisplayName ?? '', tab, 300);
        });
        tab.addEventListener('mouseleave', () => {
            this.hideTooltip(100);
        });
    }

    // Adds, removes or renames the label for the current display mode. Called
    // when a tab is built and again when the active portal changes, so
    // activeOnly labels move with the selection instead of freezing at render.
    private syncTabName(tab: HTMLElement, space: SpaceConfig, isActive: boolean): void {
        const displayName = this.getSpaceDisplayName(space);
        const show = shouldShowTabName(this.plugin.settings.tabNameDisplay, space.path, isActive);
        const existing = tab.querySelector<HTMLElement>(':scope > .portals-tab-name');

        if (!show) {
            existing?.remove();
            this.ensureTabTooltip(tab, displayName);
            return;
        }
        if (existing) {
            if (existing.textContent !== displayName) existing.setText(displayName);
            return;
        }

        const span = tab.createSpan({ cls: 'portals-tab-name', text: displayName });
        const icon = tab.querySelector<HTMLElement>(':scope > .portals-tab-icon');
        tab.insertBefore(span, icon);
    }

    // Updates only the active state of the existing tabs, so switching portals
    // does not need to rebuild the tab bar.
    public refreshActiveTabVisuals(): void {
        const tabBar = this.containerEl.querySelector('.portals-tab-bar');
        if (!tabBar) return;
        const active = this.plugin.settings.selectedSpace;
        tabBar.querySelectorAll<HTMLElement>('.portals-tab:not(.portals-stack-header-tab)').forEach(tab => {
            const isActive = !!active && tab.dataset.type === active.type && tab.dataset.path === active.path;
            tab.toggleClass('is-active', isActive);
            const space = this.plugin.settings.spaces.find(s => s.type === tab.dataset.type && s.path === tab.dataset.path);
            if (!space) return;
            this.syncTabName(tab, space, isActive);
            if (isActive && this.plugin.settings.tabColorEnabled && space?.color && space.color !== 'transparent') {
                tab.setCssProps({ '--tab-active-color': space.color });
            } else {
                tab.setCssProps({ '--tab-active-color': '' });
            }
        });
    }

    public refreshFileAppearances() {
        this.fileElementMap.forEach((_el, path) => {
            const file = this.app.vault.getAbstractFileByPath(path);
            if (file instanceof TFile) {
                this.updateFileElement(file);
            }
        });
    }

    // Patch one folder or tag-group summary after an icon/colour change instead of
    // rebuilding the tree. Rows carry what the patch needs as data attributes.
    public updateSummaryElement(match: { path?: string; tagPath?: string; colorKey?: string }): boolean {
        const summaries = this.containerEl.querySelectorAll<HTMLElement>('.folder-summary');
        for (const summary of Array.from(summaries)) {
            const hit = (match.path !== undefined && summary.dataset.path === match.path)
                || (match.tagPath !== undefined && summary.dataset.tagPath === match.tagPath)
                || (match.colorKey !== undefined && summary.dataset.colorKey === match.colorKey);
            if (!hit) continue;

            const details = summary.parentElement as HTMLDetailsElement | null;
            const children = details?.querySelector<HTMLElement>('.folder-children');
            const icon = summary.querySelector<HTMLElement>('.folder-icon');
            if (!details || !children || !icon) return false;

            Rows.applyIconAndColor(this.plugin, { summary, details, children, icon }, {
                iconKey: summary.dataset.iconKey ?? '',
                iconFallback: summary.dataset.iconFallback ?? 'file',
                colorKey: summary.dataset.colorKey,
                colorSource: summary.dataset.colorSource === 'tag' ? 'tag' : 'folder',
            });
            return true;
        }
        return false;
    }

    public updateFileElement(file: TFile) {
        const fileEl = this.fileElementMap.get(file.path);
        if (!fileEl || !fileEl.isConnected) return;

        const probe = beginRender('view:row', { detail: file.path, root: this.containerEl });

        const appearance = this.plugin.getFileAppearance(file);
        const iconSpan = fileEl?.querySelector('.file-icon');
        if (iconSpan instanceof HTMLElement) {
            iconSpan.empty();
            this.plugin.renderIconString(iconSpan, appearance.icon, 'file');
        }
        
        // update main element color
        if (appearance.color) {
            fileEl.classList.add('has-file-color');
            fileEl.setCssProps({ '--file-color': appearance.color });
            const icon = fileEl.querySelector('.file-icon i');
            if (icon) icon.addClass('has-file-color');
        } else {
            fileEl.classList.remove('has-file-color');
            fileEl.setCssProps({ '--file-color': '' });
        }

        // ── Update colors for all preview layers ──
        const previewLayers = [
            '.portals-file-preview',
            '.portals-task-preview',
            '.portals-file-info-bar'
        ];
        
        for (const selector of previewLayers) {
            const layer = fileEl.querySelector(selector);
            if (layer instanceof HTMLElement) {
                if (appearance.color) {
                    layer.addClass('has-file-color');
                    layer.setCssProps({ '--file-color': appearance.color });
                } else {
                    layer.removeClass('has-file-color');
                    layer.setCssProps({ '--file-color': '' });
                }
            }
        }

        // 1. preview text + presence + task progress
        if (this.plugin.settings.showFilePreview && file.extension === 'md') {
            void this.app.vault.cachedRead(file).then(content => {
                const showPreview = isFilePreviewVisible(
                    this.plugin.settings.previewExcludedFiles[file.path],
                    this.previewsCollapsed,
                );
                const existing = fileEl.querySelector('.portals-file-preview');
                // ── Snippet Logic ──
                const snippet = FileItemFactory.extractSnippet(content, 300);
                if (snippet.length === 0) {
                    existing?.remove();
                } else {
                    if (existing instanceof HTMLElement) {
                        existing.setText(snippet);
                        setPreviewVisibility(existing, showPreview);
                    } else {
                        const previewEl = fileEl.createDiv({ cls: 'portals-file-preview' });
                        previewEl.setText(snippet);
                        setPreviewVisibility(previewEl, showPreview);
                        fileEl.addClass('file-item-has-preview');
                        
                        // Apply color to newly created preview
                        if (appearance.color) {
                            previewEl.addClass('has-file-color');
                            previewEl.setCssProps({ '--file-color': appearance.color });
                        }
                    }
                }

                // Task - this handles creating, updating, and removing the task preview live.
                const taskEl = FileItemFactory.buildTaskPreview(fileEl, content, this.plugin);                
                if (taskEl) {
                    fileEl.addClass('file-item-has-preview');
                    setPreviewVisibility(taskEl, showPreview);
                    if (appearance.color) {
                        taskEl.addClass('has-file-color');
                        taskEl.setCssProps({ '--file-color': appearance.color });
                    }
                }

                const infoBar = fileEl.querySelector<HTMLElement>('.portals-file-info-bar');
                setPreviewVisibility(infoBar, showPreview);
            });
        }
        
        // 2. Info bar tags - folder portals only, and only if the bar exists
        if (this.plugin.settings.showFileInfoBar && this.plugin.settings.selectedSpace?.type == 'folder') {
            const infoBar = fileEl.querySelector('.portals-file-info-bar');
            if (infoBar instanceof HTMLElement) {
                FileItemFactory.applyFileInfoBarTags(infoBar, file, this.app);
            }
        }
        
        FileItemFactory.applyReminderIndicator(fileEl, file, this.app, this.plugin);

        endRender(probe);
    }

    public updateActiveFileDots(file: TFile | null): void {
        const treeContainer = this.containerEl.querySelector('.portals-tree-container');
        if (!treeContainer) return;

        this.saveTreeScroll();

        // 1. Remove all existing open dots/badge states
        treeContainer.querySelectorAll('.open-dot').forEach(el => el.remove());
        treeContainer.querySelectorAll('.file-extension').forEach(el => el.removeClass('is-open', 'is-open-inactive'));

        // 2. Mark every open file: active gets the accent dot, inactive open tabs
        // get the muted dotted marker on their own file row only.
        const openFiles = this.getOpenFilePaths();
        if (file && !openFiles.has(file.path)) openFiles.add(file.path);
        const activePath = file?.path ?? null;
        const enableExtBadge = this.plugin.settings.enableFileExtensionNonMD;
        for (const path of openFiles) {
            const fileEl = treeContainer.querySelector(`.file-item[data-path="${CSS.escape(path)}"]`);
            if (!(fileEl instanceof HTMLElement)) continue;
            const openState = getFileOpenState(path, activePath, openFiles);
            const target = this.app.vault.getAbstractFileByPath(path);
            const nonMd = target instanceof TFile && target.extension !== 'md';

            if (nonMd && enableExtBadge) {
                const extSpan = fileEl.querySelector('.file-extension');
                if (extSpan) {
                    extSpan.addClass(openState === 'active' ? 'is-open' : 'is-open-inactive');
                }
            } else {
                fileEl.createSpan({
                    cls: openState === 'active' ? 'open-dot' : 'open-dot open-dot-inactive',
                });
            }
        }

        if (file) {
            const space = this.plugin.settings.selectedSpace;

            // 3. Folder Portals: Highlight ancestor folders
            if (space?.type === 'folder') {
                treeContainer.querySelectorAll<HTMLElement>('.folder-summary[data-path]').forEach(el => {
                    const path = el.dataset.path;
                    if (path && (path === '/' || file.path.startsWith(path + '/'))) {
                        el.createSpan({ cls: 'open-dot' });
                    }
                });
            } 
            // 4. Tag Portals: Highlight tags that the active file possesses
            else if (space?.type === 'tag') {
                const cache = this.app.metadataCache.getFileCache(file);
                const fileTags = [
                    ...(cache?.tags?.map(t => t.tag.slice(1)) || []),
                    ...getFrontmatterTags(cache)
                ];

                treeContainer.querySelectorAll<HTMLElement>('.folder-summary[data-tag-path]').forEach(el => {
                    const tagPath = el.dataset.tagPath;
                    if (tagPath && fileTags.some(t => t === tagPath || t.startsWith(tagPath + '/'))) {
                        el.createSpan({ cls: 'open-dot' });
                    }
                });
            }
        }

        this.win.requestAnimationFrame(() => {
            this.restoreTreeScroll();
        });
    }

    public async refreshTrashTab() {
        const secondaryPanel = this.containerEl.querySelector('.portals-secondary-panel');
        if (!secondaryPanel) return;
        if (this.plugin.settings.activeSplitTab !== 'trash') return;
        await this.renderSplitTabContent(secondaryPanel as HTMLElement, 'trash');
    }

    public showBulkFrontmatterModal(doc?: Document): void {
        // get files from multi-select
        let files = Array.from(this.selectedItems)
            .map(p => this.app.vault.getAbstractFileByPath(p))
            .filter((f): f is TFile => f instanceof TFile && f.extension === 'md');
        
        // fallback: if nothing selected, grab the current active file if any
        if (files.length === 0) {
            const activeFile = this.app.workspace.getActiveFile();
            if (activeFile && activeFile.extension === 'md') {
                files = [activeFile]
            }
        }
        // if still no files (eg. active is canvas, base or nothing open) show notice
        if (files.length === 0) {
            new Notice('Open a Markdown file or select files in explorer first.');
            return;
        }
        
        if ((this.plugin.settings.activeSplitTab === 'properties' || this.plugin.settings.alternateActiveTab === 'properties') && this.clinicRenderer) {
            this.clinicRenderer.openFrontmatterModal(files, doc ?? this.doc);
        } else {
            new FrontmatterPopup(this.app, this.plugin, this, files, undefined, doc ?? this.doc).open();
        }
    }

    public selectRangeInContainer(container: HTMLElement, anchorKey: string, targetKey: string): void {
        const elements = Array.from(container.querySelectorAll<HTMLElement>('[data-path]'));
        const orderedKeys: string[] = [];
        const elMap = new Map<string, HTMLElement>();

        for (const el of elements) {
            const key = el.dataset.path!;
            orderedKeys.push(key);
            elMap.set(key, el);
        }

        const startIdx = orderedKeys.indexOf(anchorKey);
        const endIdx   = orderedKeys.indexOf(targetKey);
        if (startIdx === -1 || endIdx === -1) return;

        const from = Math.min(startIdx, endIdx);
        const to   = Math.max(startIdx, endIdx);

        this.selectedItems.clear();
        container.querySelectorAll('.is-selected').forEach(el => el.removeClass('is-selected'));

        for (let i = from; i <= to; i++) {
            const rangeKey = orderedKeys[i]!;
            this.selectedItems.add(rangeKey);
            const el = elMap.get(rangeKey);
            el?.classList.add('is-selected');
        }
    }

    public saveTreeScroll(): void {
        const treeContainer = this.containerEl.querySelector('.portals-tree-container');
        if (!treeContainer) return;
        this.scrollToRestore = treeContainer.scrollTop;

        // find first visible item to use as an anchor
        const items = Array.from(treeContainer.querySelectorAll<HTMLElement>('[data-path], [data-tag-path]'));
        const containerRect = treeContainer.getBoundingClientRect();
        for (const item of items) {
            const rect = item.getBoundingClientRect();
            if (rect.bottom > containerRect.top) {
                const path = item.dataset.path || item.dataset.tagPath;
                if (path) {
                    const isTag = !item.dataset.path;
                    this.scrollAnchor = {
                        selector: isTag ? `[data-tag-path="${CSS.escape(path)}"]` : `[data-path="${CSS.escape(path)}"]`,
                        offset: rect.top - containerRect.top,
                        path,
                        isTag,
                    };
                }
                break;
            }
        }
    }
    public restoreTreeScroll(): void {
        // anchor based
        if (this.scrollAnchor) {
            const anchor = this.scrollAnchor;
            const offset = anchor.offset;
            this.scrollAnchor = null;
            const treeEl = this.containerEl.querySelector('.portals-tree-container');
            if (treeEl instanceof HTMLElement) {
                const exact = treeEl.querySelector(anchor.selector);
                const el = exact instanceof HTMLElement ? exact : this.findSurvivingAnchor(treeEl, anchor);
                if (el instanceof HTMLElement) {
                    this.win.requestAnimationFrame(() => {
                        const containerRect = treeEl.getBoundingClientRect();
                        const elRect = el.getBoundingClientRect();
                        const newOffset = elRect.top - containerRect.top;
                        treeEl.scrollTop = treeEl.scrollTop + newOffset - offset;    
                    });
                    this.scrollAnchor = null;
                    this.scrollToRestore = null;
                    return;
                }
            }
            this.scrollAnchor = null;
        }
        // fallback numeric restore
        if (this.scrollToRestore === null) return;
        this.win.requestAnimationFrame(() => {
            const treeContainer = this.containerEl.querySelector('.portals-tree-container');
            if (treeContainer && typeof this.scrollToRestore === 'number') {
                const maxScroll = treeContainer.scrollHeight - treeContainer.clientHeight;
                const clamped = Math.min(this.scrollToRestore, Math.max(0, maxScroll));
                treeContainer.scrollTop = clamped;
                this.scrollToRestore = null;
            }
        });
    }

    // When the anchored row is gone (deleted, hidden, filtered out, renamed) fall
    // back to its nearest surviving ancestor folder instead of a raw pixel offset
    // measured against a differently sized tree.
    private findSurvivingAnchor(tree: HTMLElement, anchor: { path?: string; isTag?: boolean }): HTMLElement | null {
        const start = anchor.path;
        if (!start) return null;
        let path = start;
        for (let depth = 0; depth < 16; depth++) {
            const cut = path.lastIndexOf('/');
            if (cut <= 0) break;
            path = path.slice(0, cut);
            const selector = anchor.isTag ? `[data-tag-path="${CSS.escape(path)}"]` : `[data-path="${CSS.escape(path)}"]`;
            const el = tree.querySelector<HTMLElement>(selector);
            if (el) return el;
        }
        return null;
    }

    public saveScrollWithAnchor(anchorEl: HTMLElement) {
        const tree = this.containerEl.querySelector('.portals-tree-container');
        if (!tree) return;
        const containerRect = tree.getBoundingClientRect();
        const elRect = anchorEl.getBoundingClientRect();
        const offset = elRect.top - containerRect.top;
        const path = anchorEl.dataset.path;
        const tagPath = anchorEl.dataset.tagPath;
        if (path) {
            this.scrollAnchor = { selector: `[data-path="${CSS.escape(path)}"]`, offset, path, isTag: false };
        } else if (tagPath) {
            this.scrollAnchor = { selector: `[data-tag-path="${CSS.escape(tagPath)}"]`, offset, path: tagPath, isTag: true };
        } else {
            this.scrollToRestore = tree.scrollTop;
        }
    }

    public quickFileIcon(summary: HTMLElement, onClick: (e:MouseEvent) => void) {
        const mode = this.plugin.settings.quickAddIcon;
        if (mode === 'off') return;
        if (mode === 'desktop-only' && Platform.isMobile) return;

        const filePlus = summary.createSpan({ cls: 'portals-action-icons' });
        this.plugin.renderPluginIcon(filePlus, 'file-plus' );
        if (this.plugin.compactTreeOn()) {
            filePlus.addClass('portals-action-icons-compact');
        } else {
            filePlus.removeClass('portals-action-icons-compact');
        }
        filePlus.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            onClick(e);
        });
    }
    public quickFolderIcon(summary: HTMLElement, onClick: (e:MouseEvent) => void) {
        const mode = this.plugin.settings.quickAddIcon;
        if (mode === 'off') return;
        if (mode === 'desktop-only' && Platform.isMobile) return;

        const folderPlus = summary.createSpan({ cls: 'portals-action-icons' });
        this.plugin.renderPluginIcon(folderPlus, 'folder-plus');
        if (this.plugin.compactTreeOn()) {
            folderPlus.addClass('portals-action-icons-compact');
        } else {
            folderPlus.removeClass('portals-action-icons-compact');
        }
        folderPlus.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            onClick(e);
        });
    }

    public openFileInNewTab(file: TFile): void {
        void this.app.workspace.getLeaf('tab').openFile(file);
    }

    // Reads folder/tag summaries directly from the DOM container
    private getChildSummaryItems(container: HTMLElement): { path: string; displayName: string }[] {
        const items: { path: string; displayName: string }[] = [];
        const summaries = container.querySelectorAll<HTMLElement>(
            ':scope > .folder-details > .folder-summary'
        );
        summaries.forEach(summary => {
            const key = summary.dataset.reorderKey || summary.dataset.path || summary.dataset.tagPath;
            const name = summary.querySelector('.portals-item-name')?.textContent ?? '';
            if (key && name) items.push({ path: key, displayName: name });
        });
        return items;
    }

    /** Reorder the children of the given folder/tag summary element */
    public reorderChildItemsFromElement(summaryEl: HTMLElement): void {
        const detailsEl = summaryEl.parentElement as HTMLDetailsElement;
        if (!detailsEl?.classList.contains('folder-details')) {
            new Notice('Invalid folder element');
            return;
        }
        
        const wasOpen = detailsEl.open;
        if (!wasOpen) {
            detailsEl.open = true;
            detailsEl.dispatchEvent(new (detailsEl.win as typeof window).Event('toggle'));
        }

        const container = summaryEl.parentElement?.querySelector('.folder-children') as HTMLElement;
        if (!container) {
            new Notice('Could not find the children container.');
            if (!wasOpen) detailsEl.open = false;
            return;
        }

        const items = this.getChildSummaryItems(container);
        if (items.length === 0) {
            new Notice('No sub‑folders or sub-tags to reorder.');
            if (!wasOpen) detailsEl.open = false;
            return;
        }
        if (!wasOpen) {
            detailsEl.open = false;
        }
        this.saveScrollWithAnchor(summaryEl);
        new ReorderItemsModal(this.app, this.plugin, this, items, summaryEl).open();
    }

    /** Called from command palette or other places that only have a path */
    public reorderFolderChildren(folderPath: string): void {
        const summaries = this.containerEl.querySelectorAll<HTMLElement>(
            '.folder-details > .folder-summary'
        );
        let found: HTMLElement | null = null;
        for (const s of Array.from(summaries)) {
            if (s.dataset.path === folderPath) {
                found = s;
                break;
            }
        }
        if (!found) {
            new Notice(`Folder "${folderPath}" not found.`);
            return;
        }
        this.reorderChildItemsFromElement(found);
    }

    public reorderTagChildren(tagName: string): void {
        const summaries = this.containerEl.querySelectorAll<HTMLElement>(
            '.folder-details > .folder-summary'
        );
        let found: HTMLElement | null = null;
        for (const s of Array.from(summaries)) {
            if (s.dataset.tagPath === tagName) {
                found = s;
                break;
            }
        }
        if (!found) {
            new Notice(`Tag "${tagName}" not found.`);
            return;
        }
        this.reorderChildItemsFromElement(found);
    }

    public selectRange(anchorKey: string, targetKey: string) {
        const tree = this.containerEl.querySelector('.portals-tree-container');
        if (!tree) return;

        // Collect every selectable element in the tree
        const elements = Array.from(tree.querySelectorAll<HTMLElement>('[data-path], [data-tag-path]'));
        const orderedKeys: string[] = [];
        const elementMap = new Map<string, HTMLElement>();

        for (const el of elements) {
            const raw = el.dataset.path ?? el.dataset.tagPath;
            if (!raw) continue;
            const itemKey: string = raw;

            orderedKeys.push(itemKey);
            elementMap.set(itemKey, el);
        }

        const startIdx = orderedKeys.indexOf(anchorKey);
        const endIdx   = orderedKeys.indexOf(targetKey);
        if (startIdx === -1 || endIdx === -1) return;

        const from = Math.min(startIdx, endIdx);
        const to   = Math.max(startIdx, endIdx);

        // Clear previous selections without updating the toolbar multiple times
        this.selectedItems.clear();
        this.containerEl.querySelectorAll('.is-selected').forEach(el => el.removeClass('is-selected'));

        // Apply the range selection
        for (let i = from; i <= to; i++) {
            const rangeKey = orderedKeys[i]!;
            this.selectedItems.add(rangeKey);
            const el = elementMap.get(rangeKey);
            el?.classList.add('is-selected');
        }

        this.updateMultiSelectToolbar();
    }

    public rebuildTabBarOrder() {
        // Rebuild from the existing order, not from scratch. The old version
        // emitted "all stacks, then all portals", so any stack operation (create
        // or join) yanked every stack to one end of the bar and pushed the
        // portals behind them.
        const spaces = this.plugin.settings.spaces;
        const stackIds = new Set(this.plugin.settings.portalStacks.map(s => s.id));
        const kept: string[] = [];
        const seen = new Set<string>();

        for (const entry of this.plugin.settings.tabBarOrder ?? []) {
            if (entry.startsWith('stack:')) {
                const id = entry.slice(6);
                if (!stackIds.has(id) || seen.has(entry)) continue;
                seen.add(entry);
                kept.push(entry);
                continue;
            }
            const colon = entry.indexOf(':');
            if (colon === -1) continue;
            const type = entry.slice(0, colon);
            const path = entry.slice(colon + 1);
            const space = spaces.find(s => s.type === type && s.path === path);
            // A portal that joined a stack now renders inside that stack.
            if (!space || space.stackId || seen.has(entry)) continue;
            seen.add(entry);
            kept.push(entry);
        }

        // Anything the order has not seen yet goes to the end, in its own order.
        for (const stack of this.plugin.settings.portalStacks) {
            const entry = `stack:${stack.id}`;
            if (!seen.has(entry)) { seen.add(entry); kept.push(entry); }
        }
        for (const space of spaces) {
            if (space.stackId) continue;
            const entry = `${space.type}:${space.path}`;
            if (!seen.has(entry)) { seen.add(entry); kept.push(entry); }
        }

        this.plugin.settings.tabBarOrder = kept;
    }

    public createNewStackWithPortal(space: SpaceConfig) {
        const stackId = `stack-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const stackName = space.displayName || (space.type === 'folder' 
            ? space.path.split('/').pop() || space.path 
            : space.path);
        const newStack: PortalStack = {
            id: stackId,
            name: stackName,
            collapsed: false,
            order: this.plugin.settings.portalStacks.length,
            color: 'transparent',
        };
        
        this.plugin.settings.portalStacks.push(newStack);
        space.stackId = stackId;
        // The new stack takes the place of its first portal, instead of being
        // appended to the end of the bar.
        const order = this.plugin.settings.tabBarOrder ?? [];
        const entry = `${space.type}:${space.path}`;
        const at = order.indexOf(entry);
        if (at !== -1) order[at] = `stack:${stackId}`;
        this.rebuildTabBarOrder();
        void this.plugin.saveSettings('chrome', { reason: 'tab changed' });
    }

    private renderStackHeader(parent: HTMLElement, stack: PortalStack) {
        const header = parent.createDiv({ cls: 'portals-tab portals-stack-header-tab' });
        if (!stack.collapsed){
            header.classList.add('is-expanded');
        } else {
            header.classList.remove('is-expanded');
        }
        header.dataset.stackId = stack.id;

        const iconSpan = header.createSpan({ cls: 'portals-tab-icon' });
        const stackKey = `stack:${stack.id}`;
        this.plugin.renderCustomIcon(iconSpan, stackKey, 'stack');
        if (this.plugin.settings.stackIconAccent) {
            iconSpan.classList.add('has-accent');
        } else {
            iconSpan.classList.remove('has-accent');
        }

        if (!this.plugin.settings.hideStackNames) {
            header.createSpan({ cls: 'portals-stack-name', text: stack.name });
        }

        const showCount = this.plugin.settings.showStackCount;
        if (showCount === 'always' || (showCount === 'collapsed' && stack.collapsed)) {
            const portalCount = this.plugin.settings.spaces.filter(s => s.stackId === stack.id).length;
            header.createSpan({ cls: 'portals-stack-count', text: `${portalCount}` });
        }

        if (!this.plugin.settings.hideStackNames) {
            const stackIconPos = this.plugin.settings.stackIconPosition;
            if (stackIconPos === 'right') {
                header.setAttribute('stack-icon-position', 'right');
            } else {
                header.removeAttribute('stack-icon-position');
            }
        }
        
        // Click to toggle collapse (re-render)
        header.addEventListener('click', (e) => {
            e.stopPropagation();

            // if accordion mode is on... 
            if (this.plugin.settings.stackAutoCollapse && stack.collapsed) {
                for (const otherStack of this.plugin.settings.portalStacks ) {
                    if (otherStack.id !== stack.id) {
                        otherStack.collapsed = true
                    }
                }
            }
            stack.collapsed = !stack.collapsed;
            void this.plugin.saveSettings('chrome', { reason: 'tab changed' });
        });

        // Context menu for stack management
        header.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            ContextMenuFactory.showStackHeaderMenu(this, stack, e);
        });

        // Tooltip on hover if name is long (optional)
        if (!Platform.isMobile) {
            if (this.plugin.settings.hideStackNames) {
            this.attachTooltip(header, stack.name);
            }
        }
    }

     private async updateTabBarOrderFromDOM(tabBar: HTMLElement) {
        const newOrder: string[] = [];
        const children = Array.from(tabBar.children);
        for (const child of children) {
            const el = child as HTMLElement;
            if (el.classList.contains('portals-tab')) {
                const type = el.dataset.type as 'folder' | 'tag';
                const path = el.dataset.path;
                if (type && path) {
                    newOrder.push(`${type}:${path}`);
                }
            } else if (el.classList.contains('portals-stack-group')) {
                const stackId = el.dataset.stackId;
                if (stackId) newOrder.push(`stack:${stackId}`);
            }
        }
        if (JSON.stringify(newOrder) !== JSON.stringify(this.plugin.settings.tabBarOrder)) {
            this.plugin.settings.tabBarOrder = newOrder;
            await this.plugin.saveSettings('chrome', { reason: 'tab order changed' });
        }
    }


    private renderPortalTab(parent: HTMLElement, space: SpaceConfig) {
        const tab = parent.createDiv({ cls: 'portals-tab' });
        if (space.path === '/') {
            tab.addClass('portals-tab-pinned');
            if (this.plugin.settings.tabColorEnabled && space.color && space.color !== 'transparent') {
                tab.setCssProps({ '--tab-pinned-color': space.color });
            } else {
                tab.setCssProps({ '--tab-pinned-color': '' });
            }
        }

        if (this.plugin.settings.showQuickTabNumbersOnTabs && typeof space.quickTabNumber === 'number') {
            tab.addClass('portals-tab-has-number');
            const quickTabBadge = tab.createSpan({ cls: 'portals-quick-tab-badge' });
            quickTabBadge.setText(`${space.quickTabNumber}`);
        }

        if (space.stackId) {
            tab.dataset.stackId = space.stackId;
            tab.addClass('portals-tab-stacked');
        }

        const isActive = (space.path === this.plugin.settings.selectedSpace?.path && space.type === this.plugin.settings.selectedSpace?.type);
        if (isActive) tab.addClass('is-active');

        if (this.plugin.settings.tabColorEnabled && space.color && space.color !== 'transparent') {
            if (isActive) {
                tab.setCssProps({ '--tab-active-color': space.color });
            } else {
                tab.setCssProps({ '--tab-active-color': '' });
            }
        } else {
            tab.setCssProps({ '--tab-active-color': '' });
        }
        tab.dataset.path = space.path;
        tab.dataset.type = space.type;

        const compositeKey = `${space.type}:${space.path}`;
        if (space.icon) {
            const iconSpan = tab.createSpan({ cls: 'portals-tab-icon' });
            const defaultIcon = space.icon || (space.type === 'folder' ? 'folder-simple' : 'tag');
            this.plugin.renderCustomIcon(iconSpan, compositeKey, defaultIcon);
        }

        this.syncTabName(tab, space, isActive);

        if (this.plugin.settings.tabNameDisplay !== 'none') {
            const tabIconPos = this.plugin.settings.tabIconPosition;
            if (tabIconPos === 'left') {
                tab.setAttribute('tab-icon-position', 'left');
            } else {
                tab.removeAttribute('tab-icon-position');
            }
        }
        

        tab.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            if (this.isDraggingTab) return;
            ContextMenuFactory.showPortalTabMenu(this, space, e);
        });

        tab.addEventListener('click', () => {
            this.activeGroupTag = null;
            this.hideTooltip(0);
            if (this.plugin.settings.activeSplitTab === 'context-notes') {
                const renderer = getContextRenderer(this);
                if (renderer) renderer.saveScroll();
            }
            this.plugin.settings.previousSelectedSpace = this.plugin.settings.selectedSpace 
                ? { 
                    path: this.plugin.settings.selectedSpace.path, 
                    type: this.plugin.settings.selectedSpace.type 
                } : null;
            
            this.plugin.settings.selectedSpace = {
                path: space.path,
                type: space.type
            };      

            // Context-notes follows the selected portal (and the active file);
            // a tree-only portal switch must refresh both side panels, not just
            // the right one. Without this the left panel stayed on the previous
            // portal's note until its tab was rebuilt.
            if (this.plugin.settings.activeSplitTab === 'context-notes') {
                const secondaryPanel = this.containerEl.querySelector('.portals-secondary-panel');
                if (secondaryPanel instanceof HTMLElement) {
                    void this.renderSplitTabContent(secondaryPanel, 'context-notes');
                }
            }
            this.plugin.refreshAltRightPanelContent('context-notes');
                

            // Switching portals changes the tree and the active tab only: the tab
            // bar, side panel and floating buttons are unaffected.
            this.refreshActiveTabVisuals();
            const spaceKey = `${space.type}:${space.path}`;
            this.scrollAnchor = null;
            // Instant restore: no smooth scrolling, just land where you left off.
            this.scrollToRestore = this.spaceScrollCache.get(spaceKey) ?? 0;

            // A click is interactive: render now instead of waiting out the bus
            // quiet period, then persist afterwards so disk I/O stays off the
            // critical path.
            this.plugin.renderBus.invalidate('tree:structure', {
                afterMs: 0,
                skipScrollSave: true,
                reason: 'portal switched',
            });
            this.plugin.renderBus.flush();

            const activeTab = this.containerEl.querySelector<HTMLElement>('.portals-tab.is-active');
            activeTab?.scrollIntoView({ behavior: 'auto', block: 'nearest', inline: 'center' });

            void this.plugin.saveData(this.plugin.settings);
        });
    }

    public updateMultiSelectToolbar() {
        const splitContainer = this.containerEl.querySelector('.portals-split-container');
        if (!splitContainer) return;

        // Remove existing toolbar
        if (this.multiSelectToolbar) {
            this.multiSelectToolbar.remove();
            this.multiSelectToolbar = null;
            this.hideTooltip(0);
        }

        if (this.selectedItems.size === 0) return;
        const selectedKeys = Array.from(this.selectedItems);
        const hasTagKeys = selectedKeys.some(key => key.startsWith('tag:'));
        const hasProtectedFolderKeys = selectedKeys.some(key =>
            !key.startsWith('tag:') && isProtectedPortalFolderPath(key, this.plugin.settings.spaces)
        );
        const isPortalHeaderOnly = selectedKeys.length === 1 && (
            selectedKeys[0] === '/' ||
            this.plugin.settings.spaces.some(space =>
                (space.type === 'folder' && space.path === selectedKeys[0]) ||
                (space.type === 'tag' && `tag:${space.path}` === selectedKeys[0])
            )
        );

        // Create toolbar
        const toolbar = splitContainer.createDiv({ cls: 'portals-multiselect-toolbar' });
        this.multiSelectToolbar = toolbar;

        if (!hasTagKeys && !hasProtectedFolderKeys) {
            const deleteBtn = toolbar.createEl('button', { cls: 'clickable-icon' });
            this.attachTooltip(deleteBtn, 'Delete selected');
            this.plugin.renderPluginIcon(deleteBtn, 'trash');
            deleteBtn.addClass('portals-delete-btn-warn');
            deleteBtn.addEventListener('click', () => { void PortalsActions.deleteSelectedItems(this.app, this.plugin, this); });

            const folderBtn = toolbar.createEl('button', { cls: 'clickable-icon' });
            this.attachTooltip(folderBtn, 'Create folder from selected');
            this.plugin.renderPluginIcon(folderBtn, 'folder-plus');
            folderBtn.addEventListener('click', () => { void PortalsActions.createFolderFromSelected(this.app, this.plugin, this); });
        }

        // Moving a portal folder (or its ancestor) is allowed: the rename
        // migration rewrites portal paths and path-keyed preferences.
        const canMoveSelection = !hasTagKeys && selectedKeys.some(key => key !== '/');
        if (canMoveSelection) {
            const moveBtn = toolbar.createEl('button', { cls: 'clickable-icon' });
            this.attachTooltip(moveBtn, 'Move selected');
            this.plugin.renderPluginIcon(moveBtn, 'arrow-square-out');
            moveBtn.addEventListener('click', () => { void PortalsActions.moveSelectedItemsToFolder(this.app, this.plugin, this); });
        }

        // Reset colors button
        const resetColorBtn = toolbar.createEl('button', { cls: 'clickable-icon' });
        this.attachTooltip(resetColorBtn, 'Reset colors');
        this.plugin.renderPluginIcon(resetColorBtn, 'palette');
        resetColorBtn.addEventListener('click', () => { void this.resetColorsForSelected(); });

        // Reset icons button
        const resetIconBtn = toolbar.createEl('button', { cls: 'clickable-icon' });
        this.attachTooltip(resetIconBtn, 'Reset icons');
        this.plugin.renderPluginIcon(resetIconBtn, 'image');
        resetIconBtn.addEventListener('click', () => { void this.resetIconsForSelected(); });

        // frontmatter edit modal
        const hasMarkdown =  Array.from(this.selectedItems).some(key => {
            const f = this.app.vault.getAbstractFileByPath(key);
            return f instanceof TFile && f.extension === 'md';
        })
        if (hasMarkdown) {
            const fmBtn = toolbar.createEl('button', { cls: 'clickable-icon' });
            this.attachTooltip(fmBtn, 'Edit frontmatter');
            this.plugin.renderPluginIcon(fmBtn, 'list-plus');
            fmBtn.addEventListener('click', () => this.showBulkFrontmatterModal(this.doc));
        }

        // Hide button
        if (!isPortalHeaderOnly && !hasProtectedFolderKeys) {
            const hideBtn = toolbar.createEl('button', { cls: 'clickable-icon' });
            this.attachTooltip(hideBtn, 'Hide items');
            this.plugin.renderPluginIcon(hideBtn, 'eye-slash');
            hideBtn.addEventListener('click', () => { void this.hideSelectedItems(); });
        }

        // Preview toggle for files only
        if (!isPortalHeaderOnly && !hasProtectedFolderKeys && this.plugin.settings.showFilePreview) {
            const previewBtn = toolbar.createEl('button', { cls: 'clickable-icon' });
            this.attachTooltip(previewBtn, 'Toggle preview');
            this.plugin.renderPluginIcon(previewBtn, 'plus-minus')
            previewBtn.addEventListener('click', () => {
                this.saveTreeScroll();
                for (const path of this.selectedItems) {
                    FileItemFactory.toggleFilePreview(this.plugin, path, this.previewsCollapsed);
                }
                this.renderContent();
                this.clearSelection();
            });
        }

        const clearBtn = toolbar.createEl('button', { cls: 'clickable-icon' });
        this.attachTooltip(clearBtn, 'Clear selection');
        this.plugin.renderPluginIcon(clearBtn, 'x');
        clearBtn.addEventListener('click', () => this.clearSelection());

        toolbar.createSpan({ cls: 'portals-selection-count', text: `${this.selectedItems.size}` });

        // Insert the toolbar before the splitter
        const splitter = splitContainer.querySelector('.portals-splitter');
        if (splitter) {
            splitContainer.insertBefore(toolbar, splitter);
        } else {
            splitContainer.appendChild(toolbar);
        }
    }

    public reapplySelectionHighlights(): void {
        if (this.selectedItems.size === 0) {
            this.updateMultiSelectToolbar();
            return;
        }

        const tree = this.containerEl.querySelector('.portals-tree-container');
        if (!tree) return;

        const presentKeys = new Set<string>();
        tree.querySelectorAll<HTMLElement>('[data-path], [data-tag-path]').forEach(el => {
            const key = el.dataset.path || el.dataset.tagPath || '';
            if (key) presentKeys.add(key);
        });

        for (const key of Array.from(this.selectedItems)) {
            if (!presentKeys.has(key)) {
                this.selectedItems.delete(key);
            }
        }

        tree.querySelectorAll<HTMLElement>('[data-path], [data-tag-path]').forEach(el => {
            const key = el.dataset.path || el.dataset.tagPath || '';
            if (this.selectedItems.has(key)) {
                el.addClass('is-selected');
            }
        });
        if (this.rangeSelectionAnchor && !presentKeys.has(this.rangeSelectionAnchor)) {
            this.rangeSelectionAnchor = null;
        }

        this.updateMultiSelectToolbar();
    }

    public addHoverPreview(el: HTMLElement, filePath: string) {
        // only enable if page preview makes sense (ignore URLs.. etc)
        if (!filePath || filePath.startsWith('http')) return;

        el.addEventListener('mouseover', (e) => {
            if (!Platform.isMobile && (e.ctrlKey || e.metaKey)) {
                this.app.workspace.trigger('hover-link', {
                    event: e,
                    source: 'portals-view',
                    hoverParent: this,
                    targetEl: el,
                    linktext: filePath,
                    sourcePath: filePath
                });
            }
        });

        el.addEventListener('mouseleave', () => {
            this.app.workspace.trigger('hover-link', {
                event: new (el.win as typeof window).MouseEvent('mouseleave'),
                source: 'portals-view',
                hoverParent: this,
                targetEl: el,
                linktext: filePath,
                sourcePath: filePath
            });
        });
    }

    public showAddPortalModal(doc?: Document) {
        new AddPortalModal(this.app, this.plugin, (path: string, type: 'folder' | 'tag') => {
            if (this.plugin.settings.spaces.some(s => s.path === path && s.type === type)) {
                new Notice('This portal already exists.');
                return;
            }
            this.plugin.settings.spaces.push({
                path,
                type,
                icon: type === 'folder' ? 'folder-simple' : 'tag',
                color: 'transparent'
            });
            if (this.plugin.settings.spaces.length === 1 && !this.plugin.settings.pinVaultRoot) {
                this.plugin.settings.selectedSpace = { path, type };
            }
            // The first portal also decides what the tree shows.
            const first = this.plugin.settings.spaces.length === 1;
            void this.plugin.saveSettings(first ? 'all' : 'chrome', { reason: 'portal added' });
        }, doc ?? this.doc).open();
    }

    public showRemovePortalModal(doc?: Document) {
        const spaces = this.plugin.settings.spaces;
        if (spaces.length === 0) {
            new Notice('No portals to remove.');
            return;
        }
        new RemovePortalModal(this.app, this.plugin, (space: SpaceConfig) => {
            this.plugin.settings.spaces = this.plugin.settings.spaces.filter(s => s !== space);    
       
            if (this.plugin.settings.selectedSpace?.path === space.path && this.plugin.settings.selectedSpace?.type === space.type) {
                this.plugin.settings.selectedSpace = this.plugin.settings.spaces[0] 
                    ? { path: this.plugin.settings.spaces[0].path, type: this.plugin.settings.spaces[0].type }
                    : null;
            }
            const compositeKey = `${space.type}:${space.path}`;
            this.spaceScrollCache.delete(compositeKey);
            // The stack may now be empty and must not outlive its last portal.
            this.plugin.pruneEmptyStacks();
            this.plugin.forgetPortalPreferences(compositeKey);
            if(!space.stackId) {
                this.plugin.settings.tabBarOrder = this.plugin.settings.tabBarOrder.filter(entry => entry !== compositeKey);
            }

            void this.plugin.saveSettings();
            new Notice(`Removed portal: ${space.path}`);
        }, doc ?? this.doc).open();
    }
    
    public showSidePortalConfig(doc?: Document) {
        new SidePortalModal(this.app, this.plugin, (left, right) => {
            void this._handleSidePortalConfigSave(left, right);
        }, doc ?? this.doc).open();
    }

    public async _handleSidePortalConfigSave(left: string[], right: string[]) {
        this.plugin.settings.splitViewTabs = left;
        this.plugin.settings.alternateSideTabs = right;

        if (!left.includes(this.plugin.settings.activeSplitTab)) {
            this.plugin.settings.activeSplitTab = left[0] || 'recent';
        }
        if (right.length && !right.includes(this.plugin.settings.alternateActiveTab)) {
            this.plugin.settings.alternateActiveTab = right[0] ?? '';
        } else if (!right.length) {
            this.plugin.settings.alternateActiveTab = '';
        }

        await this.plugin.saveSettings();
        const altLeaves = this.app.workspace.getLeavesOfType(VIEW_TYPE_ALT_SIDE_PANEL);
        for (const leaf of altLeaves) {
            if (leaf.view instanceof AltSidePanelView) {
                leaf.view.refresh();
            }
        }
    }

    public async hideItem(key: string, silent = false) {
        this.plugin.settings.hiddenItems[key] = true;
        await this.plugin.saveSettings('tree:structure', { reason: 'hidden items changed' });
        this.plugin.refreshSidePortal('hidden');
        this.plugin.refreshAltRightPanelContent('hidden');
        if (!silent) new Notice('Item hidden');
    }

    public async unhideItem(key: string) {
        delete this.plugin.settings.hiddenItems[key];
        await this.plugin.saveSettings('tree:structure', { reason: 'hidden items changed' });
        this.plugin.refreshSidePortal('hidden');
        this.plugin.refreshAltRightPanelContent('hidden');
        new Notice(`Unhidden: ${key}`);
    }

    public async unhideAllItems() {
        this.plugin.settings.hiddenItems = {};
        await this.plugin.saveSettings('tree:structure', { reason: 'hidden items changed' });
        this.plugin.refreshSidePortal('hidden');
        this.plugin.refreshAltRightPanelContent('hidden');
        new Notice('All items unhidden');
    }

    private async hideSelectedItems() {
        const keys = Array.from(this.selectedItems).filter(key =>
            key !== '/' && !isProtectedPortalFolderPath(key, this.plugin.settings.spaces)
        );
        if (keys.length === 0) return;

        for (const key of keys) {
            this.plugin.settings.hiddenItems[key] = true;
        }
        await this.plugin.saveSettings('tree:structure', { reason: 'hidden items changed' });
        this.plugin.refreshSidePortal('hidden');
        this.plugin.refreshAltRightPanelContent('hidden');
        this.clearSelection();
        new Notice(`Hidden ${keys.length} item(s)`);
    }

    private isFileView(view: View): view is View & { file: TFile } {
        return 'file' in view && (view as { file?: unknown }).file instanceof TFile;
    }

    public getOpenFilePaths(): Set<string> {
        const openFiles = new Set<string>();
        const viewTypes = ['markdown', 'canvas', 'image', 'pdf', 'audio', 'video', 'bases', 'fountain', 'excalidraw'];
        for (const type of viewTypes) {
            for (const leaf of this.app.workspace.getLeavesOfType(type)) {
                if (this.isFileView(leaf.view)) {
                    openFiles.add(leaf.view.file.path);
                }
            }
        }
        return openFiles;
    }

    public toggleFloatingButtonsCollapse(e: MouseEvent) {
        e.preventDefault();
        const el = e.currentTarget as HTMLElement;
        el.blur();

        this.plugin.settings.floatingButtonsCollapsed = !this.plugin.settings.floatingButtonsCollapsed;
        void this.plugin.saveData(this.plugin.settings);
        this.plugin.renderBus.invalidate('tree:structure', { reason: 'floating buttons toggled' });
    }

    private isSidePanelEnabled(): boolean {
        const globalEnabled = this.plugin.settings.sidePanelEnabled;
        const disabledOnMobile = Platform.isMobile && this.plugin.settings.disableSidePanelOnMobile;
        return globalEnabled && !disabledOnMobile;
    }

    public renamePortal(space: SpaceConfig, doc?: Document) {
        this.saveTreeScroll();
        const currentDisplay = space.displayName || this.getDefaultSpaceName(space);
        new RenamePortalModal(this.app, currentDisplay, (newName) => {
            if (newName && newName.trim()) {
                space.displayName = newName.trim();
            } else {
                delete space.displayName;
            }
            void this.plugin.saveSettings('chrome', { reason: 'tab changed' });
        }, undefined, doc ?? this.doc).open();
    }

    public resetPortalName(space: SpaceConfig) {
        this.saveTreeScroll();
        delete space.displayName;
        void this.plugin.saveSettings('chrome', { reason: 'tab changed' });
    }

    private getDefaultSpaceName(space: SpaceConfig): string {
        const vaultName = this.app.vault.getName();
        if (space.type === 'folder') {
            if (space.path === '/') return vaultName;
            const folder = this.app.vault.getAbstractFileByPath(space.path);
            return folder instanceof TFolder ? folder.name : space.path;
        } else {
            return '#' + space.path;
        }
    }

    public collapseAllFolders() {
        (async () => {
            const currentSpace = this.plugin.settings.selectedSpace;
            if (!currentSpace) return;

            this.scrollAnchor = null;
            this.scrollToRestore = 0;

            if (currentSpace.type === 'folder') {
            this.plugin.settings.openFolders = [currentSpace.path];
            await this.plugin.saveData(this.plugin.settings);
            this.renderContent();
        } else if (currentSpace.type === 'tag') {
            // Persist the collapse; setting details.open alone would be undone on
            // the next render from the saved expansion arrays.
            const tagName = currentSpace.path;
            this.plugin.settings.expandedGroups[tagName] = [];
            this.plugin.settings.expandedTagHierarchy[tagName] = [];
            await this.plugin.saveData(this.plugin.settings);
            this.renderContent();
        }
        })().catch(err => console.error('Error collapsing folders:', err));
    }

    constructor(leaf: WorkspaceLeaf, plugin: PortalsPlugin) {
        super(leaf);
        this.plugin = plugin;
    }

    getViewType(): string {
        return VIEW_TYPE_PORTALS;
    }

    getDisplayText(): string {
        return 'Portals';
    }

    getIcon(): string {
        return 'folder-tree';
    }

    // Drop cached positions for portals that no longer exist, including ones
    // removed by a folder rename.
    private pruneSpaceScrollCache(): void {
        const live = new Set(this.plugin.settings.spaces.map(s => `${s.type}:${s.path}`));
        for (const key of [...this.spaceScrollCache.keys()]) {
            if (!live.has(key)) this.spaceScrollCache.delete(key);
        }
    }

    async onOpen() {
        this.pruneSpaceScrollCache();
        this.render();

        this.containerEl.addEventListener('mousedown', (e: MouseEvent) => {
            if (e.button ===1) {
                e.preventDefault();
            }
        });

        this.registerEvent(this.app.workspace.on('file-open', (file) => {
            if (!this.renaming) {
                this.updateActiveFileDots(file);
            }
        }));
        this.registerEvent(this.app.workspace.on('layout-change', () => {
            if (!this.renaming){
                this.refreshRecentTab();
            }
        }));

        this.registerDomEvent(this.doc, 'keydown', (e: KeyboardEvent) => {
            if (e.key !== 'Escape') return;
            if (this.renaming) return;
            if (this.selectedItems.size === 0) return;
            const activeEl = this.doc.activeElement;
            if (activeEl instanceof HTMLElement &&
                activeEl.closest('.modal-container, .modal, .prompt')
            ) return;
            e.preventDefault();
            e.stopPropagation();
            this.clearSelection();
        });

        this.registerDomEvent(this.containerEl, 'scroll', (e) => {
            const target = e.target as HTMLElement | null;
            if (!target?.classList?.contains('portals-tree-container')) return;
            if (!target.isConnected) return;
            // Emptying the tree mid-rebuild fires a scroll to 0; writing that
            // would overwrite the position we are about to restore.
            if (target.classList.contains('portals-is-rebuilding')) return;
            // Scroll events from a rebuild are dispatched a frame later than the
            // DOM change, so the class alone is not enough: a trailing reset to 0
            // would overwrite the position we just restored.
            if (performance.now() < this.scrollCaptureResumeAt) return;
            const space = this.plugin.settings.selectedSpace;
            if (!space) return;
            const key = `${space.type}:${space.path}`;
            if (key !== this.lastRenderedSpaceKey) return;
            this.spaceScrollCache.set(key, target.scrollTop);
        }, { capture: true });

        // Bound to a click on a summary, not to the 'toggle' event. A build sets the
        // `open` attribute on connected <details> elements, which fires toggle
        // events of its own — indistinguishable by timing, and they were collapsing
        // the whole tree on every render and on startup.
        this.registerDomEvent(this.contentEl, 'click', (e: MouseEvent) => {
            if (!this.plugin.settings.autoCollapseTree) return;
            const summary = (e.target as HTMLElement | null)?.closest?.('.folder-summary');
            if (!summary) return;
            const target = summary.parentElement as HTMLDetailsElement | null;
            if (!target?.classList.contains('folder-details')) return;

            const treeContainer = this.containerEl.querySelector('.portals-tree-container') as HTMLElement;
            if (!treeContainer) return;

            const targetRect = target.getBoundingClientRect();
            const containerRect = treeContainer.getBoundingClientRect();
            const offsetBefore = targetRect.top - containerRect.top;

            // After the click has flipped the row open, collapse its siblings.
            this.win.requestAnimationFrame(() => {
                if (!target.open) return;
                const openDetails = this.containerEl.querySelectorAll<HTMLDetailsElement>('.folder-details[open]');
                openDetails.forEach(details => {
                    if (details === target) return;
                    if (details.contains(target)) return;
                    if (target.contains(details)) return;
                    // Mark before closing so the row's own listener does not persist
                    // this programmatic collapse as the user's choice.
                    details.dataset.autoCollapsed = '1';
                    details.open = false;
                });

                const newRect = target.getBoundingClientRect();
                const newContainerRect = treeContainer.getBoundingClientRect();
                const offsetAfter = newRect.top - newContainerRect.top;
                treeContainer.scrollTop += offsetAfter - offsetBefore;
            });
        }, { capture: true });

        // Global drag listeners (auto-cleaned on view close)
        this.registerDomEvent(this.doc, 'mousemove', this.handleDragMove);
        this.registerDomEvent(this.doc, 'touchmove', this.handleDragMove, { passive: false });
        this.registerDomEvent(this.doc, 'mouseup', this.handleDragEnd);
        this.registerDomEvent(this.doc, 'touchend', this.handleDragEnd);
        await Promise.resolve()
    }

    async onClose() {

        if (this._activeOutsideClickListener) {
            this.doc.removeEventListener('mousedown', this._activeOutsideClickListener);
            this._activeOutsideClickListener = null;
        }
        this.renaming = false;
        this.isDraggingTab = false;
        this.isDraggingSplitter = false;
        this.doc.body.classList.remove('portals-dragging');
        this.containerEl.removeClass('portals-renaming-active');

        if (this.dragMoveRaf) {
            this.win.cancelAnimationFrame(this.dragMoveRaf);
            this.dragMoveRaf = null;
        }

        if (this.tooltipEl) {
            this.tooltipEl.remove();
            this.tooltipEl = null;
        }
        if (this.tooltipTimeout) {
            this.win.clearTimeout(this.tooltipTimeout);
            this.tooltipTimeout = null;
        }
        if (this.tooltipShowTimeout) {
            this.win.clearTimeout(this.tooltipShowTimeout);
            this.tooltipShowTimeout = null;
        }

       // Clean up all Sortable instances
        if (this.sortableInstances) {
            this.sortableInstances.forEach(s => s.destroy());
            this.sortableInstances = [];
            this.tabBarSortables = [];
        }

        this.scrollToRestore = null;

        this.fileElementMap.clear();
        destroySidePanelRenderer(this);
        this.clinicRenderer?.destroy();
        this.clinicRenderer = null;
        destroContextRenderer(this);

        await Promise.resolve();
    }

    private getTooltipEl(doc: Document = this.doc): HTMLElement {
        if (this.tooltipEl && this.tooltipEl.ownerDocument !== doc) {
            this.tooltipEl.remove();
            this.tooltipEl = null;
        }
        if (!this.tooltipEl) {
            this.tooltipEl = doc.body.createDiv({ cls: 'portals-tooltip' });
        }
        return this.tooltipEl;
    }

    public showTooltip(text: string, target: HTMLElement, delay: number = 0, preferred: 'above' | 'below' | 'right' | 'left' = 'below') {
        if (delay > 0) {
            if (this.tooltipShowTimeout) this.win.clearTimeout(this.tooltipShowTimeout);
            this.tooltipShowTimeout = this.win.setTimeout(() => {
                this.tooltipShowTimeout = null;
                if (!target.isConnected) return;
                this.showTooltip(text, target, 0, preferred);
            }, delay);
            return;
        }
        if (this.tooltipTimeout) {
            this.win.clearTimeout(this.tooltipTimeout);
            this.tooltipTimeout = null;
        }
        const tooltip = this.getTooltipEl(target.doc);
        tooltip.setText(text);
        tooltip.classList.remove('portals-tooltip-below', 'portals-tooltip-above', 'portals-tooltip-right', 'portals-tooltip-left', 'is-visible');
        
        void tooltip.offsetWidth;
        const tooltipWidth = tooltip.offsetWidth;
        const tooltipHeight = tooltip.offsetHeight;
        const targetRect = target.getBoundingClientRect();
        const gap = 6;
        const centerX = targetRect.left + targetRect.width / 2;

        switch (preferred) {
            case 'below':
                tooltip.setCssProps({
                    top: `${targetRect.bottom + gap}px`,
                    left: `${centerX - tooltipWidth / 2}px`,
                });
                break;
            case 'above':
                tooltip.setCssProps({
                    top: `${targetRect.top - tooltipHeight - gap}px`,
                    left: `${centerX - tooltipWidth / 2}px`,
                });
                break;
            case 'right':
                tooltip.setCssProps({
                    top: `${targetRect.top + targetRect.height / 2 - tooltipHeight / 2}px`,
                    left: `${targetRect.right + gap}px`,
                });
                break;
            case 'left':
                tooltip.setCssProps({
                    top: `${targetRect.top + targetRect.height / 2 - tooltipHeight / 2}px`,
                    left: `${targetRect.left - tooltipWidth - gap}px`,
                });
                break;
        }
        
        tooltip.classList.add(`portals-tooltip-${preferred}`);
        tooltip.classList.add('is-visible');
    }

    public hideTooltip(delay = 0) {
        if (this.tooltipShowTimeout) {
            this.win.clearTimeout(this.tooltipShowTimeout);
            this.tooltipShowTimeout = null;
        }
        if (this.tooltipTimeout) {
            this.win.clearTimeout(this.tooltipTimeout);
            this.tooltipTimeout = null;
        }
        if (delay > 0) {
            this.tooltipTimeout = this.win.setTimeout(() => {
                this.tooltipTimeout = null;
                this.tooltipEl?.classList.remove('is-visible');
            }, delay);
        } else {
            this.tooltipEl?.classList.remove('is-visible');
        }
    }

    public attachTooltip(el: HTMLElement, text: string, delay: number = 300, preferred: 'above' | 'below' | 'right' | 'left' = 'below'): void {
        el.addEventListener('mouseenter', () => this.showTooltip(text, el, delay, preferred));
        el.addEventListener('mouseleave', () => this.hideTooltip(100));
    }

    //-- New Drag Handler

    private handleDragStart = (e: MouseEvent | TouchEvent) => {
        if (!this.isSidePanelEnabled()) return;
        this.isDraggingSplitter = true;
        const clientY = e instanceof TouchEvent ? e.touches[0]?.clientY : e.clientY;
        const splitterRect = this.currentSplitter?.getBoundingClientRect();
        this.splitterDragOffsetY = clientY !== undefined && splitterRect
            ? Math.min(Math.max(clientY - splitterRect.top, 0), splitterRect.height)
            : 0;
        this.doc.body.classList.add('portals-dragging');
        e.preventDefault();
    };

    private dragMoveRaf: number | null = null;
    private splitterDragOffsetY = 0;

    private handleDragMove = (e: MouseEvent | TouchEvent) => {
        if (!this.isDraggingSplitter) return;
        if (!this.isSidePanelEnabled()) return;
        e.preventDefault();

        const secondaryPanel = this.currentSecondaryPanel;
        const splitter = this.currentSplitter;
        if (!secondaryPanel || !splitter) return;

        const splitContainer = secondaryPanel.closest<HTMLElement>('.portals-split-container');
        if (!splitContainer) return;

        const rect = splitContainer.getBoundingClientRect();
        const clientY = e instanceof TouchEvent ? e.touches[0]?.clientY : e.clientY;
        if (clientY === undefined) return;

        // --- Synchronous height update (immediate feedback) ---
        // Keep the splitter under the pointer (accounting for where it was
        // grabbed) and preserve 50px for both the tree and the side panel.
        const splitterHeight = splitter.getBoundingClientRect().height;
        const offsetY = Math.min(Math.max(this.splitterDragOffsetY, 0), splitterHeight);
        const minHeight = 50;
        const maxHeight = Math.max(minHeight, rect.height - splitterHeight - minHeight);
        const desiredHeight = rect.bottom - (clientY - offsetY) - splitterHeight;
        const newHeight = Math.min(maxHeight, Math.max(minHeight, desiredHeight));
        secondaryPanel.setCssProps({ height: newHeight + 'px '});
        splitter.classList.remove('is-hidden');

        // --- Throttle the rest (settings updates) ---

        if (this.dragMoveRaf) return; // already scheduled

        this.dragMoveRaf = this.win.requestAnimationFrame(() => {
            this.dragMoveRaf = null;
            if (!secondaryPanel || !splitContainer) return;

            // Use stored data to update non‑critical settings
            const COLLAPSE_THRESHOLD = 80;
            const currentHeight = parseFloat(secondaryPanel.style.height);
            if (!this.plugin.settings.secondaryPanelCollapsed && currentHeight > COLLAPSE_THRESHOLD) {
                this.plugin.settings.lastExpandedHeight = currentHeight;
            }
            this.plugin.settings.secondaryPanelCollapsed = false;
            secondaryPanel.classList.remove('is-collapsed');
            const collapseIcon = secondaryPanel.querySelector('.portals-collapse-icon');
            if (collapseIcon) collapseIcon.textContent = '▼';
        });
    };  

    private handleDragEnd = (_e: MouseEvent | TouchEvent) => {
        if (this.dragMoveRaf) {
            this.win.cancelAnimationFrame(this.dragMoveRaf);
            this.dragMoveRaf = null;
        }
        if (this.isDraggingSplitter) {
            this.isDraggingSplitter = false;
            this.doc.body.classList.remove('portals-dragging');
            if (this.isSidePanelEnabled() && this.currentSecondaryPanel) {
                const height = parseFloat(this.currentSecondaryPanel.style.height);
                const minHeight = 50;
                if (height <= minHeight + 10) {
                    this.plugin.settings.secondaryPanelCollapsed = true;
                    this.currentSecondaryPanel.classList.add('is-collapsed');
                    this.currentSecondaryPanel.setCssProps({ height: '42px' });
                    if (this.currentSplitter) {
                        this.currentSplitter?.classList.add('is-hidden');
                    }
                    const collapseIcon = this.currentSecondaryPanel.querySelector('.portals-collapse-icon');
                    if (collapseIcon) collapseIcon.textContent = '▲';
                } else if (Number.isFinite(height)) {
                    // The final move's RAF may have been cancelled by mouseup;
                    // persist the resting height here so the next render matches.
                    this.plugin.settings.secondaryPanelCollapsed = false;
                    if (height > 80) {
                        this.plugin.settings.lastExpandedHeight = height;
                    }
                }
                void this.plugin.saveData(this.plugin.settings);
            }
        }
    };

    //-- ExpandPanel Helper

    private expandPanel() {
        if (!this.isSidePanelEnabled()) return;
        if (this.plugin.settings.secondaryPanelCollapsed) {
            this.plugin.settings.secondaryPanelCollapsed = false;
            const secondaryPanel = this.currentSecondaryPanel;
            if (secondaryPanel) {
                secondaryPanel.setCssProps({
                    height: Math.max(this.plugin.settings.lastExpandedHeight, MIN_EXPANDED_HEIGHT) + 'px',
                });
                secondaryPanel.classList.remove('is-collapsed');
                if (this.currentSplitter) {
                    this.currentSplitter.classList.remove('is-hidden');
                }
                const collapseIcon = secondaryPanel.querySelector('.portals-collapse-icon');
                if (collapseIcon) collapseIcon.textContent = '▼';
            }
            void this.plugin.saveData(this.plugin.settings);
        }
    }

    // True while a rebuild would destroy a node the user is interacting with.
    public isBusy(): boolean {
        // Self-heal a stale rename flag: if the input is gone, nothing is being
        // edited, and a stuck flag would defer every render indefinitely.
        if (this.renaming && !this.containerEl.querySelector('.portals-inline-rename')) {
            this.renaming = false;
        }
        return this.renaming || this.isDraggingTab;
    }

    // Single entry point. 'all' rebuilds the chrome and the tree; 'tree' rebuilds
    // only the selected portal's content.
    render(intent: 'all' | 'tree' = 'all') {
        if (intent === 'tree') {
            this.renderTreeScope();
            return;
        }
        this.renderFullScope();
    }

    // Rebuild the chrome only: portal tab bar and both side strips. The tree and
    // panel contents stay mounted, which is what tab-level settings should touch.
    public renderChrome(): void {
        if (this.isDraggingTab) return;
        this.hideTooltip(0);

        const tabBar = this.containerEl.querySelector<HTMLElement>('.portals-tab-bar');
        const parent = tabBar?.parentElement;
        if (!tabBar || !parent) {
            // Not mounted (or a partial state): fall back to the safe path.
            this.render('all');
            return;
        }
        this.renderTabBar(parent, tabBar);

        const rootColor = (() => {
            if (!this.plugin.settings.pinVaultRoot || !this.plugin.tabColorsDriveSummaries()) return null;
            const rootSpace = this.plugin.settings.spaces.find(s => s.path === '/' && s.type === 'folder');
            const color = rootSpace?.color;
            return color && color !== 'transparent' ? color : null;
        })();

        const header = this.containerEl.querySelector<HTMLElement>('.portals-secondary-header');
        if (header) header.toggleClass('portals-compact-tabs', this.plugin.compactTabsOn());
        const strip = header?.querySelector<HTMLElement>('.portals-split-tabs');
        if (strip) {
            strip.toggleClass('portals-compact-tabs', this.plugin.compactTabsOn());
            updateSideTabs(strip, {
                activeTabId: this.plugin.settings.activeSplitTab,
                rootColor,
                nameDisplay: this.plugin.settings.tabNameDisplay,
                iconPosition: this.plugin.settings.tabIconPosition,
            });
        }

        this.plugin.updateAltSidePanelStrips();
    }

    private renderFullScope() {
        if (this.isDraggingTab) return;
        this.hideTooltip(0);

        if (this.renaming && this._activeOutsideClickListener) {
            this.doc.removeEventListener('mousedown', this._activeOutsideClickListener);
            this._activeOutsideClickListener = null;
            this.renaming = false;
            this.containerEl.removeClass('portals-renaming-active');
        }

        if (!this.plugin.settings.tabBarOrder || this.plugin.settings.tabBarOrder.length === 0) {
            this.rebuildTabBarOrder();
        }
        
        const probe = beginRender('view:all', { detail: 'full rebuild', root: this.containerEl });
        try {
            const viewContent = this.containerEl.children[1] as HTMLElement;
            if (!viewContent) return;
            // Release the panel that owns the current split-content element
            // (journal interval, clinic listeners, etc.) before the element is
            // replaced. Context notes stay cached and are rebound by the panel
            // factory; journal/clinic are recreated below.
            destroySidePanelRenderer(this);
            viewContent.empty();
            const container = viewContent.createDiv('portals-container');

            const spaces = this.plugin.settings.spaces;

            if (spaces.length === 0) {
                container.createEl('p', { text: 'No portals configured. Add some in settings.' });
                return;
            }

            if (this.sortableInstances.length > 0) {
                this.sortableInstances.forEach(s => s.destroy());
                this.sortableInstances = [];
                this.tabBarSortables = [];
            }

            this.renderTabBar(container);

                // --- Split pane layout with tabs ---
                const splitContainer = container.createDiv({ cls: 'portals-split-container' });

                // Main panel (folder/tag tree)
                const mainPanel = splitContainer.createDiv({ cls: 'portals-main-panel' });

                // Tree content area (scrollable)
                const treeContainer = mainPanel.createDiv({ cls: 'portals-tree-container' });
                treeContainer.addClass(`portals-tree-style-${this.plugin.settings.treeStyle}`);
                if (this.plugin.compactTreeOn()) {
                    treeContainer.addClass('portals-compact-tree');
                }
                if (this.plugin.settings.boldFolderNames) {
                    treeContainer.addClass('portals-bold-folders');
                }

                // Splitter (draggable)
                const splitter = splitContainer.createDiv({ cls: 'portals-splitter' });
                this.currentSplitter = splitter;

                // Secondary panel (tabs + content)
                const secondaryPanel = splitContainer.createDiv({ cls: 'portals-secondary-panel' });
                this.currentSecondaryPanel = secondaryPanel;

                // Header with tabs and collapse icon
                const secondaryHeader = secondaryPanel.createDiv({ cls: 'portals-secondary-header' });
                secondaryHeader.toggleClass('portals-compact-tabs', this.plugin.compactTabsOn());

                // Tab container
                const tabContainer = secondaryHeader.createDiv({ cls: 'portals-split-tabs' });
                tabContainer.toggleClass('portals-compact-tabs', this.plugin.compactTabsOn());

                const tabs = this.plugin.settings.splitViewTabs || ['recent'];
                const activeTab = this.plugin.settings.activeSplitTab || 'recent';

                let rootColor: string | undefined;
                if (this.plugin.settings.pinVaultRoot && this.plugin.tabColorsDriveSummaries()) {
                    const rootSpace = spaces.find(s => s.path === '/' && s.type === 'folder');
                    if (rootSpace && rootSpace.color && rootSpace.color !== 'transparent') {
                        rootColor = rootSpace.color;
                    }
                }

                const sideTabSortable = renderSideTabs(tabContainer, this.plugin, {
                    tabs,
                    activeTabId: activeTab,
                    rootColor: rootColor ?? null,
                    nameDisplay: this.plugin.settings.tabNameDisplay,
                    iconPosition: this.plugin.settings.tabIconPosition,
                    compact: this.plugin.compactTabsOn(),
                    showTooltip: (text, el, delay) => this.showTooltip(text, el, delay),
                    hideTooltip: (delay) => this.hideTooltip(delay),
                    onDragStart: () => { this.isDraggingTab = true; },
                    onDragEnd: () => { this.isDraggingTab = false; },
                    onSelect: (tabId) => {
                        this.expandPanel();
                        this.plugin.settings.activeSplitTab = tabId;
                        void this.plugin.saveData(this.plugin.settings);
                        updateSideTabs(tabContainer, {
                            activeTabId: tabId,
                            rootColor: rootColor ?? null,
                            nameDisplay: this.plugin.settings.tabNameDisplay,
                            iconPosition: this.plugin.settings.tabIconPosition,
                        });
                        void this.renderSplitTabContent(secondaryPanel, tabId);
                    },
                    onReorder: (newOrder) => {
                        if (JSON.stringify(newOrder) !== JSON.stringify(this.plugin.settings.splitViewTabs)) {
                            this.plugin.settings.splitViewTabs = newOrder;
                            void this.plugin.saveSettings();
                        }
                    },
                });
                if (sideTabSortable) this.sortableInstances.push(sideTabSortable);

            // 🔽 Scroll active side‑portal tab into view
            const activeSplitTab = tabContainer.querySelector('.portals-split-tab.is-active');
            if (activeSplitTab) {
                this.win.setTimeout(() => {
                    activeSplitTab.scrollIntoView({ behavior: 'auto', block: 'nearest', inline: 'center' });
                }, 0);
            }

            // Collapse icon
            const collapseIcon = secondaryHeader.createSpan({ cls: 'portals-collapse-icon' });
            collapseIcon.textContent = this.plugin.settings.secondaryPanelCollapsed ? '▲' : '▼';

            if (!Platform.isMobile) {
                collapseIcon.addEventListener('mouseenter', () => {
                    if (!this.collapseIconSpecialTooltipShown) {
                        this.showTooltip('Right-click to edit', collapseIcon, 300, 'right');
                        this.collapseIconSpecialTooltipShown = true;
                    }
                });
                collapseIcon.addEventListener('mouseleave', () => this.hideTooltip(100));
            }

            // Content area (collapsible)
            secondaryPanel.createDiv({ cls: 'portals-split-content' });
            const splitContent = secondaryPanel.querySelector('.portals-split-content') as HTMLElement;

            if (this.plugin.settings.treeStyle === 'portals') {
                if (rootColor) {
                    splitContent.setCssProps({ '--space-border-color': rootColor });
                } else {
                    splitContent.setCssProps({ '--space-border-color': '' });
                }
            } else {
                splitContent.setCssProps({ '--space-border-color': '' });
            }

            // Set initial state
            const sidePanelEnabled = this.isSidePanelEnabled();
            const isCollapsed = this.plugin.settings.secondaryPanelCollapsed;
            if (!sidePanelEnabled) {
                secondaryPanel.classList.add('is-disabled');
                splitter.classList.add('is-hidden');
                secondaryPanel.setCssProps({ height: '42px' });
                secondaryPanel.classList.add('is-collapsed');
                const collapseIcon = secondaryHeader.querySelector('.portals-collapse-icon');
                if (collapseIcon) collapseIcon.textContent = '▲';
            } else if (isCollapsed) {
                secondaryPanel.setCssProps({ height: '42px' });
                secondaryPanel.classList.add('is-collapsed');
                splitter.classList.add('is-hidden');
            } else {
                secondaryPanel.setCssProps({
                    height: Math.max(this.plugin.settings.lastExpandedHeight, MIN_EXPANDED_HEIGHT) + 'px',
                });
                secondaryPanel.classList.remove('is-collapsed');
                splitter.classList.remove('is-hidden');
            }

            // Toggle collapse on icon click
            collapseIcon.addEventListener('click', (e) => {
                e.stopPropagation();
                if (!this.isSidePanelEnabled()) return;

                const newCollapsed = !this.plugin.settings.secondaryPanelCollapsed;
                this.plugin.settings.secondaryPanelCollapsed = newCollapsed;
                if (newCollapsed) {
                    secondaryPanel.setCssProps({ height: '42px' });
                    secondaryPanel.classList.add('is-collapsed');
                    splitter.classList.add('is-hidden');
                    collapseIcon.textContent = '▲';
                } else {
                    secondaryPanel.setCssProps({
                        height: Math.max(this.plugin.settings.lastExpandedHeight, MIN_EXPANDED_HEIGHT) + 'px',
                    });
                    secondaryPanel.classList.remove('is-collapsed');
                    splitter.classList.remove('is-hidden');   
                    collapseIcon.textContent = '▼';   
                }
                void this.plugin.saveData(this.plugin.settings);
            });

            // Make splitter draggable (mouse + touch)
            splitter.addEventListener('mousedown', this.handleDragStart);
            splitter.addEventListener('touchstart', this.handleDragStart, { passive: false });

            // right click to side portal modal
            collapseIcon.addEventListener('contextmenu', (e) => {
                e.preventDefault();
                this.showSidePortalConfig(this.doc);
            });


            // Initial content
            if (this.isSidePanelEnabled()){
                void this.renderSplitTabContent(secondaryPanel, activeTab);
            }
            
            // Now put the main panel content (folder tree / tag space) inside treeContainer
            const selectedSpace = spaces.find(s => 
                s.path === this.plugin.settings.selectedSpace?.path && 
                s.type === this.plugin.settings.selectedSpace?.type
            ) || spaces[0];
            if (selectedSpace) {
                this.buildSelectedSpaceContent(treeContainer, selectedSpace, this.getOpenFilePaths());
            }
            const currentSpacekey = selectedSpace ? `${selectedSpace.type}:${selectedSpace.path}`: '';
            const spaceChanged = currentSpacekey !== this.lastRenderedSpaceKey;
            this.lastRenderedSpaceKey = currentSpacekey;
            if (spaceChanged) {
                this.scrollAnchor = null;
                this.scrollToRestore = this.spaceScrollCache.get(currentSpacekey) ?? 0;
            }
            this.restoreTreeScroll();
            // Floating buttons (attached to mainPanel)
            this.renderFloatingButtons(mainPanel);
            this.reapplySelectionHighlights();
        } catch (e) {
            console.error('Portals render error:', e);
        } finally {
            endRender(probe);
        }
    }

    public async renderSplitTabContent(secondaryPanel: HTMLElement, tabId: string) {
        const contentEl = secondaryPanel.querySelector('.portals-split-content') as HTMLElement;
        if (!contentEl) return;

        await renderSidePanelContent(this.app, this.plugin, contentEl, tabId, this);
    }
    
    // Kept as a thin alias so the ~12 existing call sites keep working.
    renderContent() {
        this.render('tree');
    }

    // The button set depends on the active space: folder portals get "New folder",
    // tag portals get "Tag groups". A portal switch is a tree-only render, so
    // without this the previous portal's buttons linger and the tag portal never
    // shows its Tag groups button.
    private renderFloatingButtons(mainPanel: HTMLElement): void {
        mainPanel.querySelectorAll('.portals-floating-btn').forEach(el => el.remove());
        new FloatingButtonsRenderer(this.app, this.plugin, this).render(mainPanel);
    }

    // The tab bar is chrome: it can be rebuilt without touching the tree or
    // the side panels. `replaceTarget` keeps its position in a chrome-only render.
    // Tab-bar sortables are tracked twice: in their own list (so a chrome render
    // can tear them down) and in sortableInstances (so closing the view does).
    // Destroying through both lists is what produced "Cannot set properties of
    // null" — the second destroy ran against an already-detached element.
    private destroyTabBarSortables(): void {
        for (const instance of this.tabBarSortables) {
            const index = this.sortableInstances.indexOf(instance);
            if (index !== -1) this.sortableInstances.splice(index, 1);
            instance.destroy();
        }
        this.tabBarSortables = [];
    }

    private renderTabBar(parent: HTMLElement, replaceTarget?: HTMLElement): void {
        this.destroyTabBarSortables();
        // Tab bar
        const previousScrollLeft = replaceTarget?.scrollLeft ?? 0;
        const tabBar = parent.createDiv({ cls: 'portals-tab-bar' });
        if (replaceTarget?.parentElement === parent) parent.replaceChild(tabBar, replaceTarget);
        else parent.prepend(tabBar);
        tabBar.toggleClass('portals-compact-tabs', this.plugin.compactTabsOn());

        const tabBarItems: TabBarItem[] = [];
        const seenCompositeKeys = new Set<string>();
        const seenStackIds = new Set<string>();

        for (const entry of this.plugin.settings.tabBarOrder) {
            if (entry.startsWith('stack:')) {
                const stackId = entry.slice(6);
                const stack = this.plugin.settings.portalStacks.find(s => s.id === stackId);
                const portals = this.plugin.settings.spaces.filter(s => s.stackId === stackId);
                if (stack) {
                    tabBarItems.push({ type: 'stack-group', stack, portals });
                    seenStackIds.add(stackId);
                }
            } else {
                const colonIndex = entry.indexOf(':');
                if (colonIndex === -1) continue;
                const type = entry.slice(0, colonIndex) as 'folder' | 'tag';
                const path = entry.slice(colonIndex + 1);
                const compositeKey = `${type}:${path}`;
                if (seenCompositeKeys.has(compositeKey)) continue;

                const space = this.plugin.settings.spaces.find(s => s.type === type && s.path === path && !s.stackId);
                if (space) {
                    tabBarItems.push({ type: 'portal', space });
                    seenCompositeKeys.add(compositeKey);
                }
            }
        }
        
        for (const stack of this.plugin.settings.portalStacks) {
            if (!seenStackIds.has(stack.id)) {
                const portals = this.plugin.settings.spaces.filter(s => s.stackId === stack.id);
                tabBarItems.push({ type: 'stack-group', stack, portals });
            }
            
        }
        for (const space of this.plugin.settings.spaces) {
            if (space.stackId) continue;
            const compositeKey = `${space.type}:${space.path}`;
            if (!seenCompositeKeys.has(compositeKey)) {
                tabBarItems.push({ type: 'portal', space });
                seenCompositeKeys.add(compositeKey);
            }
        }

        // render all items 
        for (const item of tabBarItems) {
            if (item.type === 'stack-group') {
                const groupDiv = tabBar.createDiv({ cls: 'portals-stack-group' });
                groupDiv.dataset.stackId = item.stack.id;
                if (item.stack.color && item.stack.color !== 'transparent') {
                    groupDiv.setCssProps({ '--stack-accent-color': item.stack.color });
                }
                if (!item.stack.collapsed) {
                    groupDiv.classList.add('is-expanded');
                } else {
                    groupDiv.classList.remove('is-expanded');
                }

                this.renderStackHeader(groupDiv, item.stack);

                if (!item.stack.collapsed) {
                    for (const space of item.portals) {
                        this.renderPortalTab(groupDiv, space);
                    }
                }

                const stackSortable = new Sortable(groupDiv, {
                    animation: 150,
                    delay: 250,
                    delayOnTouchOnly: true,
                    touchStartThreshold: 5,
                    scrollSensitivity: 30,
                    direction: 'horizontal',
                    draggable: '.portals-tab-stacked',
                    //forceFallback: true,
                    fallbackClass: 'portals-sortable-fallback',
                    onStart: () => {
                        this.isDraggingTab = true;
                    },
                    onEnd: () => {
                        void (async () => {
                            this.win.setTimeout(() => {
                                this.win.requestAnimationFrame(() => {
                                    void (async () => {
                                        const newPortalOrder: SpaceConfig[] = [];
                                        for (const child of Array.from(groupDiv.children)) {
                                            const el = child as HTMLElement;
                                            if (el.classList.contains('portals-tab') && !el.classList.contains('portals-stack-header-tab')) {
                                                const path = el.dataset.path;
                                                const type = el.dataset.type as 'folder' | 'tag';
                                                const space = this.plugin.settings.spaces.find(s => s.path === path && s.type === type);
                                                if (space) {
                                                    space.stackId = item.stack.id;
                                                    newPortalOrder.push(space);
                                                }
                                            }
                                        }
                                        try {
                                            const otherSpaces = this.plugin.settings.spaces.filter(s => s.stackId !== item.stack.id);
                                            const currentOrder = this.plugin.settings.spaces.filter(s => s.stackId === item.stack.id);
                                            if (JSON.stringify(newPortalOrder) !== JSON.stringify(currentOrder)) {
                                                this.plugin.settings.spaces = [...otherSpaces, ...newPortalOrder];
                                                await this.plugin.saveData(this.plugin.settings);
                                            }
                                        } finally {
                                            this.isDraggingTab = false;
                                        }
                                    })();
                                });
                            }, 180);
                        })();
                    }
                });
                this.tabBarSortables.push(stackSortable);
                this.sortableInstances.push(stackSortable);
            } else {
                this.renderPortalTab(tabBar, item.space);
            }
        }

        const unifiedSortable = new Sortable(tabBar, {
            group: 'portals-tab-bar',
            draggable: '.portals-tab:not(.portals-stack-group .portals-tab), .portals-stack-group',
            animation: 150,
            delay: 250,
            delayOnTouchOnly: true,
            touchStartThreshold: 5,
            scrollSensitivity: 30,
            direction: 'horizontal',
            swapThreshold: 0.5,
            invertSwap: true,
            //forceFallback: true,
            fallbackClass: 'portals-sortable-fallback',
            onStart: () => {
                this.isDraggingTab = true;
            },
            onEnd: () => {
                void (async () => {
                    this.win.setTimeout(() => {
                        void (async () => {
                            try {
                                await this.updateTabBarOrderFromDOM(tabBar);
                            } finally {
                                this.isDraggingTab = false;
                            }
                        })();
                    }, 180);
                })();
            }
        });
        this.tabBarSortables.push(unifiedSortable);
        this.sortableInstances.push(unifiedSortable);
                    

        // A chrome render replaces the bar in place, so keep the horizontal
        // position the user had. Set it now, not in a timeout: the bar would
        // otherwise paint once at scrollLeft 0 and jump back on the next frame.
        if (replaceTarget) {
            tabBar.scrollLeft = previousScrollLeft;
        } else {
            // Full render: centre the active tab, after layout settles.
            this.win.setTimeout(() => {
                const activeTab = tabBar.querySelector('.portals-tab.is-active');
                if (activeTab) {
                    activeTab.scrollIntoView({ behavior: 'auto', block: 'nearest', inline: 'center' });
                }
            }, 0);
        }
    }

    private renderTreeScope() {
        if (this.renaming) return;
        this.hideTooltip(0);
        if (this.isDraggingTab) return;
        const openFiles = this.getOpenFilePaths();
        const container = this.containerEl.children[1] as HTMLElement;
        const treeContainer = container.querySelector<HTMLElement>('.portals-tree-container');
        if (!treeContainer) return;

        const probe = beginRender('view:tree', { detail: 'tree rebuild', root: this.containerEl });

        this.scrollCaptureResumeAt = performance.now() + 150;
        treeContainer.addClass('portals-is-rebuilding'); // class to mute flickers
        treeContainer.empty();

        this.fileElementMap.clear();

        const spaces = this.plugin.settings.spaces;
        const selectedSpace = spaces.find(s => 
            s.path === this.plugin.settings.selectedSpace?.path && 
            s.type === this.plugin.settings.selectedSpace?.type
        ) || spaces[0];
        if (!selectedSpace) {
            endRender(probe);
            return;
        }

        this.buildSelectedSpaceContent(treeContainer, selectedSpace, openFiles);
        // Only now is this space what the DOM actually shows.
        const spaceKey = `${selectedSpace.type}:${selectedSpace.path}`;
        this.lastRenderedSpaceKey = spaceKey;
        // Settings like showFilePreview change which floating buttons exist; a
        // tree-only render must rebuild them too, not wait for a portal switch.
        const mainPanel = container.querySelector<HTMLElement>('.portals-main-panel');
        if (mainPanel) this.renderFloatingButtons(mainPanel);
        this.restoreTreeScroll();
        
        treeContainer.removeClass('portals-is-rebuilding');
        
        this.reapplySelectionHighlights();
        endRender(probe);
    }

    // The one place that turns a selected portal into rows. Shared by the full
    // rebuild and the tree-only rebuild so the two paths cannot drift apart.
    private buildSelectedSpaceContent(treeContainer: HTMLElement, selectedSpace: SpaceConfig, openFiles: Set<string>): void {
        if (selectedSpace.type === 'folder') {
            const folder = this.app.vault.getAbstractFileByPath(selectedSpace.path);
            if (folder && folder instanceof TFolder) {
                const totalFirstLevelFolders = folder.children.filter(c => c instanceof TFolder).length;
                const spaceContent = treeContainer.createDiv({ cls: 'portals-space-content' });
                if (this.plugin.tabColorsDriveSummaries() && selectedSpace.color && selectedSpace.color !== 'transparent') {
                    spaceContent.setCssProps({ '--space-border-color': selectedSpace.color });
                } else {
                    spaceContent.setCssProps({ '--space-border-color': '' });
                }
                this.applySpaceBackground(spaceContent, selectedSpace.color);
                this.makeDropTarget(spaceContent, folder, true);
                new FolderTreeRenderer(this.app, this.plugin, this).render(folder, spaceContent, openFiles, selectedSpace.icon, 0, 0, totalFirstLevelFolders);
            } else {
                treeContainer.createEl('p', { text: `Folder not found: ${selectedSpace.path}` });
            }
            return;
        }

        const groupCount = selectedSpace.groupTags?.length ?? 0;
        const spaceContent = treeContainer.createDiv({ cls: 'portals-space-content' });
        if (this.plugin.tabColorsDriveSummaries() && selectedSpace.color && selectedSpace.color !== 'transparent') {
            spaceContent.setCssProps({ '--space-border-color': selectedSpace.color });
        } else {
            spaceContent.setCssProps({ '--space-border-color': '' });
        }
        this.applySpaceBackground(spaceContent, selectedSpace.color);
        new TagTreeRenderer(this.app, this.plugin, this).render(selectedSpace.path, spaceContent, selectedSpace.icon, openFiles, selectedSpace.groupTags, groupCount);
    }

    public refreshRecentTab() {
        const secondaryPanel = this.containerEl.querySelector('.portals-secondary-panel');
        if (!secondaryPanel) return;
        if (this.plugin.settings.activeSplitTab === 'recent') {
            void this.renderSplitTabContent(secondaryPanel as HTMLElement, 'recent');
        }
    }

    private applySpaceBackground(el: HTMLElement, color: string | undefined) {
        const bgColor = color || 'transparent';
        const style = this.plugin.settings.filePaneColorStyle;

        // Remove any previous background classes
        el.removeClass('solid-bg', 'gradient-bg');

        if (style === 'none' || bgColor === 'transparent') {
            el.setCssProps({ '--space-bg-color': '' })
            return;
        }

        el.setCssProps({ '--space-bg-color': bgColor})
        if (style === 'solid') {
            el.addClass('solid-bg');
        } else if (style === 'gradient') {
            el.addClass('gradient-bg');
        }
    }

    public getDisplayName(file: TFile): string {
        if (file.extension === 'md') return file.basename;
        return this.plugin.settings.enableFileExtensionNonMD ? file.basename : file.name;
    }

    public clearSelection() {
        // Remove classes from all selected items
        this.containerEl.querySelectorAll('.file-item.is-selected, .folder-summary.is-selected').forEach(el => {
            el.removeClass('is-selected');
        });
        this.selectedItems.clear();
        this.rangeSelectionAnchor = null;
        this.hideTooltip(0);
        this.updateMultiSelectToolbar();
    }

    private async resetColorsForSelected() {
        const keys = Array.from(this.selectedItems);
        for (const key of keys) {
            if (key.startsWith('tag:')) {
                delete this.plugin.settings.tagColors[key];
            } else {
                delete this.plugin.settings.customColors[key];
            }
            // Files have no color settings; tag groups are not in multi‑select.
        }
        await this.plugin.saveSettings('tree:structure', { reason: 'colors reset' });
        this.clearSelection();
        new Notice('Colors reset for selected items');
    }

    private async resetIconsForSelected() {
        const keys = Array.from(this.selectedItems);
        for (const key of keys) {
            delete this.plugin.settings.customIcons[key]; 
        }
        await this.plugin.saveSettings('tree:structure', { reason: 'icons reset' });
        this.clearSelection();
        new Notice('Icons reset for selected items');
    }

    private scrollToAndHighlight(path: string) {
        this.win.setTimeout(() => {
            const item = this.containerEl.querySelector(`[data-path="${CSS.escape(path)}"]`);
            const tree = this.containerEl.querySelector('.portals-tree-container') as HTMLElement;
            if (item && tree) {
                const itemRect = item.getBoundingClientRect();
                const treeRect = tree.getBoundingClientRect();
                const offset = itemRect.top - treeRect.top - (treeRect.height / 2) + (itemRect.height / 2);

                tree.scrollBy({ top: offset, behavior: 'smooth' });
                item.addClass('portals-item-highlight');
                this.win.setTimeout(() => item.removeClass('portals-item-highlight'), 2000);
            }
        }, 100);
    }

    public triggerRenameOnPath(path: string) {
        this.scrollToAndHighlight(path);
        this.win.setTimeout(() => {
            const item = this.containerEl.querySelector(`[data-path="${CSS.escape(path)}"]`);
            if (!item) return;
            const abstractFile = this.app.vault.getAbstractFileByPath(path);
            if (abstractFile instanceof TFile) {
                PortalsActions.startRenameFile(this.app, this.plugin, this, abstractFile, item as HTMLElement);
            } else if (abstractFile instanceof TFolder) {
                PortalsActions.startRenameFolder(this.app, this.plugin, this, abstractFile, item as HTMLElement);
            }
        }, 200);
    }

    public getActiveFilePath(): string | null {
        const activeFile = this.app.workspace.getActiveFile();
        return activeFile ? activeFile.path : null;
    }

    public makeDropTarget(el: HTMLElement, folder: TFolder, allowFolders: boolean = false) {
        el.addEventListener('dragover', (e) => {
            e.preventDefault();
            e.stopPropagation();
            el.addClass('drag-over');
        });
        el.addEventListener('dragleave', () => {
            el.removeClass('drag-over');
        });
        el.addEventListener('drop', (e) => {
            (async () => {
                e.preventDefault();
                e.stopPropagation();
                el.removeClass('drag-over');

                // External drop (OS, another app): the payload is files, not a
                // Portals drag path. Import them into this folder.
                const incoming = Array.from(e.dataTransfer?.files ?? []);
                if (incoming.length > 0) {
                    let added = 0;
                    for (const dropped of incoming) {
                        const target = TreeEventHelpers.uniqueChildPath(
                            candidate => this.app.vault.getAbstractFileByPath(candidate) !== null,
                            folder.path,
                            dropped.name,
                        );
                        try {
                            await this.app.vault.createBinary(target, await dropped.arrayBuffer());
                            added++;
                        } catch (error) {
                            console.error('Import failed:', error);
                            new Notice(`Failed to import ${dropped.name}`);
                        }
                    }
                    if (added > 0) new Notice(`Added ${added} file(s) to ${folder.name}`);
                    return;
                }

                const filePath = e.dataTransfer?.getData('text/plain');
                if (!filePath) return;
                const file = this.app.vault.getAbstractFileByPath(filePath);
                if (!file) return;

                const targetPath = joinVaultPath(folder.path, file.name);
                if (targetPath === file.path) return;

                try {
                    // Save scroll position before the move
                    this.saveTreeScroll();
                    const savedScroll = this.scrollToRestore;

                    if (file instanceof TFile) {
                        await this.app.fileManager.renameFile(file, targetPath);
                        new Notice(`Moved to ${folder.name}`);
                    } else if (allowFolders && file instanceof TFolder) {
                        if (targetPath.startsWith(file.path + '/') || targetPath === file.path) {
                            new Notice('Cannot move folder into itself');
                            return;
                        }
                        await this.app.fileManager.renameFile(file, targetPath);
                        new Notice(`Moved folder to ${folder.name}`);
                    } else {
                        new Notice('Cannot move this item');
                        return;
                    }
                    this.scrollToRestore = savedScroll;
                } catch (err) {
                    console.error('Drop error:', err);
                    const message = err instanceof Error ? err.message : String(err);
                    new Notice(`Failed to move: ${message}`);
                } finally {
                    this.plugin.renderBus.invalidate('tree:structure', { reason: 'drop moved file' });
                }
            })().catch(err => console.error(err));
        });
    }
}
