import { App, TFile, TFolder, Notice, Modal, TAbstractFile } from 'obsidian';
import type PortalsPlugin from '../main';
import type { PortalsView } from '../view';
import { IconPickerModal } from '../modals/native/iconPicker';
import { ColorPickerModal } from '../modals/colorModal';
import { ConfirmModal } from '../modals/confirmModal';
import { SelectFolderModal } from '../modals/native/selectFolderModal';
import {
    isPathUnderFolder,
    isProtectedPortalFolderPath,
    joinVaultPath,
    renameFolderPath,
    validateVaultPathComponent,
} from './pathHelpers';
import { migratePathPreferencesOnRename } from './pathPreferences';
import { buildBaseFolderFilterExpression, yamlSingleQuote } from './baseFilters';

// ====================================================================
// All vault‑operation helpers, customisation helpers, and rename helpers
// extracted from PortalsView to keep the view lean.
// ====================================================================

async function createUntitledNote(app: App, folder: TFolder): Promise<TFile> {
    return app.fileManager.createNewNote({ parent: folder });
}

export class PortalsActions {

    // ──────── VAULT OPERATIONS ────────

    static async newNoteInFolder(app: App, plugin: PortalsPlugin, view: PortalsView, folder: TFolder): Promise<void> {
        try {
            const newFile = await createUntitledNote(app, folder);
            await app.workspace.getLeaf().openFile(newFile);

            if (!plugin.settings.openFolders.includes(folder.path)) {
                plugin.settings.openFolders.push(folder.path);
                await plugin.saveData(plugin.settings);
            }
            view.triggerRenameOnPath(newFile.path);
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : String(err);
            new Notice(`Failed to create note: ${message}`);
        }
    }

    static async newFolderInFolder(app: App, plugin: PortalsPlugin, view: PortalsView, parent: TFolder): Promise<void> {
        const defaultName = 'New Folder';
        const basePath = parent.path === '/' ? '' : parent.path;
        let candidate = basePath ? `${basePath}/${defaultName}` : defaultName;
        let counter = 1;
        while (app.vault.getAbstractFileByPath(candidate)) {
            candidate = basePath ? `${basePath}/New Folder ${counter}` : `New Folder ${counter}`;
            counter++;
        }
        try {
            await app.vault.createFolder(candidate);

            if (!plugin.settings.openFolders.includes(parent.path)) {
                plugin.settings.openFolders.push(parent.path);
                await plugin.saveData(plugin.settings);
            }
            view.triggerRenameOnPath(candidate);
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : String(err);
            new Notice(`Failed to create folder: ${message}`);
        }
    }

    static async newCanvasInFolder(app: App, _plugin: PortalsPlugin, view: PortalsView, folder: TFolder): Promise<void> {
        const isPluginEnabled = (app as unknown as { internalPlugins?: { getPluginById(id: string): { enabled: boolean } | undefined } }).internalPlugins;
        const canvasPlugin = isPluginEnabled?.getPluginById('canvas');
        if (!canvasPlugin?.enabled) {
            new Notice('Canvas core plugin is disabled. Enable it in Settings → Core plugins.');
            return;
        }
        const canvasName = 'Untitled.canvas';
        const canvasPath = folder.path === '/' ? canvasName : `${folder.path}/${canvasName}`;

        let counter = 1;
        let finalPath = canvasPath;
        while (app.vault.getAbstractFileByPath(finalPath)) {
            finalPath = folder.path === '/' 
                ? `Untitled ${counter}.canvas` 
                : `${folder.path}/Untitled ${counter}.canvas`;
            counter++;
        }

        // Minimal valid canvas JSON
        const content = JSON.stringify({ nodes: [], edges: [] }, null, 2);

        try {
            const file = await app.vault.create(finalPath, content);
            await app.workspace.getLeaf().openFile(file);
            new Notice('Canvas created.');
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : String(err);
            new Notice(`Failed to create canvas: ${message}`);
        }
    }

    static async createNewBaseFile(app: App, plugin: PortalsPlugin, view: PortalsView, folder: TFolder): Promise<void> {
        // Check if Bases core plugin is enabled
        const internalPlugins = (app as unknown as { internalPlugins?: { getPluginById: (id: string) => { enabled: boolean } | undefined } }).internalPlugins;
        const basesPlugin = internalPlugins?.getPluginById('bases');
        if (!basesPlugin?.enabled) {
            new Notice('Bases core plugin is disabled. Enable it in Settings → Core plugins.');
            return;
        }

        const baseName = 'New Base.base';
        const basePath = folder.path === '/' ? baseName : `${folder.path}/${baseName}`;
        
        // Avoid overwriting
        let counter = 1;
        let finalPath = basePath;
        while (app.vault.getAbstractFileByPath(finalPath)) {
            finalPath = folder.path === '/' 
                ? `New Base ${counter}.base` 
                : `${folder.path}/New Base ${counter}.base`;
            counter++;
        }

        // Minimal valid base YAML - a table view scoped to the folder
        const folderFilter = folder.path === '/' ? '' : folder.path;
        const content = [
            'views:',
            '  - type: table',
            '    name: "New Base"',
            '    filters:',
            '      and:',
            `        - ${yamlSingleQuote(buildBaseFolderFilterExpression(folderFilter))}`
        ].join('\n');

        try {
            const file = await app.vault.create(finalPath, content);
            await app.workspace.getLeaf().openFile(file);
            new Notice('Base created.');
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : String(err);
            new Notice(`Failed to create base: ${message}`);
        }
    }

