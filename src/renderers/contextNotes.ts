import { App, Component, MarkdownRenderer, Notice, TFile, TFolder, EventRef } from 'obsidian';
import type PortalsPlugin from '../main';
import { getFrontmatterTags } from '../utils/tagHelpers';

// ────────────────View interface (avoids circular import)────────────────────────────────────────────
export interface ContextNotesView {
    addChild(component: Component): void;
    removeChild(component: Component): void;
    addHoverPreview(el: HTMLElement, filePath: string): void;
    activeGroupTag?: string | null;
}

// ====================================Helper Functions====================================

function isHTMLElement(node: Node): node is HTMLElement {
    return node.nodeType === Node.ELEMENT_NODE;
}

export function getContextNote(app: App, plugin: PortalsPlugin, target: TFolder | string): TFile | undefined {
    if (target instanceof TFolder) {
        if (target.path === '/') {
            const vaultName = app.vault.getName();
            const file = app.vault.getAbstractFileByPath(vaultName + '.md');
            return file instanceof TFile ? file : undefined;
        }
        return target.children.find(
            (child): child is TFile =>
                child instanceof TFile && isContextNote(app, plugin, child, target),
        );
    } else {
        const folderPath = plugin.settings.tagNotesFolderPath;
        const safeName = sanitizeTagForFilename(target) + '.md';
        const fullPath = folderPath ? `${folderPath}/${safeName}` : safeName;
        const file = app.vault.getAbstractFileByPath(fullPath);
        return file instanceof TFile ? file : undefined;
    }
}

export function isContextNoteFile(app: App, plugin: PortalsPlugin, file: TFile, target?: TFolder | string): boolean {
    if (!target) return false;
    return isContextNote(app, plugin, file, target);
}

export function resolveContextNote(
    app: App, 
    plugin: PortalsPlugin, 
    selectedSpace: { path: string; type: 'folder' | 'tag' } | null,
    preferredGroup?: string | null
): TFile | null {
    if (!selectedSpace) return null;
    // Folder file follow logic - heirarchy
    if (selectedSpace.type === 'folder' && plugin.settings.contextNoteFollowActive !== 'off') {
        const activeFile = app.workspace.getActiveFile();
        if (activeFile?.parent) {
            let currentFolder: TFolder | null = activeFile.parent;
            while (currentFolder) {
                const note = getContextNote(app, plugin, currentFolder);
                if (note) return note;
                currentFolder = currentFolder.parent;
            }
        }
    }
    // Tag file follow logic  - priority order of apperance in frontmatter
    if (selectedSpace.type === 'tag' && plugin.settings.contextNoteFollowActive !== 'off') {
        const activeFile = app.workspace.getActiveFile();
        if (activeFile) {
            const cache = app.metadataCache.getFileCache(activeFile);
            const fileTags = [
                ...(cache?.tags?.map(t => t.tag.slice(1)) || []),
                ...getFrontmatterTags(cache)
            ];
            const belongsToPortal = fileTags.some(t => t === selectedSpace.path || t.startsWith(selectedSpace.path + '/'));
            if (belongsToPortal) {
                const space = plugin.settings.spaces.find(s => s.path === selectedSpace.path && s.type === 'tag');
                const groupTags = space?.groupTags ?? [];
                // 1. If we know the group, check it first
                if (preferredGroup && groupTags.includes(preferredGroup) && fileTags.includes(preferredGroup)) {
                    const note = getContextNote(app, plugin, preferredGroup);
                    if (note) return note;
                }
                // 3. Subtags walkback …
                for (const tag of fileTags) {
                    if (tag.startsWith(selectedSpace.path + '/')) {
                        const parts = tag.split('/');
                        for (let i = parts.length; i >= 2; i--) {
                            const ancestor = parts.slice(0, i).join('/');
                            if (ancestor === selectedSpace.path) continue;
                            const note = getContextNote(app, plugin, ancestor);
                            if (note) return note;
                        }
                    }
                }
                // 4. Then the main tag
                const mainNote = getContextNote(app, plugin, selectedSpace.path);
                if (mainNote) return mainNote;
            }         
        }
    }
    // fallback portal's own context note 
    if (selectedSpace.type === 'folder') {
        const folder = app.vault.getAbstractFileByPath(selectedSpace.path);
        return folder instanceof TFolder ? getContextNote(app, plugin, folder) ?? null : null;
    } else {
        return getContextNote(app, plugin, selectedSpace.path) ?? null;
    }
}

