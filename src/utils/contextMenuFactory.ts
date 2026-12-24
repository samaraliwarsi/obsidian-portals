import { Menu, TFile, TFolder, MenuItem, Notice } from 'obsidian';
import type { PortalsView } from '../view';
import type { SpaceConfig, PortalStack, Frontmatter } from '../types';
import { IconPickerModal } from '../modals/native/iconPicker';
import { getContextNote, createContextNote, isContextNote } from '../renderers/contextNotes';
import { SetQuickTabNumberModal } from '../modals/quickTabNumberModal';
import { PortalsActions } from './portalsActions';
import { FrontmatterPopup } from '../modals/frontmatterPopup';
import { ColorPickerModal } from '../modals/colorModal';
import { RenamePortalModal } from '../modals/renamePortalModal';
import { isProtectedPortalFolderPath } from './pathHelpers';

interface MenuItemWithSubmenu extends MenuItem {
    setSubmenu(): Menu;
}

interface InternalMenuItem {
    dom?: HTMLElement;
    iconEl?: HTMLElement;
    section?: string;
}

function getMenuItems(menu: Menu): InternalMenuItem[] {
    const internal = menu as unknown as { items?: InternalMenuItem[] };
    return Array.isArray(internal.items) ? internal.items : [];
}

function getMenuItemIcon(item: InternalMenuItem): string | null {
    const svg = item.iconEl?.firstElementChild;
    if (!svg?.classList) return null;
    for (const className of Array.from(svg.classList)) {
        if (className !== 'svg-icon') return className;
    }
    return null;
}

// Obsidian's file-menu listener adds Open/Rename/Delete items for every plugin
// that fires file-menu. Community plugins share the same event dispatch, so only
// remove items matching the core command signatures (section + icon) rather than
// filtering by section alone.
function removeNativeMenuDuplicates(menu: Menu, ownItems: Set<InternalMenuItem>, hasOwnRename: boolean): void {
    const internal = menu as unknown as { items?: InternalMenuItem[] };
    const items = internal.items;
    if (!Array.isArray(items)) return;

    for (let i = items.length - 1; i >= 0; i--) {
        const item = items[i];
        if (!item || ownItems.has(item)) continue;

        const section = item.section ?? '';
        const icon = getMenuItemIcon(item);
        const isNativeOpenTab = section === 'open' && icon === 'lucide-file-plus';
        const isNativeOpenRight = section === 'open' && icon === 'lucide-separator-vertical';
        const isNativeRename = hasOwnRename && section === 'action' && icon === 'lucide-edit-3';
        const isNativeDelete = section === 'danger' && icon === 'lucide-trash-2';

        if (isNativeOpenTab || isNativeOpenRight || isNativeRename || isNativeDelete) {
            item.dom?.remove();
            items.splice(i, 1);
        }
    }
}

export class ContextMenuFactory {