    static async newNoteInTagSpace(app: App, _plugin: PortalsPlugin, view: PortalsView, tagName: string, extraTags?: string[]): Promise<void> {
        try {
            const newFile = await createUntitledNote(app, app.vault.getRoot());
            await app.fileManager.processFrontMatter(newFile, (frontmatter: { tags?: string | string[] }) => {
                const allTags = [tagName, ...(extraTags || [])];
                if (!frontmatter.tags) {
                    frontmatter.tags = allTags;
                } else if (Array.isArray(frontmatter.tags)) {
                    for (const t of allTags) {
                        if (!frontmatter.tags.includes(t)) {
                            frontmatter.tags.push(t);
                        }
                    }
                } else {
                    frontmatter.tags = [frontmatter.tags, ...allTags];
                }
            });
            await app.workspace.getLeaf().openFile(newFile);
            view.triggerRenameOnPath(newFile.path);
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : String(err);
            new Notice(`Failed to create note: ${message}`);
        }
    }

    static async duplicateFile(app: App, _plugin: PortalsPlugin, view: PortalsView, file: TFile): Promise<void> {
        const dir = file.parent?.path || '';
        const ext = file.extension;
        const baseName = file.basename;
        let newName = `${baseName} copy.${ext}`;
        let newPath = joinVaultPath(dir, newName);
        let counter = 1;
        while (app.vault.getAbstractFileByPath(newPath)) {
            counter++;
            newName = `${baseName} copy ${counter}.${ext}`;
            newPath = joinVaultPath(dir, newName);
        }
        try {
                        view.saveTreeScroll();
            const savedScroll = view.scrollToRestore;
            await app.vault.copy(file, newPath);
            new Notice(`Duplicated to ${newName}`);
            view.scrollToRestore = savedScroll;
            // consider if needed the whole block that encapsulates renderContent()
            view.win.setTimeout(() => {
                if (!view.fileElementMap.has(newPath)) {
                    view.plugin.renderBus.invalidate('tree:structure', { reason: 'file action' });
                }
            }, 300);
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : String(err);
            new Notice(`Duplicate failed: ${message}`);
        }
    }

    static async duplicateFolder(app: App, _plugin: PortalsPlugin, view: PortalsView, folder: TFolder): Promise<void> {
        if (folder.path === '/') {
            new Notice('Cannot duplicate the vault root');
            return;
        }
        const parent = folder.parent;
        const parentPath = parent ? parent.path : '';
        let newName = `${folder.name} copy`;
        let newPath = joinVaultPath(parentPath, newName);
        let counter = 1;
        while (app.vault.getAbstractFileByPath(newPath)) {
            counter++;
            newName = `${folder.name} copy ${counter}`;
            newPath = joinVaultPath(parentPath, newName);
        }
        try {
            view.saveTreeScroll();
            const savedScroll = view.scrollToRestore;
            await app.vault.createFolder(newPath);
            await PortalsActions.copyFolderContents(app, folder, newPath);
            new Notice(`Folder duplicated to ${newName}`);
            view.scrollToRestore = savedScroll;
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : String(err);
            new Notice(`Duplicate failed: ${message}`);
        }
    }

    private static async copyFolderContents(app: App, source: TFolder, destPath: string): Promise<void> {
        for (const child of source.children) {
            const childDestPath = `${destPath}/${child.name}`;
            if (child instanceof TFolder) {
                await app.vault.createFolder(childDestPath);
                await PortalsActions.copyFolderContents(app, child, childDestPath);
            } else if (child instanceof TFile) {
                await app.vault.copy(child, childDestPath);
            }
        }
    }

    static async deleteFile(app: App, plugin: PortalsPlugin, view: PortalsView, file: TFile): Promise<void> {
        view.saveTreeScroll();
        try {
            const removed = await app.fileManager.trashFile(file);
            if (!removed) {
                new Notice(`File "${file.name}" was not deleted.`, 3000);
                return;
            }
            new Notice(`File "${file.name}" deleted`, 2000);
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : String(err);
            new Notice(`Delete failed: ${message}`, 3000);
        }
    }