export function isContextNote(app: App, plugin: PortalsPlugin, file: TFile, target: TFolder | string): boolean {
    if (target instanceof TFolder) {
        if (target.path === '/') {
            return (
                file.extension === 'md' &&
                file.name.toLowerCase() === (app.vault.getName() + '.md').toLowerCase() &&
                file.parent?.path === '/'
            );
        } else {
            return (
                file.extension === 'md' &&
                file.name.toLowerCase() === (target.name + '.md').toLowerCase() &&
                file.parent?.path === target.path
            );
        }
    } else {
        const folderPath = plugin.settings.tagNotesFolderPath;
        const expectedParent = folderPath || '/';
        if (file.parent?.path !== expectedParent) return false;

        const cache = app.metadataCache.getFileCache(file);
        const tags = getFrontmatterTags(cache);
        const safeName = sanitizeTagForFilename(target);
        return tags.includes(target) && file.basename === safeName && file.extension === 'md';
    }
}

export function hasContextNote(app: App, plugin: PortalsPlugin, target: TFolder | string): boolean {
    if (target instanceof TFolder) {
        return target.children.some(
            (child) => child instanceof TFile && isContextNote(app, plugin, child, target),
        );
    } else {
        return getContextNote(app, plugin, target) !== undefined;
    }
}

export async function createContextNote(app: App, plugin: PortalsPlugin, target: TFolder | string): Promise<TFile> {
    if (target instanceof TFolder) {
        let noteName: string;
        let notePath: string;
        let displayName: string;

        if (target.path === '/') {
            const vaultName = app.vault.getName();
            noteName = vaultName + '.md';
            notePath = noteName;
            displayName = vaultName;
        } else {
            noteName = target.name + '.md';
            notePath = `${target.path}/${noteName}`;
            displayName = target.name;
        }

        try {
            const file = await app.vault.create(notePath, `# ${displayName}\n\n`);
            await app.workspace.getLeaf().openFile(file);
            new Notice('Context note created.');
            return file;
        } catch (err) {
            const existing = app.vault.getAbstractFileByPath(notePath);
            if (existing instanceof TFile) {
                new Notice('Context note already exists. Opening it.');
                await app.workspace.getLeaf().openFile(existing);
                return existing;
            }
            throw err;
        }
    } else {
        const folderPath = plugin.settings.tagNotesFolderPath;
        if (folderPath && !app.vault.getAbstractFileByPath(folderPath)) {
            await app.vault.createFolder(folderPath);
        }

        const safeName = sanitizeTagForFilename(target);
        const filePath = folderPath ? `${folderPath}/${safeName}.md` : `${safeName}.md`;

        try {
            const file = await app.vault.create(filePath, `# ${target}\n\n`);
            await app.fileManager.processFrontMatter(file, (fm: { tags?: string | string[] }) => {
                if (!fm.tags) {
                    fm.tags = [target];
                } else if (Array.isArray(fm.tags)) {
                    if (!fm.tags.includes(target)) fm.tags.push(target);
                } else {
                    fm.tags = [fm.tags, target];
                }
            });
            await app.workspace.getLeaf().openFile(file);
            new Notice('Tag note created.');
            return file;
        } catch (err) {
            const existing = app.vault.getAbstractFileByPath(filePath);
            if (existing instanceof TFile) {
                new Notice('Tag note already exists. Opening it.');
                await app.workspace.getLeaf().openFile(existing);
                return existing;
            }
            throw err;
        }
    }
}

export async function handleContextNoteCreation(app: App, plugin: PortalsPlugin, target: TFolder | string): Promise<void> {
    const existing = getContextNote(app, plugin, target);
    if (existing) {
        await app.workspace.getLeaf().openFile(existing);
    } else {
        await createContextNote(app, plugin, target);
    }
}

