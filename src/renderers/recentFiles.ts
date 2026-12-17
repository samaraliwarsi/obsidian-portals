import { App, TFile } from 'obsidian';
import type PortalsPlugin from '../main';
import type { PortalsView } from '../view';
import { ContextMenuFactory } from '../utils/contextMenuFactory';
import { FileItemFactory, getFileOpenState } from '../utils/fileItemFactory';


export class RecentFilesRenderer {
    private app: App;
    private plugin: PortalsPlugin;
    private view: PortalsView;
    private container: HTMLElement | null = null;

    constructor(app: App, plugin: PortalsPlugin, view: PortalsView) {
        this.app = app;
        this.plugin = plugin;
        this.view = view;
    }

    setContainer(container: HTMLElement): void {
        this.container = container;
    }

    render(): void {
        if (!this.container) return;

        const contentEl = this.container;
        contentEl.empty();

        const recentFiles = this.plugin.settings.recentFilesList || [];
        const existingRecentFiles = recentFiles
            .map(path => this.app.vault.getAbstractFileByPath(path))
            .filter((file): file is TFile => file instanceof TFile);

        if (existingRecentFiles.length === 0) {
            contentEl.createEl('p', { text: 'No recent files.', cls: 'portals-context-note-message' });
            return;
        }

        const openFiles = this.view.getOpenFilePaths();
        const activePath = this.app.workspace.getActiveFile()?.path;

        for (const file of existingRecentFiles) {
            const fileEl = contentEl.createDiv({ cls: 'file-item recent-file-item' });
            const iconSpan = fileEl.createSpan({ cls: 'file-icon' });
            this.plugin.renderCustomIcon(iconSpan, file.path, 'file');
            // file name
            const nameSpan = fileEl.createSpan({ text: this.view.getDisplayName(file) });
            nameSpan.addClass('portals-item-name');
            fileEl.dataset.path = file.path;
            // open dot / extension badge
            const openState = getFileOpenState(file.path, activePath, openFiles);
            let openDotspan: HTMLSpanElement | null = null;
            if (openState !== 'none') {
                openDotspan = fileEl.createSpan({
                    cls: openState === 'active' ? 'open-dot' : 'open-dot open-dot-inactive',
                });
            }
            const enableExtBadge = this.plugin.settings.enableFileExtensionNonMD && file.extension && file.extension !== 'md';
            if (enableExtBadge) {
                const extSpan = fileEl.createSpan({ cls: 'file-extension' });
                extSpan.setText('.' + file.extension.toUpperCase());
                if (openDotspan) {
                    openDotspan.classList.add('open-dot-hidden');
                }
                if (openState === 'active') {
                    extSpan.addClass('is-open');
                } else if (openState === 'inactive') {
                    extSpan.addClass('is-open-inactive');
                }
            }
            const reminderIndicator = this.plugin.settings.reminderTreeIndicator;
            if (reminderIndicator === 'dynamic' || reminderIndicator === 'simple') {
                FileItemFactory.applyReminderIndicator(fileEl, file, this.app, this.plugin);
            }
            

            // custom color 
            const savedColor = this.plugin.settings.customColors[file.path];
            const iconEl = fileEl.querySelector('.file-icon i') as HTMLElement;
            if (savedColor) {
                fileEl.classList.add('has-file-color');
                fileEl.setCssProps({ '--file-color': savedColor });
                if (iconEl) {
                    iconEl.classList.remove('has-file-color');
                }
            } else {
                fileEl.classList.remove('has-file-color');
                fileEl.setCssProps({ '--file-color': '' });
                if (iconEl) {
                    iconEl.classList.remove('has-file-color');
                }
            }
            fileEl.addEventListener('click', (e: MouseEvent) => {
                e.stopPropagation();
                if (e.metaKey || e.ctrlKey) {
                    e.preventDefault();
                    void this.app.workspace.getLeaf('tab').openFile(file);
                } else if (e.shiftKey) {
                    e.preventDefault();
                    void this.app.workspace.getLeaf('split').openFile(file);
                } else {
                    void this.app.workspace.getLeaf().openFile(file);
                }
            });

            fileEl.addEventListener('contextmenu', (e: MouseEvent) => {
                e.stopPropagation();
                e.preventDefault();
                ContextMenuFactory.showFileMenu(this.view, file, fileEl, e);
            });

            fileEl.addEventListener('mouseup', (e: MouseEvent) => {
                if (e.button === 1) {
                    e.preventDefault();
                    e.stopPropagation();
                    this.view.openFileInNewTab(file);
                }
            });

            this.view.addHoverPreview(fileEl, file.path);
        }
    }
}