import { App, normalizePath, Notice, Platform } from 'obsidian';
import { PortalsView } from '../view';
import { ConfirmModal } from '../modals/confirmModal';
import PortalsPlugin from '../main';

interface TrashItem {
    path: string;
    basename: string;
    kind: 'file' | 'folder';
    children?: TrashItem[];
}

export class TrashRenderer {
    private app: App;
    private plugin: PortalsPlugin;
    private container: HTMLElement;
    private items: TrashItem[] = [];
    private destroyed = false;
    private rendering = false;
    private loadId = 0;
    private view: PortalsView;
    private refreshTimer: number | null = null;

    constructor(app: App, plugin: PortalsPlugin, container: HTMLElement, view: PortalsView) {
        this.app = app;
        this.plugin = plugin;
        this.container = container;
        this.view = view;
    }

    public destroy() {
        this.destroyed = true;
        if (this.refreshTimer) {
            this.container.win.clearTimeout(this.refreshTimer);
            this.refreshTimer = null;
        }
        this.container.empty();
    }

    public setContainer(container: HTMLElement): void {
        this.container = container;
    }

    // =============== MAIN RENDER (instant + guarded) ======================

    async render() {
        if (this.rendering) return;
        this.rendering = true;
        try {
            await this.actualRender();
        } catch (err) {
            console.error('[Portals] trash render failed', err);
            if (!this.destroyed && this.container.isConnected) {
                this.container.empty();
                this.container.createEl('p', {
                    cls: 'unhide-items-message',
                    text: 'Unable to load trash. Check the developer console for details.',
                });
            }
        } finally {
            this.rendering = false;
        }
    }

    private async actualRender() {
        // ═══════════════════ Synchronous part → visible immediately ══════════

        const rootSpace = this.plugin.settings.spaces.find(s => s.path === '/' && s.type === 'folder');
        const tabColorEnabled = this.plugin.tabColorsDriveSummaries();
        if (tabColorEnabled && rootSpace?.color && rootSpace.color !== 'transparent') {
            this.container.setCssProps({ '--sideportal-accent-color': rootSpace.color });
        } else {
            this.container.setCssProps({ '--sideportal-accent-color': '' });
        }

        //––––– Load data first–––––
        const id = ++this.loadId;
        const items = await this.loadTopLevelItems();
        if (this.destroyed || id !== this.loadId) return;

        // Build the new tree **off‑screen** in a document fragment
        const fragment = createFragment();
        const newTree = fragment.createDiv({ cls: 'trash-tree' });

        this.items = items;

        if (items.length === 0) {
            newTree.createEl('p', { cls: 'unhide-items-message', text: 'Trash is empty.' });
        } else {
            this.renderTree(items, newTree);
        }

        const oldTree = this.container.querySelector('.trash-tree');
        if (oldTree) {
            oldTree.replaceWith(newTree);
        } else {
            // First render: also create the buttons row, then append the tree
            this.container.empty();
            const btnRow = this.container.createDiv({ cls: 'trash-btn-row' });

            const restoreAllBtn = btnRow.createEl('button', { cls: 'portals-reset-btn trash-btn' });
            this.plugin.renderPluginIcon(restoreAllBtn, 'arrow-counter-clockwise');
            restoreAllBtn.createSpan({ text: 'Restore All', cls: 'trash-btn-text' });

            const deleteAllBtn = btnRow.createEl('button', { cls: 'portals-reset-btn trash-btn-warn' });
            this.plugin.renderPluginIcon(deleteAllBtn, 'trash');
            deleteAllBtn.createSpan({ text: 'Empty all', cls: 'trash-btn-warn-text' });

            restoreAllBtn.addEventListener('click', () => { void this.restoreAll(); });
            deleteAllBtn.addEventListener('click', () => {
                void (async () => {
                    try {
                        const confirmed = await ConfirmModal.confirm(this.app, 'Permanently delete all items in trash?', this.container.doc);
                        if (confirmed) await this.deleteAll();
                    } catch (err) {
                        console.error('[Portals] trash bulk delete failed', err);
                        new Notice('Failed to clear trash.');
                    }
                })();
            });
            this.container.appendChild(newTree);
        }   
    }