    static async deleteFolder(
        app: App, plugin: PortalsPlugin, view: PortalsView, folder: TFolder
    ): Promise<void> {
        if (folder.path === '/') {
            new Notice('Cannot delete the vault root');
            return;
        }
        if (isProtectedPortalFolderPath(folder.path, plugin.settings.spaces)) {
            new Notice('Cannot delete a portal folder');
            return;
        }
        view.saveTreeScroll();
        try {
            const removed = await app.fileManager.trashFile(folder);
            if (!removed) {
                new Notice(`Folder "${folder.name}" was not deleted.`, 3000);
                return;
            }
            new Notice(`Folder "${folder.name}" deleted`, 2000);
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : String(err);
            new Notice(`Delete failed: ${message}`, 3000);
        }
    }

    static async deleteSelectedItems(app: App, plugin: PortalsPlugin, view: PortalsView): Promise<void> {
        const paths = Array.from(view.selectedItems).filter(
            path => path !== '/' && !isProtectedPortalFolderPath(path, plugin.settings.spaces)
        );
        if (paths.length === 0) return;
        const confirmMsg = `Delete ${paths.length} item(s) permanently?`;

        const confirmed = await ConfirmModal.confirm(app, confirmMsg, view.containerEl.doc);
        if (!confirmed) return;

        const firstItemPath = paths[0];
        if (!firstItemPath) return;
        const item = app.vault.getAbstractFileByPath(firstItemPath);
        const parentFolderPath = item?.parent?.path;
        const parentEl = parentFolderPath
            ? view.containerEl.querySelector(`[data-path="${CSS.escape(parentFolderPath)}"]`) as HTMLElement
            : null;

        if (parentEl) {
            view.saveScrollWithAnchor(parentEl);
        } else {
            view.saveTreeScroll();
        }

        let deletedCount = 0;
        for (const path of paths) {
            const item = app.vault.getAbstractFileByPath(path);
            if (!item) continue;
            try {
                const removed = await app.fileManager.trashFile(item);
                if (!removed) {
                    new Notice(`Failed to delete ${item.name}`);
                    continue;
                }
                deletedCount++;
            } catch (err) {
                console.error(err);
                new Notice(`Failed to delete ${item.name}`);
            }
        }
        view.clearSelection();
        if (deletedCount > 0) {
            new Notice(`Deleted ${deletedCount} item(s)`);
        } else {
            new Notice('No items were deleted.');
        }
    }

    static async moveSelectedItemsToFolder(app: App, plugin: PortalsPlugin, view: PortalsView): Promise<void> {
        if (view.selectedItems.size === 0) return;
                const paths = Array.from(view.selectedItems);
        const firstItem = view.selectedItems.values().next();
        if (firstItem.done) return;
        const firstItemPath = firstItem.value;
        const item = app.vault.getAbstractFileByPath(firstItemPath);
        const parentFolderPath = item?.parent?.path;
        const parentEl = parentFolderPath
            ? view.containerEl.querySelector(`[data-path="${CSS.escape(parentFolderPath)}"]`) as HTMLElement
            : null;

        if (parentEl) {
            view.saveScrollWithAnchor(parentEl);
        } else {
            view.saveTreeScroll();
        }
        new SelectFolderModal(app, (targetFolder) => {
            void (async () => {
                const movedCount = await PortalsActions.movePathsToFolder(app, plugin, view, paths, targetFolder);
                await plugin.saveData(plugin.settings);
                view.clearSelection();
                view.plugin.renderBus.invalidate('tree:structure', { reason: 'file action' });
                new Notice(`Moved ${movedCount} item(s) to ${targetFolder.path}`);
            })();
        }).open();
    }

    // The move itself, without the folder picker, so it can be driven directly.
    // Files and folders go through the same path; a folder is rejected when the
    // destination is inside it.
    static async movePathsToFolder(
        app: App,
        plugin: PortalsPlugin,
        _view: PortalsView,
        paths: string[],
        targetFolder: TFolder,
    ): Promise<number> {
        // Selecting a folder also lets its children be selected. Moving both would
        // rename the children out of the folder first, then move an emptied folder —
        // so keep only the outermost selection; the folder move carries the rest.
        const selectedFolders = paths
            .map(path => app.vault.getAbstractFileByPath(path))
            .filter((item): item is TFolder => item instanceof TFolder);
        const effectivePaths = paths.filter(path =>
            !selectedFolders.some(folder => path !== folder.path && path.startsWith(folder.path + '/')),
        );

        let movedCount = 0;
        for (const path of effectivePaths) {
            const item = app.vault.getAbstractFileByPath(path);
            if (!item) continue;
            if (item.path === '/') {
                new Notice('Cannot move the vault root');
                continue;
            }
            if (item instanceof TFolder) {
                const destination = targetFolder.path;
                if (destination === item.path || destination.startsWith(item.path + '/')) {
                    new Notice(`Cannot move ${item.name} into itself`);
                    continue;
                }
            }

            const newPath = joinVaultPath(targetFolder.path, item.name);
            if (app.vault.getAbstractFileByPath(newPath)) {
                new Notice(`${item.name} already exists in destination, skipped.`);
                continue;
            }

            try {
                await app.fileManager.renameFile(item, newPath);
                movedCount++;
                if (plugin.settings.customIcons[path]) {
                    plugin.settings.customIcons[newPath] = plugin.settings.customIcons[path];
                    delete plugin.settings.customIcons[path];
                }
            } catch (err) {
                console.error(err);
                new Notice(`Failed to move ${item.name}`);
            }
        }
        return movedCount;
    }

