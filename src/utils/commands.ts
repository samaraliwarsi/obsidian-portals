import { Notice } from "obsidian";
import PortalsPlugin from "../main";
import { PortalsView, VIEW_TYPE_PORTALS } from "../view";
import { getGuideUrl } from "./Proxies/urls";
import { VIEW_TYPE_ALT_SIDE_PANEL } from "../renderers/RightSideView";
import { AppearanceRulesModal } from "../modals/native/appearanceRulesModal";

export function registerAllCommands (plugin: PortalsPlugin) {
    plugin.addCommand({
        id: 'open-portal-view',
        name: 'Open explorer',
        callback: () => {
            void plugin.activateView();
        }
    });

    plugin.addCommand({
        id: 'set-reminder',
        name: 'Set reminder for current file',
        checkCallback: (checking) => {
            const file = plugin.app.workspace.getActiveFile();
            if (file) {
                if (!checking) plugin.promptForReminder(file);
                return true;
            }
            return false;
        }
    });

    plugin.addCommand({
        id: 'add-portal-tab',
        name: 'Add portal tab',
        callback: () => {
            const leaf = plugin.app.workspace.getLeavesOfType(VIEW_TYPE_PORTALS)[0];
            if (leaf && leaf.view instanceof PortalsView) {
                leaf.view.showAddPortalModal();
            } else {
                new Notice('Portals view must be open first for all other commands to work.');
            }
        }
    });
    plugin.addCommand({
        id: 'remove-portal-tab',
        name: 'Remove-portal-tab',
        callback: () => {
            const leaf = plugin.app.workspace.getLeavesOfType(VIEW_TYPE_PORTALS)[0];
            if (leaf && leaf.view instanceof PortalsView) {
                leaf.view.showRemovePortalModal();
            } else {
                new Notice('Portals view must be open first for all other commands to work.');
            }
        }
    });

    plugin.addCommand({
        id: 'configure-side-portal',
        name: 'Configure side portal tabs',
        callback: () => {
            const leaf = plugin.app.workspace.getLeavesOfType(VIEW_TYPE_PORTALS)[0];
            if (leaf && leaf.view instanceof PortalsView) {
                leaf.view.showSidePortalConfig();
            } else {
                new Notice('Portals view must be open first for all other commands to work.');
            }
        }
    });
    
    plugin.addCommand({
        id: 'reorder-portal-items',
        name: 'Reorder folders/tags',
        callback: () => {
            const leaf = plugin.app.workspace.getLeavesOfType(VIEW_TYPE_PORTALS)[0];
            if (!leaf || !(leaf.view instanceof PortalsView)) {
                new Notice('Portals view must be open first for all other commands to work.');
                return;
            }
            const space = leaf.view.plugin.settings.selectedSpace;
            if (!space) return;

            if (space.type === 'folder') {
                leaf.view.reorderFolderChildren(space.path);
            } else if (space.type === 'tag') {
                leaf.view.reorderTagChildren(space.path);
            }
        }
    });

    plugin.addCommand({
        id: 'bulk-frontmatter',
        name: 'Bulk frontmatter edit',
        callback: () => {
            const leaf = plugin.app.workspace.getLeavesOfType(VIEW_TYPE_PORTALS)[0];
            if (leaf?.view instanceof PortalsView) {
                leaf.view.showBulkFrontmatterModal();
            } else {
                new Notice('Portals view must be open first for all other commands to work.');
            }
        }
    });

    plugin.addCommand({
        id: 'open-guide',
        name: 'Open guide',
        callback: () => {
            window.open(getGuideUrl(), '_blank');
        },
    });

    plugin.addCommand({
        id: 'toggle-sections',
        name: 'Toggle sections in explorer',
        callback: () => {
            plugin.settings.enableSections = !plugin.settings.enableSections
                void plugin.saveSettings('tree:structure');
        },
    });

    plugin.addCommand({
        id: 'toggle-section-folds',
        name: 'Fold or expand all sections',
        callback: () => {
            if (!plugin.settings.enableSections) {
                new Notice('Sections are disabled.');
                return;
            }
            const space = plugin.settings.selectedSpace;
            if (!space) return;
            const key = `${space.type}:${space.path}`;
            // Manual folds still win; this is only the portal-wide default.
            plugin.settings.sectionFoldDefaults[key] = !(plugin.settings.sectionFoldDefaults[key] ?? false);
            void plugin.saveData(plugin.settings);
            plugin.renderBus.invalidate('tree:structure', { reason: 'section folds toggled' });
        },
    });

    plugin.addCommand({
        id: 'toggle-file-preview',
        name: 'Toggle file previews in explorer',
        callback: () => {
            plugin.settings.showFilePreview = !plugin.settings.showFilePreview;
            void plugin.saveSettings('tree:structure');
        }
    });

    plugin.addCommand({
        id: 'open-root-portal',
        name: 'Switch root vault portal tab',
        callback: () => {
            const rootSpace = plugin.settings.spaces.find(s => s.path === '/' && s.type === 'folder');
            if (rootSpace) {
                void plugin.switchToPortal(rootSpace);
            } else {
                new Notice ('Vault root portal is not available. Enable "pinned vault" in settings.');
            }
        }
    });

    plugin. addCommand({
        id: 'stack-all-portal-tabs',
        name: 'Stack all unstacked portal tabs',
        callback: () => {
            const unstacked = plugin.settings.spaces.filter(s => !s.stackId);
            if (unstacked.length === 0) {
                new Notice('All portals are already stacked.');
                return;
            }
            const newStackID = `stack-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
            plugin.settings.portalStacks.push({
                id: newStackID,
                name: 'Stack',
                collapsed: false, 
                order: plugin.settings.portalStacks.length,
                color: 'transparent',
            });
            for (const space of unstacked) {
                space.stackId = newStackID;
            }
            const view = plugin.app.workspace.getLeavesOfType(VIEW_TYPE_PORTALS)[0]?.view;
            if (view instanceof PortalsView) {
                view.rebuildTabBarOrder();
            }
            void plugin.saveSettings();
        }
    });

    plugin.addCommand({
        id: 'open-alt-side-panel',
        name: 'Open right side panel (alt side portal)',
        callback: () => {
            if (!plugin.settings.sidePanelEnabled) {
                new Notice('Side portals are disabled. Enable them in Portals settings.');
                return;
            }
            const rightSplit = plugin.app.workspace.rightSplit;
            if (!rightSplit) return;
            if (rightSplit.collapsed) rightSplit.expand();

            const existing = plugin.app.workspace.getLeavesOfType(VIEW_TYPE_ALT_SIDE_PANEL);

            for (const leaf of existing) leaf.detach();

            let leaf = plugin.app.workspace.getRightLeaf(false);
            if (!leaf) leaf = plugin.app.workspace.getRightLeaf(true);
            if (!leaf) return;
            void leaf.setViewState({
                type: VIEW_TYPE_ALT_SIDE_PANEL,
                active: true,
            });
            void plugin.app.workspace.revealLeaf(leaf);
        },
    });

    plugin.addCommand({
        id: 'appearance-rules',
        name: 'Open appearance rules',
        callback: () => {
            const leaf = plugin.app.workspace.getLeavesOfType(VIEW_TYPE_PORTALS)[0];
            const view = leaf?.view instanceof PortalsView ? leaf.view : null;
            new AppearanceRulesModal(plugin.app, plugin, view).open();
        }
    });

    plugin.addCommand({
        id: 'switch-previous-portal',
        name: 'Switch to previous portal',
        callback: () => {
            const prev = plugin.settings.previousSelectedSpace;
            if (prev) {
                const space = plugin.settings.spaces.find(s => s.path === prev.path && s.type === prev.type);
                if (space) {
                    void plugin.switchToPortal(space);
                } else {
                    new Notice('Previous portal is no longer available');
                }
            } else {
                new Notice('No previous portal to switch to.');
            }
        }
    });

    /*for (let i = 1; i <= 10; i++) {
        plugin.addCommand({
            id: `open-portal-${i}`,
            name: `Open portal ${i}`,
            callback: () => {
                const space = plugin.settings.spaces.find(s => s.quickTabNumber === i);
                if (!space) {
                    new Notice(`No portal assigned to number ${i}.`);
                    return;
                }

                // If the portal is in a collapsed stack, expand it
                if (space.stackId) {
                    const stack = plugin.settings.portalStacks.find(s => s.id === space.stackId);
                    if (stack && stack.collapsed) {
                        stack.collapsed = false;
                    }
                }

                // Save previous selection for the switch‑previous command
                plugin.settings.previousSelectedSpace = plugin.settings.selectedSpace
                    ? { path: plugin.settings.selectedSpace.path, type: plugin.settings.selectedSpace.type }
                    : null;

                plugin.settings.selectedSpace = { path: space.path, type: space.type };
                if (space.type === 'folder' && !plugin.settings.openFolders.includes(space.path)) {
                    plugin.settings.openFolders.push(space.path);
                }
                void plugin.saveSettings();
            }
        });
    }*/

    const sideTabCommands: { id: string; name: string; tabId: string }[] = [
        { id: 'open-side-recent', name: 'Show recent files', tabId: 'recent' },
        { id: 'open-side-context-notes', name: 'Show context notes', tabId: 'context-notes' },
        { id: 'open-side-bookmarks', name: 'Show bookmarks', tabId: 'bookmarks' },
        { id: 'open-side-hidden', name: 'Show hidden items', tabId: 'hidden' },
        { id: 'open-side-properties', name: 'Show properties', tabId: 'properties' },
        { id: 'open-side-trash', name: 'Show trash', tabId: 'trash' },
        { id: 'open-journal', name: 'Show journal', tabId: 'journal' },
        { id: 'reminders', name: 'Show reminders', tabId: 'reminders' },
    ];
    for (const { id, name, tabId } of sideTabCommands ) {
        plugin.addCommand({
            id,
            name,
            callback: () => plugin.openSideTab(tabId),
        });
    }
}

export function updatePortalCommands(plugin: PortalsPlugin) {
    // 1. Clear previously registered portal commands
    if (plugin.registeredPortalCommandIds) {
        // Remove through the Plugin API: the raw command manager drops the entry
        // but leaves it in the plugin's registered list, so it reappears and the
        // palette keeps offering portals after the setting is switched off.
        for (const id of plugin.registeredPortalCommandIds) {
            plugin.removeCommand(id);
        }
        plugin.registeredPortalCommandIds = [];
    }

    // 2. Stop if the setting is off
    if (!plugin.settings.registerPortalsInCmdPalette) return;

    // 3. Register a command for each portal
    for (const space of plugin.settings.spaces) {
        // Replace non-alphanumeric characters to create a safe, unique ID
        // e.g. "folder:My Folder" becomes "switch-portal-folder-My-Folder"
        const safePath = space.path.replace(/[^a-zA-Z0-9]/g, '-');
        const commandId = `switch-portal-${space.type}-${safePath}`;
        
        let displayName = space.displayName;
        if (!displayName) {
            if (space.type === 'folder') {
                displayName = space.path === '/' ? plugin.app.vault.getName() : (plugin.app.vault.getAbstractFileByPath(space.path)?.name || space.path);
            } else {
                displayName = '#' + space.path;
            }
        }

        let stackPrefix = '';
        if (space.stackId) {
            const stack = plugin.settings.portalStacks.find(s => s.id === space.stackId);
            if (stack) stackPrefix = `[${stack.name}] `;
        }

        const numPrefix = space.quickTabNumber ? `[${space.quickTabNumber}] ` : '';
        const commandName = `${numPrefix}${stackPrefix}${displayName}`;

        plugin.addCommand({
            id: commandId,
            name: `Switch to ${commandName}`,
            callback: () => {
                void plugin.switchToPortal(space);
            }
        });

        plugin.registeredPortalCommandIds.push(commandId);
    }
}