    public async refresh() {
        if (this.destroyed) return;
        if (this.refreshTimer) this.container.win.clearTimeout(this.refreshTimer);
        this.refreshTimer = this.container.win.setTimeout(() => {
            this.refreshTimer = null;
            void this.doRefresh();
        }, 150);
    }
    private async doRefresh() {
        if (this.destroyed || this.rendering) return;
        this.loadId++
        this.items = [];
        await this.render();
    }

    // ────────── Top‑level listing (only root of .trash, fast) ──────────
    private async loadTopLevelItems(): Promise<TrashItem[]> {
        const adapter = this.app.vault.adapter;
        const trashPath = '.trash';
        if (!(await adapter.exists(trashPath))) return [];

        const { files, folders } = await adapter.list(trashPath);
        const items: TrashItem[] = [];
        for (const folder of folders) {
            items.push({
                path: folder,
                basename: folder.split('/').pop() || folder,
                kind: 'folder',
                children: undefined,          // will be lazy‑loaded on expand
            });
        }
        for (const file of files) {
            if (file.endsWith('.DS_Store')) continue;
            items.push({
                path: file,
                basename: file.split('/').pop() || file,
                kind: 'file',
            });
        }
        return items;
    }

    // ────────── Tree rendering with lazy children ──────────
    private renderTree(items: TrashItem[], parentEl: HTMLElement) {
        for (const item of items) {
            if (item.kind === 'folder') {
                const details = parentEl.createEl('details', { cls: 'folder-details' });
                details.open = false;                            // collapsed by default
                const summary = details.createEl('summary', { cls: 'folder-summary' });
                const folderIconWrapper = summary.createSpan({ cls: 'folder-icon' });
                this.plugin.renderPluginIcon(folderIconWrapper, 'folder');
                summary.createSpan({ text: item.basename, cls: 'portals-item-name' });

                const childrenContainer = details.createDiv({ cls: 'folder-children' });

                // Load children on first expand
                details.addEventListener('toggle', () => {
                    void (async () => {
                        if (!details.open || item.children !== undefined) return;
                        try {
                            const adapter = this.app.vault.adapter;
                            const { files, folders } = await adapter.list(item.path);
                            const children: TrashItem[] = [];
                            for (const f of folders) {
                                children.push({
                                    path: f,
                                    basename: f.split('/').pop() || f,
                                    kind: 'folder',
                                    children: undefined,
                                });
                            }
                            for (const f of files) {
                                if (f.endsWith('.DS_Store')) continue;
                                children.push({
                                    path: f,
                                    basename: f.split('/').pop() || f,
                                    kind: 'file',
                                });
                            }
                            item.children = children;
                            if (this.destroyed || !details.isConnected) return;
                            childrenContainer.empty();
                            this.renderTree(children, childrenContainer);
                        } catch (e) {
                            console.error(e);
                        }
                    })();
                });

                this.addItemActions(summary, item);
            } else {
                const fileEl = parentEl.createDiv({ cls: 'file-item' });
                //fileEl.createSpan({ cls: 'file-icon' }).createEl('i', { cls: 'ph ph-file' });
                const fileIconWrapper = fileEl.createSpan({ cls: 'file-icon' });
                this.plugin.renderPluginIcon(fileIconWrapper, 'file');
                fileEl.createSpan({ text: item.basename, cls: 'portals-item-name' });
                this.addItemActions(fileEl, item);
            }
        }
    }