export function sanitizeTagForFilename(tag: string): string {
    let safe = tag.replace(/[\\:*?"<>|]/g, '-');
    safe = safe.replace(/\//g, '--');
    safe = safe.trim().replace(/^\.+|\.+$/g, '');
    return safe || 'untitled-tag';
}

// ==================HOVER PREVIEW ELEMENT CLASS ===============================

interface HoverPreviewElement extends HTMLElement {
    __portalsHoverPreview?: boolean;
}

// =======================RENDERER CLASS =====================================================

export class ContextNotesRenderer {
    private readonly MAX_CACHE_SIZE = 20;

    private readonly app: App;
    private readonly plugin: PortalsPlugin;
    private view: ContextNotesView; 
    private container: HTMLElement;
    private readonly cache = new Map<string, { element: HTMLElement; component: Component }>();
    private readonly cacheOrder: string[] = [];
    private scrollCache = new Map<string, number>();
    private linkObserver: MutationObserver | null = null;
    private eventRefs: EventRef[] = [];
    private workspaceEventRefs: EventRef[] = [];
    private metadataEventRefs: EventRef[] = [];
    private destroyed = false;
    private currentNotePath: string | null = null;
    private _currentRenderToken: object | null = null;
    private scrollFrozen = false;
    private modifyDebounceTimer: number | null = null;
    private readonly isOwnerActive: () => boolean;

    constructor(
        app: App,
        plugin: PortalsPlugin,
        view: ContextNotesView,
        container: HTMLElement,
        scrollCache: Map<string, number>,
        isOwnerActive: () => boolean = () => plugin.settings.activeSplitTab === 'context-notes',
    ) {
        this.app = app;
        this.plugin = plugin;
        this.view = view;
        this.container = container;
        this.scrollCache = scrollCache;
        this.isOwnerActive = isOwnerActive;
    }

    // =====================================PUBLIC API====================================

    public saveScroll(_overridePath?: string): void {
        const path = _overridePath ?? this.currentNotePath;
        if (!path) return;
        const noteContainer = this.container.querySelector<HTMLElement>('.portals-context-note-container');
        if (!noteContainer) return;
        if (!noteContainer.isConnected) return;
        if (noteContainer.dataset.notePath !== path) return;
        this.scrollCache.set(path, noteContainer.scrollTop);
    }

    public getCurrentNotePath(): string | null {
        return this.currentNotePath;
    }

    public setContainer(container: HTMLElement): void {
        this.container = container;
    }

    public setView(view: ContextNotesView): void {
        this.view = view;
    }

    public async render(): Promise<void> {
        this.destroyed = false;
        // Register listeners even when there is no target note yet. On first
        // start the active file/selected space can arrive after this render; if
        // we only subscribed after a successful render, the panel stayed on the
        // "No context note" message until something rebuilt it.
        this.registerVaultEvents();
        const token = {};
        this._currentRenderToken = token;
        this.scrollFrozen = true;
        let holdScrollFreeze = false;

        const disconnectLinks = () => {
            if (this.linkObserver) {
                this.linkObserver.disconnect();
                this.linkObserver = null;
            }
        };

        try {
            const targetFile = resolveContextNote(this.app, this.plugin, this.plugin.settings.selectedSpace, this.view.activeGroupTag);
            if (!targetFile) {
                this.currentNotePath = null;
                disconnectLinks();
                this.container.empty();
                this.showMessage('No context note found for the current space.');
                return;
            }

            const cached = this.cache.get(targetFile.path);
            if (cached) {
                this.currentNotePath = targetFile.path;
                const idx = this.cacheOrder.indexOf(targetFile.path);
                if (idx !== -1) this.cacheOrder.splice(idx, 1);
                this.cacheOrder.push(targetFile.path);

                this.container.empty();
                this.container.appendChild(cached.element);
                const savedScroll = this.scrollCache.get(targetFile.path);
                this.container.win.requestAnimationFrame(() => {
                    if (savedScroll !== undefined) {
                        cached.element.scrollTop = savedScroll;
                    }
                    this.container.win.requestAnimationFrame(() => {
                        if (this._currentRenderToken === token) this.scrollFrozen = false;
                    });
                });
                holdScrollFreeze = true;
                this.ensureContextNoteOverlay(this.container, targetFile);
                this.watchForInternalLinks(this.container, targetFile.path);
                return;
            }

            this.container.empty();
            this.ensureContextNoteOverlay(this.container, targetFile);
            await this.renderNote(targetFile, token);
            if (this._currentRenderToken !== token) return;
            this.watchForInternalLinks(this.container, targetFile.path);
            holdScrollFreeze = true;
        } catch (err) {
            if (this._currentRenderToken !== token) return;
            console.error('Error rendering context note:', err);
            disconnectLinks();
            this.currentNotePath = null;
            this.container.empty();
            this.showMessage('Error rendering note.');
        } finally {
            if (!holdScrollFreeze && this._currentRenderToken === token) {
                this.scrollFrozen = false;
            }
        }
    }

    public destroy(): void {
        this.destroyed = true;
        this._currentRenderToken = null;
        this.scrollFrozen = false;

        if (this.modifyDebounceTimer) {
            this.container.win.clearTimeout(this.modifyDebounceTimer);
            this.modifyDebounceTimer = null;
        }

        if (this.linkObserver) {
            this.linkObserver.disconnect();
            this.linkObserver = null;
        }

        for (const ref of this.eventRefs) {
            this.app.vault.offref(ref);
        }
        this.eventRefs = [];
        for (const ref of this.workspaceEventRefs) {
            this.app.workspace.offref(ref);
        }
        this.workspaceEventRefs = [];
        for (const ref of this.metadataEventRefs) {
            this.app.metadataCache.offref(ref);
        }
        this.metadataEventRefs = [];

        for (const entry of this.cache.values()) {
            this.view.removeChild(entry.component);
        }
        this.cache.clear();
        this.cacheOrder.length = 0;
        this.currentNotePath = null;
        this.container.empty();
    }

    public invalidateCache(file: TFile): void {
        this.invalidateCacheByPath(file.path);
    }

    private invalidateCacheByPath(path: string): void {
        const entry = this.cache.get(path);
        if (!entry) return;
        this.view.removeChild(entry.component);
        this.cache.delete(path);
        const idx = this.cacheOrder.indexOf(path);
        if (idx !== -1) this.cacheOrder.splice(idx, 1);
    }

    private requestRender(): void {
        if (this.destroyed || !this.isOwnerActive() || !this.container.isConnected) return;
        void this.render();
    }

    // =================================PRIVATE HELPERS ===================================

    private showMessage(text: string): void {
        this.container.createEl('p', {
            cls: 'portals-context-note-message',
            text,
        });
    }

    private async renderNote(targetFile: TFile, token: object): Promise<void> {
        const path = targetFile.path;
        this.currentNotePath = targetFile.path;
        let component: Component | null = null;

        // --- Cache hit ---
        const cached = this.cache.get(path);
        if (cached) {
            const idx = this.cacheOrder.indexOf(path);
            if (idx !== -1) this.cacheOrder.splice(idx, 1);
            this.cacheOrder.push(path);

            this.container.appendChild(cached.element);
            const savedScroll = this.scrollCache.get(targetFile.path);
            if (savedScroll !== undefined) {
                this.container.win.requestAnimationFrame(() => {
                    cached.element.scrollTop = savedScroll;
                });
            }
            return;
        }

        // --- Cache miss: render from scratch ---
        const noteContainer = createDiv();
        noteContainer.addClasses(['markdown-preview-view', 'portals-context-note-container']);
        noteContainer.dataset.notePath = path;

        // Track scroll position continuously
        noteContainer.addEventListener('scroll', () => {
            if (this.scrollFrozen) return;
            if (!noteContainer.isConnected) return;
            if (noteContainer.dataset.notePath !== this.currentNotePath) return;    
            this.scrollCache.set(this.currentNotePath, noteContainer.scrollTop)
        }, { passive: true });

        try {
            const content = await this.app.vault.read(targetFile);
            if (this._currentRenderToken !== token) return;
            component = new Component();
            this.view.addChild(component);

            await MarkdownRenderer.render(this.app, content, noteContainer, targetFile.path, component);
            await this.processEmbeds(noteContainer, component, targetFile.path);
            if (this._currentRenderToken !== token) {
                this.view.removeChild(component);
                component = null;
                return;
            }

            // Link clicks 
            noteContainer.addEventListener('click', (e) => {
                const target = e.target as HTMLElement;
                const link = target.closest('a');
                if (!link) return;
                const href = link.getAttribute('href') || link.getAttribute('data-href');
                if (href && !href.startsWith('http://') && !href.startsWith('https://')) {
                    e.preventDefault();
                    e.stopPropagation();

                    // determine where to open the link
                    let newLeaf: 'tab' | 'split' | false = false;
                    if (e.metaKey || e.ctrlKey) newLeaf = 'tab';
                    else if (e.shiftKey) newLeaf = 'split';

                    // openLinkText properly handles subpaths (#headings) and blocks
                    void this.app.workspace.openLinkText(href, targetFile.path, newLeaf);
                }
            });
            // link middle click
            noteContainer.addEventListener('mouseup', (e: MouseEvent) => {
                const target = e.target as HTMLElement;
                const link = target.closest('a');
                if (!link) return;
                const href = link.getAttribute('href') || link.getAttribute('data-href');
                if (href && !href.startsWith('http://') && !href.startsWith('https://')) {                    
                    if (e.button === 1) {
                        e.preventDefault();
                        e.stopImmediatePropagation();
                        void this.app.workspace.openLinkText(href, targetFile.path, 'tab');
                    }
                }
            });
            // note body click: ignore links, interactive controls (Dataview
            // checkboxes/inputs/buttons), and drags that selected text.
            const isInteractive = (target: EventTarget | null): boolean => {
                if (!(target instanceof HTMLElement)) return false;
                return !!target.closest(
                    'a, input, textarea, select, button, label, [contenteditable="true"], [role="checkbox"], [role="button"]'
                );
            };
            noteContainer.addEventListener('click', (e) => {
                if (e.defaultPrevented || isInteractive(e.target)) return;
                const selection = this.container.doc.getSelection();
                if (selection && !selection.isCollapsed) return;
                let newLeaf: 'tab' | 'split' | false = false;
                if (e.metaKey || e.ctrlKey) newLeaf = 'tab';
                else if (e.shiftKey) newLeaf = 'split';
                else newLeaf = 'tab';
                void this.app.workspace.getLeaf(newLeaf).openFile(targetFile);
            });
            // note body middle click
            noteContainer.addEventListener('mouseup', (e: MouseEvent) => {
                if (e.button !== 1 || isInteractive(e.target)) return;
                e.stopPropagation();
                e.preventDefault();
                void this.app.workspace.getLeaf('tab').openFile(targetFile);
            });

            this.cache.set(path, { element: noteContainer, component });
            component = null;
            this.cacheOrder.push(path);

            if (this.cache.size > this.MAX_CACHE_SIZE) {
                const oldest = this.cacheOrder.shift()!;
                const evicted = this.cache.get(oldest);
                if (evicted) {
                    this.view.removeChild(evicted.component);
                    this.cache.delete(oldest);
                }
            }
            this.container.appendChild(noteContainer);
            const savedScroll = this.scrollCache.get(targetFile.path);
        
            this.container.win.requestAnimationFrame(() => {
                if (savedScroll !== undefined) {
                    noteContainer.scrollTop = savedScroll;
                }
                this.container.win.requestAnimationFrame(() => {
                    this.scrollFrozen = false;
                });
            });
        } catch (err) {
            if (component) {
                this.view.removeChild(component);
                component = null;
            }
            throw err;
        }
    }

    private ensureContextNoteOverlay(container: HTMLElement, currentNote: TFile): void {
        const old = container.querySelector('.portals-context-note-status-overlay');
        if (old) old.remove();

        if (this.plugin.settings.contextNoteFollowActive !== 'on-status') {
            return;
        }

        const overlay = container.createDiv({ cls: 'portals-context-note-status-overlay' });
        
        let portalNote: TFile | null = null;
        const space = this.plugin.settings.selectedSpace;
        if (space) {
            if (space.type === 'folder') {
                const folder = this.app.vault.getAbstractFileByPath(space.path);
                if (folder instanceof TFolder) {
                    portalNote = getContextNote(this.app, this.plugin, folder) ?? null;
                }
            } else {
                portalNote = getContextNote(this.app, this.plugin, space.path) ?? null;
            }
        }

        const text = (portalNote && currentNote.path === portalNote.path)
            ? `Fallback ➜ ${currentNote.basename} portal`
            : `Following ➜ ${currentNote.basename}`;

        overlay.createSpan({
            cls: 'portals-context-note-status-overlay-text',
            text,
        });
        
    }

    private watchForInternalLinks(container: HTMLElement, sourcePath: string): void {
        if (this.linkObserver) {
            this.linkObserver.disconnect();
            this.linkObserver = null;
        }

        const attachToLinks = (parent: HTMLElement) => {
            const links = parent.querySelectorAll('a.internal-link');
            links.forEach((link) => {
                if ((link as HoverPreviewElement).__portalsHoverPreview) return;
                const href = link.getAttribute('data-href') || link.getAttribute('href');
                if (!href || (link as HoverPreviewElement).__portalsHoverPreview) return;
                const cleanHref = href.split('#')[0];
                if (!cleanHref) return;

                const resolved = this.app.metadataCache.getFirstLinkpathDest(cleanHref, sourcePath);
                if (resolved instanceof TFile) {
                    (link as HoverPreviewElement).__portalsHoverPreview = true;
                    this.view.addHoverPreview(link as HTMLElement, resolved.path);
                }
            });
        };

        attachToLinks(container);

        this.linkObserver = new (this.container.win as Window & { MutationObserver: typeof MutationObserver }).MutationObserver((mutations) => {
            for (const mut of mutations) {
                if (mut.type === 'childList') {
                    for (const node of Array.from(mut.addedNodes)) {
                        if (isHTMLElement(node)) {
                            if (node.matches('a.internal-link')) {
                                const href = node.getAttribute('data-href') || node.getAttribute('href');
                                if (href) {
                                    const cleanHref = href.split('#')[0] || '';
                                    if (cleanHref) {
                                        const resolved = this.app.metadataCache.getFirstLinkpathDest(cleanHref, sourcePath);
                                        if (resolved instanceof TFile && !(node as HoverPreviewElement).__portalsHoverPreview) {
                                            (node as HoverPreviewElement).__portalsHoverPreview = true;
                                            this.view.addHoverPreview(node, resolved.path);
                                        }
                                    }
                                }
                            }
                            attachToLinks(node);
                        }
                    }
                }
            }
        });
        this.linkObserver.observe(container, { childList: true, subtree: true });
    }

    // =============================EMBED PROCESSING=====================================

    private extractHeadingSection(content: string, headingPath: string): string {
        const parts = headingPath.split('#');
        const targetHeading = parts[parts.length - 1]?.trim();
        
        const lines = content.split('\n');
        
        const startIndex = lines.findIndex(line => {
            const match = line.match(/^(#{1,6})\s+(.*)$/);
            if (!match || !match[2]) return false;
            const headingText = match[2].replace(/#+$/, '').trim();
            return headingText === targetHeading;
        });

        if (startIndex === -1) {
            return content; // Fallback to full content if heading not found
        }

        const startLine = lines[startIndex];
        if (!startLine) return content;

        const startMatch = startLine.match(/^(#{1,6})/);
        if (!startMatch || !startMatch[1]) return content;
        
        const startLevel = startMatch[1].length;

        let endIndex = lines.length;
        for (let i = startIndex + 1; i < lines.length; i++) {
            const currentLine = lines[i];
            if (!currentLine) continue;

            const nextMatch = currentLine.match(/^(#{1,6})\s/);
            if (nextMatch && nextMatch[1]) {
                const nextLevel = nextMatch[1].length;
                if (nextLevel <= startLevel) {
                    endIndex = i;
                    break;
                }
            }
        }

        return lines.slice(startIndex, endIndex).join('\n');
    }

    private async processEmbeds(container: HTMLElement, component: Component, sourcePath: string, depth = 0): Promise<void> { 
        if (depth > 5) return;

        const embeds = container.querySelectorAll('.internal-embed:not(.processed)');
        for (const embed of Array.from(embeds)) {
            embed.classList.add('processed');
            const src = embed.getAttribute('src') || embed.getAttribute('data-src');
            if (!src) continue;

            if (src.startsWith('http://') || src.startsWith('https://')) {
                const webContainer = container.createDiv({ cls: 'portals-embed-link' });
                const link = webContainer.createEl('a', {
                    href: src,
                    attr: {
                        target: '_blank',
                        rel: 'noopener noreferrer'
                    }
                });
                let displayUrl = src;
                try {
                    const urlObj = new URL(src);
                    displayUrl = urlObj.hostname.replace(/^www\./, '') + (urlObj.pathname !== '/' ? urlObj.pathname : '');
                } catch { /* Fallback */ }
                
                link.createSpan({ text: displayUrl });
                embed.replaceWith(webContainer);
                continue;
            }

            const [cleanSrc, ...subpathParts] = src.split('#');
            const subpath = subpathParts.join('#');
            if (!cleanSrc) continue;

            const targetFile = this.app.metadataCache.getFirstLinkpathDest(cleanSrc, sourcePath);
            if (!(targetFile instanceof TFile)) continue;

            // ── Handle Images ──
            if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'].includes(targetFile.extension)) {
                const imgContainer = container.createDiv({ cls: 'portals-image-embed' });
                const img = imgContainer.createEl('img');
                // Use Obsidian's getResourcePath to resolve the correct vault URI
                img.src = this.app.vault.getResourcePath(targetFile);
                img.alt = targetFile.basename;
                img.setCssStyles({ maxWidth: '100%' });
                embed.replaceWith(imgContainer);
                continue;
            }

            if (targetFile.extension === 'md') {
                const embedContainer = container.createDiv({ cls: 'markdown-preview-view' });
                embedContainer.setAttr('data-source-path', targetFile.path);
                const rawContent = await this.app.vault.read(targetFile);
                const contentToRender = subpath 
                    ? this.extractHeadingSection(rawContent, subpath) 
                    : rawContent;

                const childComponent = new Component();
                this.view.addChild(childComponent);
                component.addChild(childComponent);

                await MarkdownRenderer.render(this.app, contentToRender, embedContainer, targetFile.path, childComponent);
                await this.processEmbeds(embedContainer, childComponent, targetFile.path, depth + 1);
                embed.replaceWith(embedContainer);
            } else if (targetFile.extension === 'base' || targetFile.extension === 'canvas') {
                const embedContainer = container.createDiv({ cls: 'portals-base-embed' });
                await MarkdownRenderer.render(
                    this.app,
                    `![[${targetFile.path}]]`,
                    embedContainer,
                    sourcePath,
                    component
                );
                embed.replaceWith(embedContainer);
            } else {
                const linkContainer = container.createDiv({ cls: 'portals-embed-link' });
                const link = linkContainer.createEl('a', { href: '#' });
                link.setText(targetFile.name);
                link.addEventListener('click', (e) => {
                    e.preventDefault();
                    void this.app.workspace.getLeaf().openFile(targetFile);
                });
                embed.replaceWith(linkContainer);
            }
        }
    }

    private registerVaultEvents(): void {
        if (this.eventRefs.length > 0 || this.workspaceEventRefs.length > 0 || this.metadataEventRefs.length > 0) return;

        const currentNotePath = () =>
            resolveContextNote(
                this.app,
                this.plugin,
                this.plugin.settings.selectedSpace,
                this.view.activeGroupTag,
            )?.path;

        const modifyRef = this.app.vault.on('modify', (file) => {
            if (file instanceof TFile && file.path === currentNotePath()) {
                if (this.modifyDebounceTimer) {
                    this.container.win.clearTimeout(this.modifyDebounceTimer);
                }
                this.modifyDebounceTimer = this.container.win.setTimeout(() => {
                    this.modifyDebounceTimer = null;
                    this.invalidateCache(file);
                    this.requestRender();
                }, 500);
            }
        });

        const renameRef = this.app.vault.on('rename', (file, oldPath) => {
            if (file instanceof TFile) {
                this.invalidateCacheByPath(oldPath);
                this.invalidateCacheByPath(file.path);
            }
            const curPath = currentNotePath();
            if (
                this.currentNotePath === oldPath
                || this.currentNotePath === file.path
                || (curPath && (curPath === file.path || curPath === oldPath))
            ) {
                this.requestRender();
            }
        });

        const deleteRef = this.app.vault.on('delete', (file) => {
            if (file instanceof TFile) this.invalidateCacheByPath(file.path);
            const curPath = currentNotePath();
            if (this.currentNotePath === file.path || (curPath && curPath === file.path)) {
                this.requestRender();
            }
        });

        const createRef = this.app.vault.on('create', (file) => {
            if (!(file instanceof TFile)) return;
            const target = resolveContextNote(
                this.app,
                this.plugin,
                this.plugin.settings.selectedSpace,
                this.view.activeGroupTag,
            );
            if (this.currentNotePath === file.path || (target && target.path === file.path)) {
                this.requestRender();
            }
        });

        const fileOpenRef = this.app.workspace.on('file-open', () => {
            this.requestRender();
        });

        // Tag-follow context notes depend on metadata; initial startup can finish
        // rendering before the active file's tags are cached.
        const metadataRef = this.app.metadataCache.on('resolved', () => {
            this.requestRender();
        });

        this.eventRefs.push(modifyRef, renameRef, deleteRef, createRef);
        this.workspaceEventRefs.push(fileOpenRef);
        this.metadataEventRefs.push(metadataRef);
    }
}