    static async createFolderFromSelected(app: App, plugin: PortalsPlugin, view: PortalsView): Promise<void> {
        if (view.selectedItems.size === 0) return;
        const paths = Array.from(view.selectedItems).filter(
            path => path !== '/' && !isProtectedPortalFolderPath(path, plugin.settings.spaces)
        );
        if (paths.length === 0) return;
        const firstItemPath = paths[0];
        if (!firstItemPath) return;
        const item = app.vault.getAbstractFileByPath(firstItemPath);
        const parentFolderPath = item?.parent?.path;
        const parentEl = parentFolderPath
            ? view.containerEl.querySelector(`[data-path="${CSS.escape(parentFolderPath)}"]`) as HTMLElement
            : null;

        if (parentEl) {
            view.saveScrollWithAnchor(parentEl);
        } else {
            view.saveTreeScroll();
        }
        const parentFolder = PortalsActions.getCommonParentFolder(app, paths);
        if (!parentFolder) {
            new Notice('Selected items are not in a common parent folder');
            return;
        }
        const folderName = await PortalsActions.promptForFolderName(app);
        if (!folderName) return;
        const nameError = validateVaultPathComponent(folderName);
        if (nameError) {
            new Notice(`Folder name is invalid: ${nameError}`);
            return;
        }

        const newFolderPath = joinVaultPath(parentFolder.path, folderName);
        if (!isPathUnderFolder(newFolderPath, parentFolder.path)) {
            new Notice('Folder name is invalid.');
            return;
        }
        if (app.vault.getAbstractFileByPath(newFolderPath)) {
            new Notice('Folder already exists');
            return;
        }

        try {
            await app.vault.createFolder(newFolderPath);
            let movedCount = 0;
            for (const path of paths) {
                const item = app.vault.getAbstractFileByPath(path);
                if (!item) continue;
                const newPath = joinVaultPath(newFolderPath, item.name);
                if (app.vault.getAbstractFileByPath(newPath)) {
                    new Notice(`${item.name} already exists in new folder, skipped.`);
                    continue;
                }
                await app.fileManager.renameFile(item, newPath);
                movedCount++;
                if (plugin.settings.customIcons[path]) {
                    plugin.settings.customIcons[newPath] = plugin.settings.customIcons[path];
                    delete plugin.settings.customIcons[path];
                }
            }
            await plugin.saveData(plugin.settings);
            view.clearSelection();
            view.plugin.renderBus.invalidate('tree:structure', { reason: 'file action' });
            new Notice(`Created folder "${folderName}" and moved ${movedCount} item(s)`);
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : String(err);
            new Notice(`Failed to create folder: ${message}`);
        }
    }

    private static getCommonParentFolder(app: App, paths: string[]): TFolder | null {
        let commonParent: TFolder | null = null;
        for (const path of paths) {
            const item = app.vault.getAbstractFileByPath(path);
            if (!item) return null;
            let parent = item.parent;
            if (!parent && item instanceof TFolder && item.path === '/') {
                parent = item;
            }
            if (!commonParent) commonParent = parent;
            else if (commonParent !== parent) return null;
        }
        return commonParent;
    }

    private static promptForFolderName(app: App): Promise<string | null> {
        return new Promise((resolve) => {
            let settled = false;
            const settle = (value: string | null) => {
                if (settled) return;
                settled = true;
                resolve(value);
            };
            class FolderNameModal extends Modal {
                constructor(app: App) { super(app); }
                onOpen() {
                    const { contentEl } = this;
                    contentEl.createEl('h3', { text: 'Create new folder' });
                    const input = contentEl.createEl('input', { type: 'text', placeholder: 'Folder name', cls: 'portals-search-input' });
                    const buttonDiv = contentEl.createDiv({ cls: 'modal-button-container' });
                    const okBtn = buttonDiv.createEl('button', { text: 'Create', cls: 'mod-cta' });
                    const cancelBtn = buttonDiv.createEl('button', { text: 'Cancel' });
                    const submit = () => {
                        const val = input.value.trim();
                        settle(val || null);
                        this.close();
                    };
                    okBtn.addEventListener('click', submit);
                    cancelBtn.addEventListener('click', () => { settle(null); this.close(); });
                    input.addEventListener('keydown', (e) => {
                        if (e.key === 'Enter') {
                            e.preventDefault();
                            submit();
                        }
                    });
                    input.focus();
                    input.select();
                }
                onClose() {
                    // Escape/backdrop close must settle the awaiting caller too.
                    settle(null);
                    this.contentEl.empty();
                }
            }
            new FolderNameModal(app).open();
        });
    }