    // ────────── Action buttons (restore/delete) ──────────
    private addItemActions(parentEl: HTMLElement, item: TrashItem) {
        const actionBar = parentEl.createDiv({ cls: 'trash-item-actions' });

        const isRightSidebar = this.container.closest('.mod-right-split') !== null;
        const preferred: 'left' | 'right' = isRightSidebar ? 'left' : 'right';

        const restoreBtn = actionBar.createEl('button', { cls: 'trash-action-btn' });
        if (!Platform.isMobile) {
            this.view.attachTooltip(restoreBtn, 'Restore', 300, 'left')
        }
        this.plugin.renderPluginIcon(restoreBtn, 'arrow-counter-clockwise');

        const deleteBtn = actionBar.createEl('button', { cls: 'trash-delete-btn' });
        if (!Platform.isMobile) {
            this.view.attachTooltip(deleteBtn, 'Delete item', 300, preferred);
        }
        this.plugin.renderPluginIcon(deleteBtn, 'trash');

        restoreBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            void this.restoreItem(item).catch((err) => {
                console.error('[Portals] restore failed', err);
                new Notice(`Failed to restore ${item.basename}.`);
            });
        });

        deleteBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            void (async () => {
                try {
                    const confirmed = await ConfirmModal.confirm(this.app, `Permanently delete ${item.basename}?`, this.container.doc);
                    if (confirmed) {
                        await this.deleteItem(item);
                    }
                } catch (err) {
                    console.error('[Portals] delete from trash failed', err);
                    new Notice(`Failed to delete ${item.basename}.`);
                }
            })();
        });
    }

    // ────────── Restore: item → vault root, auto copy‑numbering ──────────
    private async restoreItem(item: TrashItem, options: { silent?: boolean; refresh?: boolean } = {}): Promise<void> {
        const basename = item.path.split('/').pop()!;
        let targetPath = normalizePath(basename);

        const stem = item.kind === 'file'
            ? basename.replace(/\.[^.]+$/, '')
            : basename;
        const ext = item.kind === 'file'
            ? basename.slice(stem.length)
            : '';
        let counter = 1;
        while (await this.app.vault.adapter.exists(targetPath)) {
            targetPath = item.kind === 'file'
                ? normalizePath(`${stem} copy ${counter}${ext}`)
                : normalizePath(`${stem} copy ${counter}`);
            counter++;
        }

        await this.app.vault.adapter.rename(item.path, targetPath);
        await this.cleanEmptyTrashParents(item.path);
        if (!options.silent) new Notice(`Restored ${basename}`);
        if (options.refresh !== false) await this.plugin.refreshTrashIfActive();
    }

    // Helper: delete empty parent directories in .trash after a move
    private async cleanEmptyTrashParents(trashPath: string) {
        let parent = trashPath.substring(0, trashPath.lastIndexOf('/'));
        while (parent && parent !== '.trash') {
            if (!(await this.app.vault.adapter.exists(parent))) return;
            const { files, folders } = await this.app.vault.adapter.list(parent);
            if (files.length === 0 && folders.length === 0) {
                await this.app.vault.adapter.rmdir(parent, false);
                parent = parent.substring(0, parent.lastIndexOf('/'));
            } else {
                break;
            }
        }
    }

    // ────────── Delete (recursive for folders) ──────────
    private async deleteItem(item: TrashItem) {
        try {
            if (item.kind === 'folder') {
                const removeRecursive = async (folderPath: string) => {
                    const { files, folders } = await this.app.vault.adapter.list(folderPath);
                    for (const file of files) {
                        await this.app.vault.adapter.remove(file);
                    }
                    for (const subFolder of folders) {
                        await removeRecursive(subFolder);
                        await this.app.vault.adapter.rmdir(subFolder, false);
                    }
                };
                await removeRecursive(item.path);
                await this.app.vault.adapter.rmdir(item.path, false);
                new Notice(`Deleted folder: ${item.basename}`);
            } else {
                await this.app.vault.adapter.remove(item.path);
                new Notice(`Deleted ${item.basename}`);
            }
        } catch (e) {
            new Notice(`Failed to delete ${item.basename}`);
            console.error(e);
        }
        await this.plugin.refreshTrashIfActive();
    }

    // ────────── Bulk operations ──────────
    private async restoreAll() {
        if (this.items.length === 0) {
            new Notice('Trash is empty.');
            return;
        }
        let count = 0;
        for (const item of this.items) {
            try {
                await this.restoreItem(item, { silent: true, refresh: false });
                count++;
            } catch (e) {
                console.error(e);
            }
        }
        new Notice(`Restored ${count} items`);
        await this.plugin.refreshTrashIfActive();
    }

    private async deleteAll() {
        let count = 0;
        const trashPath = '.trash';
        try {
            if (!(await this.app.vault.adapter.exists(trashPath))) {
                new Notice('Trash is already empty.');
                return;
            }
            const removeRecursive = async (path: string) => {
                const { files, folders } = await this.app.vault.adapter.list(path);
                for (const file of files) {
                    await this.app.vault.adapter.remove(file);
                    count++;
                }
                for (const folder of folders) {
                    await removeRecursive(folder);
                    await this.app.vault.adapter.rmdir(folder, true);
                }
            };
            await removeRecursive(trashPath);
            new Notice(`Deleted all trash (${count} items)`);
        } catch (e) {
            new Notice('Failed to delete all trash.');
            console.error(e);
        }
        await this.plugin.refreshTrashIfActive();
    }
}