    /**
     * File item context menu (main tree and side tabs)
     */
    static showFileMenu(view: PortalsView, file: TFile, fileEl: HTMLElement, event: MouseEvent): void {
        const menu = new Menu();

        menu.addItem(item => item
            .setTitle('Open in new tab')
            .setIcon('document')
            .onClick(() => view.app.workspace.getLeaf('tab').openFile(file)));

        menu.addItem(item => item
            .setTitle('Open to the right')
            .setIcon('file-symlink')
            .onClick(() => view.app.workspace.getLeaf('split', 'vertical').openFile(file)));
        
        menu.addItem(item => item
            .setTitle('Open below')
            .setIcon('file-down')
            .onClick(() => view.app.workspace.getLeaf('split', 'horizontal').openFile(file)));

        menu.addItem(item => item
            .setTitle('Edit frontmatter')
            .setIcon('list-plus')
            .onClick(() => {
                if ((view.plugin.settings.activeSplitTab === 'properties' || view.plugin.settings.alternateActiveTab === 'properties') && view.clinicRenderer) {
                    view.clinicRenderer.openFrontmatterModal([file]);
                } else {
                    new FrontmatterPopup(view.app, view.plugin, view, [file], undefined, event.doc).open()
                }
            }));

        menu.addSeparator();

        menu.addItem(item => item
            .setTitle('Delete')
            .setIcon('trash')
            .setWarning(true)
            .onClick(() => PortalsActions.deleteFile(view.app, view.plugin, view, file)));

        const isInMainTree = fileEl.closest('.portals-tree-container') !== null;
            
        if (isInMainTree) {
            menu.addItem(item => item
                .setTitle('Duplicate')
                .setIcon('copy')
                .onClick(() => PortalsActions.duplicateFile(view.app, view.plugin, view, file)));

            menu.addItem(item => item
                .setTitle('Rename')
                .setIcon('pencil')
                .onClick(() => PortalsActions.startRenameFile(view.app, view.plugin, view, file, fileEl)));
        }

        menu.addItem(item => item
            .setTitle('Hide')
            .setIcon('eye-off')
            .onClick(() => view.hideItem(file.path)));

        // Icon / color options (respect tree style)
        const style = view.plugin.settings.treeStyle;
        if (style !== 'minimal' && style !== 'shades') {
            menu.addSeparator();
            menu.addItem(item => item
                .setTitle('Set custom icon')
                .setIcon('image')
                .onClick(() => PortalsActions.setCustomIcon(view.app, view.plugin, view, file.path, file.name)));
            if (PortalsActions.getCustomIcon(view.plugin, file.path)) {
                menu.addItem(item => item
                    .setTitle('Remove custom icon')
                    .setIcon('trash')
                    .onClick(() => PortalsActions.removeCustomIcon(view.app, view.plugin, view, file.path)));
            }
        }

        menu.addSeparator();
        menu.addItem(item => item
            .setTitle('Set color')
            .setIcon('palette')
            .onClick(() => PortalsActions.setCustomColorForFile(view.app, view.plugin, view, file, fileEl)));
        if (view.plugin.settings.customColors[file.path]) {
            menu.addItem(item => item
                .setTitle('Reset color')
                .setIcon('undo')
                .onClick(() => PortalsActions.resetCustomColorForFile(view.app, view.plugin, view, file)));
        }

        if (file.extension === 'md') {
            menu.addSeparator();
            const prop = view.plugin.settings.reminderProperty || 'remind_at';
            const fm: Frontmatter | undefined = view.app.metadataCache.getFileCache(file)?.frontmatter;
            const hasReminder = fm?.[prop];

            menu.addItem(item => item
                .setTitle(hasReminder ? 'Change reminder' : 'Set reminder')
                .setIcon('bell')
                .onClick(() => view.plugin.promptForReminder(file)));

            if (hasReminder) {
                menu.addItem(item => item
                    .setTitle('Remove reminder')
                    .setIcon('bell-off')
                    .onClick(() => {
                        void (async () => {
                            try {
                                await view.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
                                    delete fm[prop];
                                });
                                new Notice('Reminder removed');
                            } catch (err) {
                                console.error('[Portals] failed to remove reminder', err);
                                new Notice('Failed to remove reminder.');
                            }
                        })();
                    }));
            }
        }

        if (view.plugin.settings.selectedSpace?.type === 'folder' && file.extension === 'md') {
            menu.addSeparator();
            menu.addItem(item => item
                .setTitle('New folder with context')
                .setIcon('folder-input')
                .onClick(() => PortalsActions.setFileAsContextNote(view.app, view.plugin, view, file)));
        }
        const ownItems = new Set(getMenuItems(menu));
        view.app.workspace.trigger('file-menu', menu, file, 'file-explorer');
        removeNativeMenuDuplicates(menu, ownItems, isInMainTree);
        menu.showAtPosition({ x: event.clientX, y: event.clientY }, event.doc);
    }

    /**
     * Folder context menu
     */
    static showFolderMenu(view: PortalsView, folder: TFolder, summaryEl: HTMLElement, event: MouseEvent): void {
        const menu = new Menu();

        menu.addItem(item => item
            .setTitle('New note')
            .setIcon('document')
            .onClick(() => PortalsActions.newNoteInFolder(view.app, view.plugin, view, folder)));

        menu.addItem(item => item
            .setTitle('New folder')
            .setIcon('folder')
            .onClick(() => PortalsActions.newFolderInFolder(view.app, view.plugin, view, folder)));

        menu.addItem(item => item
            .setTitle('New canvas')
            .setIcon('layout-dashboard')
            .onClick(() => PortalsActions.newCanvasInFolder(view.app, view.plugin, view, folder)));
        
        menu.addItem(item => item
            .setTitle('New base')
            .setIcon('database')
            .onClick(() => PortalsActions.createNewBaseFile(view.app, view.plugin, view, folder)));

        if (view.plugin.settings.enableContextNotes) {
            const contextNote = folder.children.find((child): child is TFile =>
                child instanceof TFile && isContextNote(view.app, view.plugin, child, folder));
            if (contextNote) {
                menu.addItem(item => item
                    .setTitle('Open context note')
                    .setIcon('document')
                    .onClick(() => view.app.workspace.getLeaf().openFile(contextNote)));
                menu.addItem(item => item
                    .setTitle('Delete context note')
                    .setIcon('trash')
                    .setWarning(true)
                    .onClick(() => {
                        view.saveScrollWithAnchor(summaryEl);
                        void PortalsActions.deleteFile(view.app, view.plugin, view, contextNote)
                    }));
            } else {
                menu.addItem(item => item
                    .setTitle('Create context note')
                    .setIcon('plus')
                    .onClick(async () => {
                        view.saveScrollWithAnchor(summaryEl);
                        await createContextNote(view.app, view.plugin, folder);
                    }));
            }
        }
        menu.addSeparator();

        menu.addItem(item => item
            .setTitle('Reorder sub-folders')
            .setIcon('arrow-up-down')
            .onClick(() => view.reorderChildItemsFromElement(summaryEl)));
        menu.addSeparator();
        

        const protectedPortalFolder = isProtectedPortalFolderPath(folder.path, view.plugin.settings.spaces);
        if (folder.path !== '/') {
            if (!protectedPortalFolder) {
                menu.addItem(item => item
                    .setTitle('Delete')
                    .setIcon('trash')
                    .setWarning(true)
                    .onClick(() => PortalsActions.deleteFolder(view.app, view.plugin, view, folder)));
            }

            menu.addItem(item => item
                .setTitle('Duplicate')
                .setIcon('copy')
                .onClick(() => PortalsActions.duplicateFolder(view.app, view.plugin, view, folder)));

            menu.addItem(item => item
                .setTitle('Rename')
                .setIcon('pencil')
                .onClick(() => PortalsActions.startRenameFolder(view.app, view.plugin, view, folder, summaryEl)));
        }

        // Hide conditional to portal forming folder
        if (folder.path !== view.plugin.settings.selectedSpace?.path) {
            menu.addItem(item => item
                .setTitle('Hide')
                .setIcon('eye-off')
                .onClick(() => view.hideItem(folder.path)));
        }

        const style = view.plugin.settings.treeStyle;
        if (style !== 'minimal' && style !== 'shades') {
            menu.addSeparator();
            menu.addItem(item => item
                .setTitle('Set custom icon')
                .setIcon('image')
                .onClick(() => PortalsActions.setCustomIcon(view.app, view.plugin, view, folder.path, folder.name)));
            if (PortalsActions.getCustomIcon(view.plugin, folder.path)) { //check
                menu.addItem(item => item
                    .setTitle('Remove custom icon')
                    .setIcon('trash')
                    .onClick(() => PortalsActions.removeCustomIcon(view.app, view.plugin, view, folder.path)));
            }
        }

        const canSetColor = style !== 'shades' && style !== 'hues' && !(view.plugin.tabColorsDriveSummaries());
        if (canSetColor) {
            menu.addSeparator();
            menu.addItem(item => item
                .setTitle('Set color')
                .setIcon('palette')
                .onClick(() => PortalsActions.setCustomColor(view.app, view.plugin, view, folder, summaryEl.parentElement!)));
            if (view.plugin.settings.customColors[folder.path]) {
                menu.addItem(item => item
                    .setTitle('Reset color')
                    .setIcon('undo')
                    .onClick(() => PortalsActions.resetCustomColor(view.app, view.plugin, view, folder)));
            }
        }

        const ownItems = new Set(getMenuItems(menu));
        view.app.workspace.trigger('file-menu', menu, folder, 'file-explorer');
        removeNativeMenuDuplicates(menu, ownItems, folder.path !== '/');
        menu.showAtPosition({ x: event.clientX, y: event.clientY }, event.doc);
    }

    /**
     * Portal tab context menu
     */
    static showPortalTabMenu(
        view: PortalsView,
        space: SpaceConfig,
        event: MouseEvent
    ): void {
        const menu = new Menu();

        menu.addItem(item => item
            .setTitle('Set quick tab number…')
            .setIcon('hashtag')
            .onClick(() => new SetQuickTabNumberModal(view.app, view.plugin, space, undefined, view.containerEl.doc).open()));

        menu.addSeparator();

        menu.addItem(item => item
            .setTitle('Rename portal')
            .setIcon('pencil')
            .onClick(() => view.renamePortal(space, event.doc)));

        if (space.displayName) {
            menu.addItem(item => item
                .setTitle('Reset name')
                .setIcon('undo')
                .onClick(() => view.resetPortalName(space)));
        }

        const compositeKey = `${space.type}:${space.path}`;
        menu.addItem(item => item
            .setTitle('Change icon')
            .setIcon('image')
            .onClick(() => {
                new IconPickerModal(view.app, view.plugin.phosphorProvider, view.plugin.lucideProvider, view.plugin, (iconKey) => {
                    view.plugin.settings.customIcons[compositeKey] = iconKey;
                    void view.plugin.saveSettings('chrome', { reason: 'tab appearance' }).then(() => {
                        view.refreshTabBarVisuals();
                    });
                }).open();
            }));
        if (view.plugin.settings.customIcons[compositeKey]) {
            menu.addItem(item => item
                .setTitle('Reset icon')
                .setIcon('trash')
                .onClick(() => {
                    delete view.plugin.settings.customIcons[compositeKey];
                    void view.plugin.saveSettings('chrome', { reason: 'tab appearance' }).then(() => {
                        view.refreshTabBarVisuals();
                    });
                })
            );
        }

        const tabColor = view.plugin.settings.tabColorEnabled;
        const panelStyle = view.plugin.settings.filePaneColorStyle;
        if (tabColor || panelStyle === 'gradient' || panelStyle === 'solid') {
            menu.addItem(item => item
                .setTitle('Set color')
                .setIcon('palette')
                .onClick(() => {
                    const dummyEl = view.containerEl.createDiv();
                    dummyEl.remove();
                    new ColorPickerModal(view.app, view.plugin, dummyEl, (color: string) => {
                        view.saveTreeScroll();
                        space.color = color;
                        // Reverted to a single full repaint: narrowing this to chrome (or
                        // chrome + tree) left side panels inconsistent. Reported as a bug
                        // rather than shipped half-updated.
                        void view.plugin.saveSettings('all', { reason: 'tab colour changed' }).then(() => {
                            view.refreshTabBarVisuals();
                        });
                    }, () => {
                        view.renderChrome();
                    }, space.color).open();
                }));
            if (space.color && space.color !== 'transparent') {
                menu.addItem(item => item
                    .setTitle('Reset color')
                    .setIcon('undo')
                    .onClick(() => {
                        view.saveTreeScroll();
                        space.color = 'transparent';
                        void view.plugin.saveSettings('all', { reason: 'tab colour reset' });
                    }));
            }
        }

        menu.addSeparator();
        menu.addItem(item => item
            .setTitle('Add to new stack')
            .setIcon('stack')
            .onClick(() => {
                view.createNewStackWithPortal(space);
                // Submenus do not always dismiss themselves on mobile.
                menu.hide();
            }));

        const otherStacks = view.plugin.settings.portalStacks.filter(s => s.id !== space.stackId);
        if (otherStacks.length > 0) {
            menu.addItem(parentItem => {
                parentItem.setTitle('Add to existing stack')
                    .setIcon('arrow-right');
                const subMenu = (parentItem as MenuItemWithSubmenu).setSubmenu();
                for (const stack of otherStacks) {
                    subMenu.addItem((subItem: MenuItem) => subItem
                        .setTitle(stack.name)
                        .onClick(() => {
                            space.stackId = stack.id;
                            view.rebuildTabBarOrder();
                            // Close once the stack assignment is committed: on mobile
                            // a submenu item can leave both menus on screen.
                            void view.plugin.saveSettings('chrome', { reason: 'tab appearance' })
                                .then(() => menu.hide());
                        }));
                }
            });
        }

        if (space.stackId) {
            menu.addItem(item => item
                .setTitle('Remove from stack')
                .setIcon('arrow-left')
                .onClick(() => {
                    const compositeKey = `${space.type}:${space.path}`;
                    delete space.stackId;
                    if (!view.plugin.settings.tabBarOrder.includes(compositeKey)) {
                        view.plugin.settings.tabBarOrder.push(compositeKey);
                    }
                    void view.plugin.saveSettings('chrome', { reason: 'tab appearance' })
                        .then(() => menu.hide());
                }));
        }

        menu.showAtPosition({ x: event.clientX, y: event.clientY }, event.doc);
    }

    /**
     * Stack header context menu
     */
    static showStackHeaderMenu(
        view: PortalsView,
        stack: PortalStack,
        event: MouseEvent
    ): void {
        const menu = new Menu();

        menu.addItem(item => item
            .setTitle('Rename stack')
            .setIcon('pencil')
            .onClick(() => {
                new RenamePortalModal(view.app, stack.name, (newName: string) => {
                    stack.name = newName.trim() || 'Stack';
                    void view.plugin.saveSettings('chrome', { reason: 'tab appearance' });
                }, undefined, view.containerEl.doc).open();
            }));
        const stackKey = `stack:${stack.id}`;
        menu.addItem(item => item
            .setTitle('Change icon')
            .setIcon('image')
            .onClick(() => {
                new IconPickerModal(view.app, view.plugin.phosphorProvider, view.plugin.lucideProvider, view.plugin, (iconKey) => {
                    view.plugin.settings.customIcons[stackKey] = iconKey;
                    void view.plugin.saveSettings('chrome', { reason: 'tab appearance' }).then(() => {
                        view.refreshTabBarVisuals();
                    });
                }).open();
            }));
        if (view.plugin.settings.customIcons[stackKey]) {
            menu.addItem(item => item
                .setTitle('Reset icon')
                .setIcon('trash')
                .onClick(() => {
                    delete view.plugin.settings.customIcons[stackKey];
                    void view.plugin.saveSettings('chrome', { reason: 'tab appearance' }).then(() => {
                        view.refreshTabBarVisuals();
                    });
                }));
        }
        
        menu.addItem(item => item
            .setTitle('Set color')
            .setIcon('palette')
            .onClick(() => {
                const dummyEl = view.containerEl.createDiv();
                    dummyEl.remove();
                new ColorPickerModal(view.app, view.plugin,  dummyEl, (color: string) => {
                    stack.color = color;
                    void view.plugin.saveSettings('chrome', { reason: 'tab appearance' }).then(() => {
                        view.refreshTabBarVisuals();
                    });
                }, () => { 
                    view.renderChrome();
                }, stack.color).open();
            }));

        if (stack.color && stack.color !== 'transparent') {
            menu.addItem(item => item
                .setTitle('Reset color')
                .setIcon('undo')
                .onClick(() => {
                    stack.color = 'transparent';
                    void view.plugin.saveSettings('chrome', { reason: 'tab appearance' }).then(() => {
                        view.refreshTabBarVisuals();
                    });
                }));
        }

        menu.addSeparator();

        menu.addItem(item => item
            .setTitle('Delete stack')
            .setIcon('trash')
            .setWarning(true)
            .onClick(() => {
                const portalsInStack = view.plugin.settings.spaces.filter(s => s.stackId === stack.id);
                portalsInStack.forEach(s => delete s.stackId);
                view.plugin.settings.portalStacks = view.plugin.settings.portalStacks.filter(s => s.id !== stack.id);
                view.plugin.settings.tabBarOrder = view.plugin.settings.tabBarOrder.filter(entry => entry !== `stack:${stack.id}`);
                void view.plugin.saveSettings('chrome', { reason: 'tab appearance' });
            }));

        menu.showAtPosition({ x: event.clientX, y: event.clientY }, event.doc);
    }

    // Right‑click menu for the main tag portal’s header summary (e.g. “#project”)
    static showTagContextMenu(
        view: PortalsView,
        tagName: string,
        _iconName: string,
        anchorEl: HTMLElement,
        event: MouseEvent
    ): void {
        const menu = new Menu();

        // Hide only if its not portal root
        if (tagName !== view.plugin.settings.selectedSpace?.path) {
            menu.addItem(item => item
                .setTitle('Hide')
                .setIcon('eye-off')
                .onClick(() => view.hideItem(`tag:${tagName}`))
            );
        }

        // After existing menu items, before context‑note actions
        menu.addSeparator();
        menu.addItem(item => item
            .setTitle('Reorder groups/subtags')
            .setIcon('arrow-up-down')
            .onClick(() => view.reorderChildItemsFromElement(anchorEl)));
        

        // Context‑note actions
        if (view.plugin.settings.enableContextNotes) {
            menu.addSeparator();
            const contextNote = getContextNote(view.app, view.plugin, tagName);
            if (contextNote) {
                menu.addItem(item => item
                    .setTitle('Open context note')
                    .setIcon('document')
                    .onClick(() => view.app.workspace.getLeaf().openFile(contextNote)));
                menu.addItem(item => item
                    .setTitle('Delete context note')
                    .setIcon('trash')
                    .setWarning(true)
                    .onClick(() => {
                        view.saveScrollWithAnchor(anchorEl);
                        void PortalsActions.deleteFile(view.app, view.plugin, view, contextNote)
                    }));
            } else {
                menu.addItem(item => item
                    .setTitle('Create context note')
                    .setIcon('plus')
                    .onClick(async () => {
                        view.saveScrollWithAnchor(anchorEl);
                        await createContextNote(view.app, view.plugin, tagName);
                    }));
            }
        }

        menu.showAtPosition({ x: event.clientX, y: event.clientY }, event.doc);
    }

    /**
     * Right‑click menu for a group tag within a tag portal (e.g. group “urgent” under #project)
     */
    static showGroupTagContextMenu(
        view: PortalsView,
        tagName: string,
        groupKey: string,
        groupTag: string,
        detailsEl: HTMLElement,
        anchorEl: HTMLElement,
        event: MouseEvent
    ): void {
        const menu = new Menu();
        const style = view.plugin.settings.treeStyle;

        // Icon option (if style allows)
        const canSetIcon = style !== 'minimal' && style !== 'shades';
        if (canSetIcon) {
            menu.addItem(item => item
                .setTitle('Set custom icon')
                .setIcon('image')
                .onClick(() => PortalsActions.setCustomIconForTagGroup(view.app, view.plugin, view, groupTag, groupKey)));
            if (PortalsActions.getCustomIcon(view.plugin, groupKey)) {
                menu.addItem(item => item
                    .setTitle('Remove custom icon')
                    .setIcon('trash')
                    .onClick(() => PortalsActions.removeCustomIconForTagGroup(view.app, view.plugin, view, groupKey)));
            }
        }

        // Color option (if style allows)
        const canSetColor = style !== 'shades' && style !== 'hues' &&
            !(view.plugin.tabColorsDriveSummaries());
        if (canSetColor) {
            menu.addSeparator();
            const currentColor = view.plugin.settings.tagColors[groupKey];
            menu.addItem(item => item
                .setTitle('Set color')
                .setIcon('palette')
                .onClick(() => PortalsActions.setTagColor(view.app, view.plugin, view, groupKey, detailsEl)));
            if (currentColor) {
                menu.addItem(item => item
                    .setTitle('Reset color')
                    .setIcon('undo')
                    .onClick(() => PortalsActions.resetTagColor(view.app, view.plugin, view, groupKey, detailsEl)));
            }
        }

        // Context‑note actions
        if (view.plugin.settings.enableContextNotes) {
            menu.addSeparator();
            const contextNote = getContextNote(view.app, view.plugin, groupTag);
            if (contextNote) {
                menu.addItem(item => item
                    .setTitle('Open context note')
                    .setIcon('document')
                    .onClick(() => view.app.workspace.getLeaf().openFile(contextNote)));
                menu.addItem(item => item
                    .setTitle('Delete context note')
                    .setIcon('trash')
                    .setWarning(true)
                    .onClick(() => {
                        view.saveScrollWithAnchor(anchorEl);
                        void PortalsActions.deleteFile(view.app, view.plugin, view, contextNote)
                    }));
            } else {
                menu.addItem(item => item
                    .setTitle('Create context note')
                    .setIcon('plus')
                    .onClick(async () => {
                        view.saveScrollWithAnchor(anchorEl);
                        await createContextNote(view.app, view.plugin, groupTag);
                    }));
            }
        }

        menu.showAtPosition({ x: event.clientX, y: event.clientY }, event.doc);
    }

    /**
     * Right‑click menu for a subtag node (e.g. “#project/ideas”)
     */
    static showSubtagNodeContextMenu(
        view: PortalsView,
        tagName: string,
        nodeFullPath: string,
        _iconName: string,
        detailsEl: HTMLElement,
        anchorEl: HTMLElement,
        event: MouseEvent
    ): void {
        const menu = new Menu();
        const style = view.plugin.settings.treeStyle;
        const nodeKey = `tag:${tagName}/node:${nodeFullPath}`;

        // Reorder sub‑items (if there are any direct children)
        const childrenContainer = (anchorEl).parentElement?.querySelector('.folder-children');
        if (childrenContainer && childrenContainer.querySelector(':scope > .folder-details > .folder-summary')) {
            menu.addSeparator();
            menu.addItem(item => item
                .setTitle('Reorder sub‑items')
                .setIcon('arrow-up-down')
                .onClick(() => view.reorderChildItemsFromElement(anchorEl)));
        }

        // Hide
        menu.addItem(item => item
            .setTitle('Hide')
            .setIcon('eye-off')
            .onClick(() => view.hideItem(nodeKey)));

        // Icon option
        const canSetIcon = style !== 'minimal' && style !== 'shades';
        if (canSetIcon) {
            menu.addItem(item => item
                .setTitle('Set custom icon')
                .setIcon('image')
                .onClick(() => PortalsActions.setCustomIconForTagGroup(view.app, view.plugin, view, nodeFullPath, nodeKey)));
            if (PortalsActions.getCustomIcon(view.plugin, nodeKey)) {
                menu.addItem(item => item
                    .setTitle('Remove custom icon')
                    .setIcon('trash')
                    .onClick(() => PortalsActions.removeCustomIconForTagGroup(view.app, view.plugin, view, nodeKey)));
            }
        }

        // Color option
        const canSetColor = style !== 'shades' && style !== 'hues' &&
            !(view.plugin.tabColorsDriveSummaries());
        if (canSetColor) {
            menu.addSeparator();
            const currentColor = view.plugin.settings.tagColors[nodeKey];
            menu.addItem(item => item
                .setTitle('Set color')
                .setIcon('palette')
                .onClick(() => PortalsActions.setTagColor(view.app, view.plugin, view, nodeKey, detailsEl)));
            if (currentColor) {
                menu.addItem(item => item
                    .setTitle('Reset color')
                    .setIcon('undo')
                    .onClick(() => PortalsActions.resetTagColor(view.app, view.plugin, view, nodeKey, detailsEl)));
            }
        }

        // Context‑note actions
        if (view.plugin.settings.enableContextNotes) {
            menu.addSeparator();
            const contextNote = getContextNote(view.app, view.plugin, nodeFullPath);
            if (contextNote) {
                menu.addItem(item => item
                    .setTitle('Open context note')
                    .setIcon('document')
                    .onClick(() => view.app.workspace.getLeaf().openFile(contextNote)));
                menu.addItem(item => item
                    .setTitle('Delete context note')
                    .setIcon('trash')
                    .setWarning(true)
                    .onClick(() => {
                        view.saveScrollWithAnchor(anchorEl);
                        void PortalsActions.deleteFile(view.app, view.plugin, view, contextNote)
                    }));
            } else {
                menu.addItem(item => item
                    .setTitle('Create context note')
                    .setIcon('plus')
                    .onClick(async () => {
                        view.saveScrollWithAnchor(anchorEl);
                        await createContextNote(view.app, view.plugin, nodeFullPath);
                    }));
            }
        }

        menu.showAtPosition({ x: event.clientX, y: event.clientY }, event.doc);
    }
}