    // ──────── CUSTOMISATION HELPERS ────────

    static getCustomIcon(plugin: PortalsPlugin, path: string): string | null {
        return plugin.settings.customIcons[path] || null;
    }

    static async setCustomIcon(app: App, plugin: PortalsPlugin, view: PortalsView, path: string, displayName: string): Promise<void> {
        new IconPickerModal(app, plugin.phosphorProvider, plugin.lucideProvider, plugin, (iconKey: string) => {
            plugin.settings.customIcons[path] = iconKey;
            void plugin.saveData(plugin.settings).then(() => {
                const item = app.vault.getAbstractFileByPath(path);
                if (item instanceof TFile) {
                    view.updateFileElement(item);
                    plugin.refreshSidePortal(plugin.settings.activeSplitTab);
                    plugin.refreshSidePortal(plugin.settings.alternateActiveTab);
                } else if (!view.updateSummaryElement({ path })) {
                    view.plugin.renderBus.invalidate('tree:structure', { reason: 'icon change' });
                } else {
                    // Bookmarks/hidden list folders too, in their own containers.
                    view.plugin.refreshFolderLists();
                }
                new Notice(`Icon set for ${displayName}`);
            });
        }).open();
    }

    static async removeCustomIcon(_app: App, plugin: PortalsPlugin, view: PortalsView, path: string): Promise<void> {
        delete plugin.settings.customIcons[path];
        await plugin.saveData(plugin.settings);
        const item = _app.vault.getAbstractFileByPath(path);
        if (item instanceof TFile) {
            view.updateFileElement(item);
            plugin.refreshSidePortal(plugin.settings.activeSplitTab);
            plugin.refreshSidePortal(plugin.settings.alternateActiveTab);
        } else if (!view.updateSummaryElement({ path })) {
            view.plugin.renderBus.invalidate('tree:structure', { reason: 'icon removed' });
        } else {
            view.plugin.refreshFolderLists();
        }
        new Notice('Custom icon removed');
    }

    static async setCustomIconForTagGroup(app: App, plugin: PortalsPlugin, view: PortalsView, groupTag: string, groupKey: string): Promise<void> {
        const displayName = `#${groupTag}`;
        new IconPickerModal(app, plugin.phosphorProvider, plugin.lucideProvider, plugin, (iconKey: string) => {
            plugin.settings.customIcons[groupKey] = iconKey;
            void plugin.saveData(plugin.settings).then(() => {
                if (!view.updateSummaryElement({ tagPath: groupTag, colorKey: groupKey })) {
                    view.plugin.renderBus.invalidate('tree:structure', { reason: 'group icon change' });
                }
                new Notice(`Icon set for group ${displayName}`);
            });
        }).open();
    }

    static async removeCustomIconForTagGroup(_app: App, plugin: PortalsPlugin, view: PortalsView, groupKey: string): Promise<void> {
        delete plugin.settings.customIcons[groupKey];
        await plugin.saveData(plugin.settings);
        if (!view.updateSummaryElement({ colorKey: groupKey })) {
            view.plugin.renderBus.invalidate('tree:structure', { reason: 'group icon removed' });
        }
        new Notice('Custom icon removed');
    }

    static setCustomColor(app: App, plugin: PortalsPlugin, view: PortalsView, folder: TFolder, summaryEl: HTMLElement): void {
        const currentColor = plugin.settings.customColors[folder.path];

        new ColorPickerModal(app, plugin, summaryEl, (color) => {
            plugin.settings.customColors[folder.path] = color;
            void plugin.saveData(plugin.settings).then(() => {
                if (!view.updateSummaryElement({ path: folder.path })) {
                    view.plugin.renderBus.invalidate('tree:structure', { reason: 'folder colour change' });
                } else {
                    view.plugin.refreshFolderLists();
                }
            });
        }, () => {
            if (!view.updateSummaryElement({ path: folder.path })) {
                view.plugin.renderBus.invalidate('tree:structure', { reason: 'folder colour cancelled' });
            }
        }, currentColor).open();
    }

    static setCustomColorForFile(app: App, plugin: PortalsPlugin, view: PortalsView, file: TFile, fileEl: HTMLElement): void {
        const currentColor = plugin.settings.customColors[file.path];
        let saved = false;
        new ColorPickerModal(app, plugin, fileEl, (color) => {
            saved = true;
            plugin.settings.customColors[file.path] = color;
            void plugin.saveData(plugin.settings).then(() => {
                view.updateFileElement(file);
                plugin.refreshSidePortal(plugin.settings.activeSplitTab);
                plugin.refreshSidePortal(plugin.settings.alternateActiveTab);
            });
        }, () => {
            if (!saved) view.updateFileElement(file);
        }, currentColor).open();
    }

    static resetCustomColorForFile(_app: App, plugin: PortalsPlugin, view: PortalsView, file: TFile): void {
        delete plugin.settings.customColors[file.path];
        void plugin.saveData(plugin.settings).then(() => {
            view.updateFileElement(file);
            plugin.refreshSidePortal(plugin.settings.activeSplitTab);
            plugin.refreshSidePortal(plugin.settings.alternateActiveTab);
        });
        new Notice('File color reset');
    }

    static resetCustomColor(_app: App, plugin: PortalsPlugin, view: PortalsView, folder: TFolder): void {
        delete plugin.settings.customColors[folder.path];
        void plugin.saveData(plugin.settings).then(() => {
            if (!view.updateSummaryElement({ path: folder.path })) {
                view.plugin.renderBus.invalidate('tree:structure', { reason: 'folder colour reset' });
            } else {
                view.plugin.refreshFolderLists();
            }
        });
    }

    static setTagColor(app: App, plugin: PortalsPlugin, view: PortalsView, key: string, targetElement: HTMLElement): void {
        const currentColor = plugin.settings.tagColors[key];
        new ColorPickerModal(app, plugin, targetElement, (color) => {
            plugin.settings.tagColors[key] = color;
            void plugin.saveData(plugin.settings).then(() => {
                if (!view.updateSummaryElement({ colorKey: key })) {
                    view.plugin.renderBus.invalidate('tree:structure', { reason: 'tag colour change' });
                }
            });
                }, () => {
                if (!view.updateSummaryElement({ colorKey: key })) {
                    view.plugin.renderBus.invalidate('tree:structure', { reason: 'tag colour cancelled' });
                }
            }, currentColor).open();    
    }

    static resetTagColor(_app: App, plugin: PortalsPlugin, view: PortalsView, key: string, _targetElement: HTMLElement): void {
        delete plugin.settings.tagColors[key];
        void plugin.saveData(plugin.settings).then(() => {
            if (!view.updateSummaryElement({ colorKey: key })) {
                view.saveTreeScroll();
                view.plugin.renderBus.invalidate('tree:structure', { reason: 'tag colour reset' });
            }
        });
    }

    // ──────── RENAME HELPERS ────────

    static createRenameInput(initialValue: string, onSave: (val: string) => void, onCancel: () => void): HTMLInputElement {
        const input = createEl('input');
        input.type = 'text';
        input.value = initialValue;
        input.addClass('portals-inline-rename');

        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') { e.preventDefault(); onSave(input.value); }
            else if (e.key === 'Escape') { e.preventDefault(); onCancel(); }
        });
        return input;
    }

    private static setRenamingActive(view: PortalsView, active: boolean) {
        // In setRenamingActive
        view.containerEl.classList.toggle('portals-renaming-active', active);
    }

    static startRenameFile(app: App, plugin: PortalsPlugin, view: PortalsView, file: TFile, fileEl: HTMLElement): void {
        const nameSpan = fileEl.querySelector('.portals-item-name') as HTMLElement;
        if (!nameSpan) return;
        const isMd = file.extension === 'md';
        const hideExtension = plugin.settings.enableFileExtensionNonMD;
        const base = isMd ? file.basename : (hideExtension ? file.basename : file.name);

        let cleanedUp = false;

        const cleanup = () => {
            if (cleanedUp) return;
            cleanedUp = true;
            if (view._activeOutsideClickListener) {
                view.containerEl.doc.removeEventListener('mousedown', view._activeOutsideClickListener)
                view._activeOutsideClickListener = null;
            }
            view.renaming = false;
            PortalsActions.setRenamingActive(view, false);
            if (input.isConnected && input.parentElement) {
                const nameSpan = input.parentElement.createSpan({
                    cls: 'portals-item-name',
                    text: view.getDisplayName(file)
                });
                input.replaceWith(nameSpan);
            }
        };

        const input = PortalsActions.createRenameInput(base, (newBase) => {
            (async () => {
                if (!newBase || newBase === base) { cleanup(); return; }
                let newName: string;
                if (isMd) newName = newBase + '.' + file.extension;
                else newName = hideExtension ? newBase + '.' + file.extension : newBase;
                const nameError = validateVaultPathComponent(newName);
                if (nameError) {
                    new Notice(`Rename failed: ${nameError}`);
                    cleanup();
                    return;
                }
                const newPath = joinVaultPath(file.parent?.path, newName);
                if (!isPathUnderFolder(newPath, file.parent?.path ?? '/')) {
                    new Notice('Rename failed: invalid path.');
                    cleanup();
                    return;
                }
                view.saveTreeScroll();
                try {
                    await app.fileManager.renameFile(file, newPath);
                    new Notice('File renamed');
                } catch (err: unknown) {
                    const message = err instanceof Error ? err.message : String(err);
                    new Notice(`Rename failed: ${message}`);
                } finally {
                    cleanup();
                }
            })().catch(err => console.error('Rename error:', err));
        }, cleanup);

        input.addEventListener('click',  (e) => e.stopPropagation());
        nameSpan.replaceWith(input);
        input.focus();
        input.select();
        view.renaming = true;
        PortalsActions.setRenamingActive(view, true);

        if (view._activeOutsideClickListener) {
            view.containerEl.doc.removeEventListener('mousedown', view._activeOutsideClickListener);
            view._activeOutsideClickListener = null;
        }
        const outsideClickListener = (e: MouseEvent) => {
            if (!input.contains(e.target as Node)) {
                cleanup();
            }
        };
        view._activeOutsideClickListener = outsideClickListener;
        view.containerEl.doc.addEventListener('mousedown', outsideClickListener);

        input.addEventListener('blur', cleanup);
    }

    static startRenameFolder(app: App, plugin: PortalsPlugin, view: PortalsView, folder: TFolder, summaryEl: HTMLElement): void {
        if (folder.path === '/') {
            new Notice('Cannot rename the vault root');
            return;
        }
        const nameSpan = summaryEl.querySelector('.portals-item-name') as HTMLElement;
        if (!nameSpan) return;

        let cleanedUp = false;

        const cleanup = () => {
            if (cleanedUp) return;
            cleanedUp = true;
            if (view._activeOutsideClickListener) {
                view.containerEl.doc.removeEventListener('mousedown', view._activeOutsideClickListener);
                view._activeOutsideClickListener = null;
            }
            view.renaming = false;
            PortalsActions.setRenamingActive(view, false);
            if (input.isConnected && input.parentElement) {
                const newNameSpan = input.parentElement.createSpan({
                    cls: 'portals-item-name',
                    text: folder.name
                });
                input.replaceWith(newNameSpan);
            }
        };

        const input = PortalsActions.createRenameInput(folder.name, (newName) => {
            (async () => {
                if (!newName || newName === folder.name) { cleanup(); return; }
                const nameError = validateVaultPathComponent(newName);
                if (nameError) {
                    new Notice(`Rename failed: ${nameError}`);
                    cleanup();
                    return;
                }
                const parent = folder.parent?.path || '';
                const newPath = joinVaultPath(parent, newName);
                if (!isPathUnderFolder(newPath, parent || '/')) {
                    new Notice('Rename failed: invalid path.');
                    cleanup();
                    return;
                }
                view.saveTreeScroll();
                try {
                    await app.fileManager.renameFile(folder, newPath);
                    new Notice('Folder renamed');
                } catch (err: unknown) {
                    const message = err instanceof Error ? err.message : String(err);
                    new Notice(`Rename failed: ${message}`);
                } finally {
                    cleanup();
                }
            })().catch(err => console.error('Rename error:', err));
        }, cleanup);

        input.addEventListener('click', (e) => e.stopPropagation());
        nameSpan.replaceWith(input);
        input.focus();
        input.select();
        view.renaming = true;
        PortalsActions.setRenamingActive(view, true);

        if (view._activeOutsideClickListener) {
            view.containerEl.doc.removeEventListener('mousedown', view._activeOutsideClickListener);
            view._activeOutsideClickListener = null;
        }
        const outsideClickListener = (e: MouseEvent) => {
            if (!input.contains(e.target as Node)) {
                cleanup();
            }
        };
        view._activeOutsideClickListener = outsideClickListener;
        view.containerEl.doc.addEventListener('mousedown', outsideClickListener);

        input.addEventListener('blur', cleanup);
    }

    // Vault‑rename event handler
    // Migrate settings keyed by vault paths when a file or folder is renamed.
    // Runs from the plugin-level vault listener, so it also works when no
    // PortalsView leaf is open. Returns true when the tab bar/chrome needs a
    // refresh (folder portals, their tab order, selection or tab icons/colours).
    static migrateSettingsOnRename(plugin: PortalsPlugin, file: TAbstractFile, oldPath: string): boolean {
        let settingsChanged = false;
        let chromeChanged = false;
        const isFolder = file instanceof TFolder;
        // Capture the folder portals before mutating spaces: section-order keys
        // encode both the portal path and the full parent-folder path.
        const folderSpaces = plugin.settings.spaces
            .filter(space => space.type === 'folder')
            .map(space => space.path);

        if (isFolder) {
            const newPath = file.path;

            // Update every folder portal path, including portals nested inside
            // the renamed folder. Mutating the existing SpaceConfig preserves
            // its displayName, icon, colour, stack and quick-tab metadata.
            for (const space of plugin.settings.spaces) {
                if (space.type !== 'folder') continue;
                const next = renameFolderPath(space.path, oldPath, newPath);
                if (next === space.path) continue;
                space.path = next;
                settingsChanged = true;
                chromeChanged = true;
            }
            const selected = plugin.settings.selectedSpace;
            if (selected?.type === 'folder') {
                const next = renameFolderPath(selected.path, oldPath, newPath);
                if (next !== selected.path) {
                    selected.path = next;
                    settingsChanged = true;
                    chromeChanged = true;
                }
            }
            const previous = plugin.settings.previousSelectedSpace;
            if (previous?.type === 'folder') {
                const next = renameFolderPath(previous.path, oldPath, newPath);
                if (next !== previous.path) {
                    previous.path = next;
                    settingsChanged = true;
                }
            }
            const nextOpenFolders = plugin.settings.openFolders
                .map(path => renameFolderPath(path, oldPath, newPath));
            if (nextOpenFolders.some((path, index) => path !== plugin.settings.openFolders[index])) {
                plugin.settings.openFolders = nextOpenFolders;
                settingsChanged = true;
            }
            const nextTabBarOrder = plugin.settings.tabBarOrder
                .map(entry => entry.startsWith('folder:')
                    ? `folder:${renameFolderPath(entry.slice('folder:'.length), oldPath, newPath)}`
                    : entry);
            if (nextTabBarOrder.some((entry, index) => entry !== plugin.settings.tabBarOrder[index])) {
                plugin.settings.tabBarOrder = nextTabBarOrder;
                settingsChanged = true;
                chromeChanged = true;
            }
        }

        const preferenceMigration = migratePathPreferencesOnRename(
            plugin.settings,
            folderSpaces,
            oldPath,
            file.path,
            isFolder,
        );
        settingsChanged = settingsChanged || preferenceMigration.changed;
        if (preferenceMigration.chromeChanged) chromeChanged = true;

        if (settingsChanged) {
            void plugin.saveData(plugin.settings);
        }
        return chromeChanged;
    }

    // In-place update for an already-rendered file row after a same-folder rename.
    static updateFileRowOnRename(view: PortalsView, file: TFile, oldPath: string): void {
        const slashIndex = oldPath.lastIndexOf('/');
        const oldDir = slashIndex === -1 ? '/' : oldPath.substring(0, slashIndex);
        const newDir = file.parent?.path || '/';
        if (oldDir !== newDir) {
            return;
        }
        const element = view.fileElementMap.get(oldPath);
        if (!element) {
            return;
        }
        const nameSpan = element.querySelector('.portals-item-name') as HTMLElement;
        if (nameSpan) nameSpan.innerText = view.getDisplayName(file);
        element.dataset.path = file.path;
        view.fileElementMap.delete(oldPath);
        view.fileElementMap.set(file.path, element);
    }

    static async setFileAsContextNote(app: App, plugin: PortalsPlugin, view: PortalsView, file: TFile): Promise<void> {
        if (file.extension !== 'md' || !file.parent) return;
        const parentFolder = file.parent;
        const folderName = file.basename;
        const contextNoteName = `${folderName}.md`;
        const newFolderPath = joinVaultPath(parentFolder.path, folderName);

        if (app.vault.getAbstractFileByPath(newFolderPath)) {
            new Notice(`A folder named "${folderName}" already exists.`);
            return;
        }
        
        const icon = plugin.settings.customIcons[file.path] ?? null;
        const color = plugin.settings.customColors[file.path] ?? null;

        view.saveTreeScroll();
        try {
            await app.vault.createFolder(newFolderPath);
            const newFilePath = joinVaultPath(newFolderPath, contextNoteName);
            await app.fileManager.renameFile(file, newFilePath);

            if (icon) {
                plugin.settings.customIcons[newFolderPath] = icon;
            }
            if (color) {
                plugin.settings.customColors[newFolderPath] = color;
            }
            await plugin.saveData(plugin.settings);
            view.plugin.renderBus.invalidate('tree:structure', { reason: 'file action' });
            new Notice(`"${file.basename}" set as context note of "${folderName}".`);
        } catch (err) {
            new Notice(`Failed to set as context note: ${err}`);
        }
    }
}