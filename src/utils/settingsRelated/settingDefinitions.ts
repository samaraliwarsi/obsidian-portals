import { Notice, Platform, TFolder, ToggleComponent, setIcon, type Setting, type SettingDefinitionItem, type SettingGroupItem } from "obsidian";
import { clearDeviceOverride, readDeviceOverride, writeDeviceOverride, type DeviceDensityKey } from "../deviceDensity";
import { countSectionFoldPreferences } from "../sectionsRenderer";
import { normalizeSettings, type SpacesSettingTab } from "../../settings";
import { IconPickerModal } from "../../modals/native/iconPicker";
import { AddPortalModal } from "../../modals/addPortalModal";
import { SpaceConfig } from "../../types";
import { SidePortalModal } from "../../modals/sidePortalModal";
import { SelectFolderModal } from "../../modals/native/selectFolderModal";
import { AltSidePanelView, VIEW_TYPE_ALT_SIDE_PANEL } from "../../renderers/RightSideView";
import { getGuideUrl, getReleaseNotesUrl } from "../Proxies/urls";
import { makeSyncButton } from "../syncButton";
import { AppearanceRulesModal } from "../../modals/native/appearanceRulesModal";
import { ConfirmModal } from "../../modals/confirmModal";
import { PortalsView, VIEW_TYPE_PORTALS } from "../../view";
import { formatRgba, parseColorValue } from "../colorParsing";

export function buildSettingDefinitions(tab: SpacesSettingTab): SettingDefinitionItem[] {
    return [
        {
            type: 'group',
            heading: 'Configuration',
            items: [
                { type: 'page', name: 'Explorer', items: buildExplorerPage(tab) },
                { type: 'page', name: 'Portal tabs', items: buildPortalTabsPage(tab) },
                { type: 'page', name: 'Side portal', items: buildSidePortalPage(tab) },
                { type: 'page', name: 'Maintenance', items: buildMaintainPage(tab) }
            ]
        },
        {
            type: 'group',
            heading: 'Utilities',
            items: buildUtilitiesSection(tab)
        }
    ];
}

function buildExplorerPage(tab: SpacesSettingTab): SettingDefinitionItem[] {
    return [        
        {
            name: 'Replace file explorer in left sidebar',
            desc: 'Portals replaces the default file explorer on startup. The file explorer remains accessible via commands or Obsidian tabs.',
            control: { type: 'toggle', key: 'replaceFileExplorer' }
        },
        {
            name: 'Compact tree view',
            desc: 'Reduce vertical spacing and summary heights in the folder or tag tree. Does not apply to side portal.',
            render: (setting) => renderDeviceDensityToggle(setting, tab, 'compactTree')
        },
        {
            name: 'Auto-collapse folders and tags',
            desc: 'When expanding a folder or a tag, automatically collapse other open items.',
            control: { type: 'toggle', key: 'autoCollapseTree' }
        },
        {
            name: 'Styles',
            desc: 'Choose a visual theme for file tree and list items in side portal.',
            control: {
                type: 'dropdown',
                key: 'treeStyle',
                defaultValue: 'default',
                options: {
                    'default': 'Default',
                    'minimal': 'Minimal',
                    'boxed': 'Boxed',
                    'portals': 'Portals',
                    'shades': 'Shades',
                    'hues': 'Hues'
                }
            }
        },
        {
            name: 'Background color type',
            desc: 'Choose how to apply active tab colors to the file area.',
            control: {
                type: 'dropdown',
                key: 'filePaneColorStyle',
                defaultValue: 'none',
                options: {
                    'gradient': 'Gradient',
                    'solid': 'Solid',
                    'none': 'No color'
                }
            }
        },
        {
            name: 'Bold folder names',
            desc: 'Make folder names and tag group names bold in the file tree.',
            control: { type: 'toggle', key: 'boldFolderNames' }
        },
        {
            name: 'Extension badge for non-markdown files',
            desc: 'Display extension badge on non-markdown files. When turned on, non-markdown files do not show extension after file name.',
            control: { type: 'toggle', key: 'enableFileExtensionNonMD' }
        },
        {
            name: 'Show tree item tooltips',
            desc: 'Show tooltips on files, folders and tags in explorer. Shows word count and last modified for files, number of subitems for folders and tags. Additionally shows name when truncated on all.',
            control: { type: 'toggle', key: 'showTreeItemToolTips' }
        },
        {
            name: 'Quick-add icons',
            desc: 'Choose how to show quick-add icons on folder and tag rows. Hover reveal on desktop, directly on mobile.',
            control: {
                type: 'dropdown',
                key: 'quickAddIcon',
                defaultValue: 'desktop-only',
                options: {
                    'off': 'Off',
                    'on': 'On',
                    'desktop-only': 'Desktop only'
                }
            }
        },
        {
            name: 'Show file preview',
            desc: 'Show text snippets under file names. A floating button appears to bulk fold or unfold previews, outside of the individual file preview preferences saved overtime in userdata.',
            control: { type: 'toggle', key: 'showFilePreview' }
        },
        {
            name: 'Show file info bar',
            desc: 'Show tags (in folder portals) or parent folder (in tag portals) below the file preview.',
            visible: () => tab.plugin.settings.showFilePreview,
            control: { type: 'toggle', key: 'showFileInfoBar' }
        },
        {
            name: 'Show task progress',
            desc: 'Show a task progress indicator under file previews. Hides when tasks completed. Requires "File Previews" turned on.',
            visible: () => tab.plugin.settings.showFilePreview,
            control: {
                type: 'dropdown',
                key: 'showTaskProgress',
                defaultValue: 'off',
                options: {
                    'off': 'Off',
                    'number': 'Numbers only',
                    'ring': 'Progress ring',
                    'bar': 'Progress bar'
                }
            }
        },
        {
            name: 'Enable sections',
            desc: 'Show sections within each folder or tag to organise sub items into separated sections.',
            control: { type: 'toggle', key: 'enableSections' }
        },

    ]
        
}

function buildPortalTabsPage(tab: SpacesSettingTab): SettingDefinitionItem[] {
    return [
        {
            type: 'group',
            heading: 'Tabs',
            items: [
                {
                    name: 'Compact tabs',
                    desc: 'Reduce padding and font size for portal, side portal tabs and stack headers.',
                    render: (setting) => renderDeviceDensityToggle(setting, tab, 'compactTabs')
                },
                {
                    name: 'Tab name display',
                    desc: 'Control how tab names are shown. Tooltips appear on hover only when names are hidden.',
                    control: {
                        type: 'dropdown',
                        key: 'tabNameDisplay',
                        defaultValue: 'activeOnly',
                        options: {
                            'none': 'Icons only',
                            'activeOnly': 'Show active tab name',
                            'all': 'Show all tab names'
                        }
                    }
                },
                {
                    name: 'Tab icon position',
                    desc: 'Place the icon to the left or right of the tab name or side portal name. Disabled when tab name displayed is icon only.',
                    control: {
                        type: 'dropdown',
                        key: 'tabIconPosition',
                        defaultValue: 'right',
                        options: {
                            'left': 'Left of name',
                            'right': 'Right of name'
                        }
                    }
                },
                {
                    name: 'Show quick tab badge',
                    desc: 'Shows a badge to denote assigned tab number for quick switching using command or hotkeys.',
                    control: { type: 'toggle', key: 'showQuickTabNumbersOnTabs' }
                },
                {
                    name: 'Tab colors',
                    desc: 'Show custom portal colors on active tabs and active dots inside a portal. On style `Portals` and if `Tab colors to summaries` is on, this can do more.',
                    control: { type: 'toggle', key: 'tabColorEnabled' }
                },
                {
                    name: 'Tab colours to summaries',
                    desc: 'Portals style only. On: folder & tag summaries take Tab colors, and side panels take the pinned root colour. Off: tab colours stay on tabs, they do not affect summaries or side portals.',
                    // `visible` sets the initial state the framework respects; the
                    // render hook keeps it correct when tab colours or style change in
                    // the same pane.
                    visible: () => tab.plugin.settings.treeStyle === 'portals'
                        && tab.plugin.settings.tabColorEnabled,
                    render: (setting) => renderSummaryColourToggle(setting, tab)
                },
            ]
        },
        {
            type: 'group',
            heading: 'Root vault',
            items: [
                {
                    name: 'Pin vault',
                    desc: 'Show vault root as pinned tab (always with a left border). Users can customize its icon and color below.',
                    control: { type: 'toggle', key: 'pinVaultRoot' }
                },
                {
                    name: 'Pinned vault appearance',
                    desc: 'Customize icon and color for the vault root tab.',
                    visible: () => tab.plugin.settings.pinVaultRoot,
                    render: (setting) => renderPinnedVaultAppearance(setting, tab)
                },
            ]
        },
        {
            type: 'group',
            heading: 'Active portals',
            items: [
                {
                    name: 'Add new portal',
                    desc: 'Add a folder or tag as a portal tab.',
                    render: (setting) => renderAddPortalButton(setting, tab)
                },
                {
                    name: 'Active tabs',
                    desc: 'Manage your portal tabs - folders and tags.',
                    render: (setting) => renderActiveTabsSection(setting, tab)
                },
            ]
        },
        {
            type: 'group',
            heading: 'Stacks',
            items: [
                {
                    name: 'Hide stack names',
                    desc: 'Show only the stack icon; the name will appear in tooltip on hover.',
                    control: { type: 'toggle', key: 'hideStackNames' }
                },
                {
                    name: 'Stack icon position',
                    desc: 'Place the icon to the left or right of the stack name. Disabled when stack name is hidden.',
                    control: {
                        type: 'dropdown',
                        key: 'stackIconPosition',
                        defaultValue: 'left',
                        options: {
                            'left': 'Left of name',
                            'right': 'Right of name'
                        }
                    }
                },
                {
                    name: 'Show stack count',
                    desc: 'When to display the number of portals inside a stack.',
                    control: {
                        type: 'dropdown',
                        key: 'showStackCount',
                        defaultValue: 'never',
                        options: {
                            'always': 'Always',
                            'collapsed': 'Collapsed only',
                            'never': 'Never'
                        }
                    }
                },
                {
                    name: 'Colored stack icon',
                    desc: 'Use colors on stack icon, app accent or user defined. When turned off, stack icons use default color like tab icons.',
                    control: { type: 'toggle', key: 'stackIconAccent' }
                },
                {
                    name: 'Auto-collapse stacks',
                    desc: 'When expanding a stack, automatically collapse open stacks.',
                    control: { type: 'toggle', key: 'stackAutoCollapse' }
                }
            ]
        }
    ];
}

function buildSidePortalPage(tab: SpacesSettingTab): SettingDefinitionItem[] {
    return [
        // ─── Side portal basics ───
        { 
            type: 'group',
            heading: 'Side portal',
            items: [
                {
                    name: 'Side portal',
                    desc: 'Show a collapsible panel at the bottom with additional tabs.',
                    control: { type: 'toggle', key: 'sidePanelEnabled' }
                },
                {
                    name: 'Choose side portals',
                    desc: 'Select which tabs appear in the side portal.',
                    render: (setting) => {
                        const controlEl = setting.controlEl;
                        controlEl.empty();
                        const btn = controlEl.createEl('button', { text: 'Configure', cls: 'mod-cta' });
                        btn.addEventListener('click', () => {
                            new SidePortalModal(tab.app, tab.plugin, (left, right) => {
                                void handleSidePortalConfigSave(tab, left, right);
                            }, tab.containerEl.doc).open();
                        });
                    }
                },
                {
                    name: 'Disable side portal on mobile',
                    desc: 'Hide side portal on mobile devices.',
                    control: { type: 'toggle', key: 'disableSidePanelOnMobile' }
                },
            ]
        },
        // ─── Context notes ───
        {
            type: 'group',
            heading: 'Context Notes',
            items: [
                {
                    name: 'Enable context notes',
                    desc: 'When disabled, context notes are treated as normal files and the side portal shows a notice. Menu items, context note listeners and cache are removed.',
                    control: { type: 'toggle', key: 'enableContextNotes' }
                },
                {
                    name: 'Tag notes folder',
                    desc: 'Tag notes storage folder. After changing folder path, use the "Migrate" button to move the files.',
                    render: (setting) => renderTagNotesFolder(setting, tab)
                },
                {
                    name: 'Show context notes in file tree',
                    desc: 'When context notes are enabled, controls if they appear in file or tag tree. If context notes are disabled, this setting has no effect.',
                    visible: () => tab.plugin.settings.enableContextNotes,
                    control: { type: 'toggle', key: 'showContextNotesInTree' }
                },
                {
                    name: 'Context note highlight type',
                    desc: 'How to visually indicate folders and tags that have a context note.',
                    control: {
                        type: 'dropdown',
                        key: 'contextNoteHighlightStyle',
                        defaultValue: 'icon',
                        options: {
                            'icon': 'Icon highlight',
                            'underline': 'Text underline',
                            'none': 'Off'
                        }
                    }
                },
                {
                    name: 'Open context note from icon',
                    desc: 'When enabled, clicking the icon of a folder or tag will open its context note in the current tab.',
                    visible: () => tab.plugin.settings.enableContextNotes,
                    control: { type: 'toggle', key: 'contextNoteIconClick' }
                },
                {
                    name: 'Show closest context note',
                    desc: "Side portal shows the context note nearest to the active file within the active portal (folder ancestor chain or tag hierarchy). Falls back to the portal's context note if none found.",
                    visible: () => tab.plugin.settings.enableContextNotes,
                    control: {
                        type: 'dropdown',
                        key: 'contextNoteFollowActive',
                        defaultValue: 'off',
                        options: {
                            'off': 'Off',
                            'on-status': 'On, show status',
                            'on-noStatus': 'On, no status'
                        }
                    }
                },
            ]
        },
        // ─── Journal ───
        {
            type: 'group',
            heading: 'Journal',
            items: [
                {
                    name: 'Journal date format',
                    desc: 'Choose date format used in daily note filenames. The format must match for Journal to work consistently. Applies only to Journal; changes refresh live.',
                    control: {
                        type: 'dropdown',
                        key: 'journalDateFormat',
                        defaultValue: 'DD-MM-YYYY',
                        options: {
                            'DD-MM-YYYY': 'DD-MM-YYYY',
                            'MM-DD-YYYY': 'MM-DD-YYYY',
                            'YYYY-MM-DD': 'YYYY-MM-DD'
                        }
                    }
                },
                {
                    name: 'Journal folder',
                    desc: 'Folder containing daily notes. Type the path or choose from the list. Leave empty to use the folder from the Daily Notes core plugin.',
                    render: (setting) => renderJournalFolder(setting, tab)
                },
                {
                    name: 'Quote delimiter',
                    desc: 'Symbols used to mark quotes in your notes. The Journal refreshes live when changed; notes must use the chosen delimiter to be extracted.',
                    control: {
                        type: 'dropdown',
                        key: 'quoteDelimiter',
                        defaultValue: '==',
                        options: {
                            '==': '== (double equals)',
                            '**': '** (double asterisk)',
                            '++': '++ (double plus)',
                            '||': '|| (double pipe)'
                        }
                    }
                },
                {
                    name: 'Journal default quote tab',
                    desc: 'Choose which Journal quote tab opens by default.',
                    control: {
                        type: 'dropdown',
                        key: 'journalDefaultCurrentMode',
                        defaultValue: 'random',
                        options: {
                            'random': 'Random',
                            'marked': 'Marked',
                            'onThisDay': 'On this day'
                        }
                    }
                },
                {
                    name: 'Show quote indicator on date cards',
                    desc: 'Adds a small icon to journal date cards that contain at least one quote.',
                    control: {
                        type: 'dropdown',
                        key: 'journalQuoteIndicator',
                        defaultValue: 'none',
                        options: {
                            'quotes': 'Quotes',
                            'warnings': 'Warnings',
                            'all': 'All',
                            'none': 'None'
                        }
                    }
                },
            ]
        },
        // ─── Properties ───
        {
            type: 'group',
            heading: 'Properties',
            items: [
                {
                    name: 'Show current value',
                    desc: 'Show current property value on list of files filtered by properties. These values are editable on the go.',
                    control: { type: 'toggle', key: 'showCurrentPropertyValue' }
                },
                {
                    name: 'Hide filtered badge',
                    desc: 'Hide the count display of files filtered in properties. The number is based on dropdown choices.',
                    control: { type: 'toggle', key: 'hideFilteredCount' }
                }
            ]
        },
        // Reminders
        {
            type: 'group',
            heading: 'Reminders',
            items: [
                {
                    name: 'Reminder property',
                    desc: 'The frontmatter property for reminders (default - remind_at). If you change this, click Migrate to move existing dates.',
                    render: (setting) => {
                        const constrolEl = setting.controlEl;
                        constrolEl.empty();

                        const textInput = constrolEl.createEl('input', {
                            type: 'text',
                            value: tab.plugin.settings.reminderProperty || 'remind_at',
                            cls: 'portals-settings-inline-input'
                        });
                        textInput.addEventListener('change', () => {
                            void tab.setControlValue('reminderProperty', textInput.value.trim() || 'remind_at');
                        });

                        const migrateBtn = constrolEl.createEl('button', { text: 'Migrate', cls: 'mod-warning' });
                        
                        migrateBtn.addEventListener('click', () => {
                            void (async () => {
                                await tab.setControlValue('reminderProperty', textInput.value.trim() || 'remind_at');

                                const count = await tab.plugin.migrateReminderProperty();

                                if (count > 0) {
                                    new Notice(`Migrated ${count} reminder(s) to "${tab.plugin.settings.reminderProperty}".`);
                                }
                            })();
                        });
                    }
                },
                {
                    name: 'Show overdue',
                    desc: 'Display reminders with past dates in the sidebar.',
                    control: { type: 'toggle', key: 'reminderShowOverdue' }
                },
                {
                    name: 'Order',
                    desc: 'Sort order for reminders list.',
                    control: {
                        type: 'dropdown',
                        key: 'reminderOrder',
                        defaultValue: 'overdue-first',
                        options: {
                            'overdue-first': 'Overdue first',
                            'future-first': 'Future first'
                        }
                    }
                },
                {
                    name: 'Tab notification',
                    desc: 'Show a red highlight on the reminders side portal tab if you have overdue or today\'s reminders.',
                    control: { type: 'toggle', key: 'reminderTabNotification' }
                },
                {
                    name: 'Reminder indicator in file tree',
                    desc: 'Show bell icon next to files that have a reminder set.',
                    control: { 
                        type: 'dropdown',
                        key: 'reminderTreeIndicator',
                        defaultValue: 'dynamic',
                        options: {
                            'off': 'Off',
                            'simple' : 'Simple (gray icon)',
                            'dynamic': 'Dynamic (color coded)'
                        }
                    }
                },
                {
                    name: 'Startup reminder alert',
                    desc: 'Choose the type of alert about due reminders when Obsidian starts.',
                    control: { 
                        type: 'dropdown',
                        key: 'reminderStartupNotification',
                        defaultValue: 'none',
                        options: {
                            'notice': 'Obsidian notice',
                            'modal': 'Actionable popup',
                            'none': 'Off'
                        }
                    }
                }
            ]
        }
    ];
}

function buildMaintainPage(tab: SpacesSettingTab): SettingDefinitionItem[] {
    return [
        // ─── Backup / restore ───
        {
            type: 'group',
            heading: 'Backup & restore',
            items: [
                {
                    name: 'Export settings',
                    desc: 'Export your current portals configuration as a JSON file.',
                    render: (setting) => {
                        setting.controlEl.empty();
                        const btn = setting.controlEl.createEl('button', { text: 'Export' });
                        btn.addEventListener('click', () => { void exportSettings(tab); });
                    }
                },
                {
                    name: 'Import settings',
                    desc: 'Load settings from a JSON file. This will replace your current configuration.',
                    render: (setting) => {
                        setting.controlEl.empty();
                        const btn = setting.controlEl.createEl('button', { text: 'Import' });
                        btn.addEventListener('click', () => importSettings(tab));
                    }
                },
                {
                    name: 'Auto backup settings on startup',
                    desc: 'Create timestamped settings backup on Obsidian start. Cloud icon saves it to local storage instead of data.json. This can help prevent sync conflicts on quick switching devices.',
                    render: (setting) => renderAutoBackupRow(setting, tab)
                },
                {
                    name: 'Select Auto backup folder',
                    desc: 'The folder keeps 3 backups, removes older ones. Leave the folder empty to save in the vault root.',
                    visible: () => tab.plugin.settings.enableAutoBackup,
                    render: (setting) => renderBackupFolder(setting, tab)
                },
            ]
        },
        // ─── Maintenance & help ───
        {
            type: 'group',
            heading: 'Force cleanup',
            items: [
                {
                    name: 'Clean up dead portals',
                    desc: 'Remove portal tabs for folders or tags that no longer exist, and clear leftover preferences (tab icon, section rules, tab order) for portals removed earlier. This cannot be undone.',
                    render: (setting) => {
                        setting.controlEl.empty();
                        const btn = setting.controlEl.createEl('button', { text: 'Clean now', cls: 'mod-warning' });
                        btn.addEventListener('click', () => {
                            void (async () => {
                                const { spaces, keys } = await tab.plugin.cleanupDeadSpaces();
                                if (spaces === 0 && keys === 0) {
                                    new Notice('No dead portals found');
                                    return;
                                }
                                const parts: string[] = [];
                                if (spaces > 0) parts.push(`${spaces} dead portal(s)`);
                                if (keys > 0) parts.push(`${keys} leftover preference key(s)`);
                                new Notice(`Removed ${parts.join(' and ')}`);
                            })();
                        });
                    }
                },
                {
                    name: 'Clean up dead hidden keys',
                    desc: 'Use this to clean data.json only if changes were made outside Obsidian to hidden files, folders or tags. Changes inside Obsidian are updated automatically.',
                    render: (setting) => {
                        setting.controlEl.empty();
                        const btn = setting.controlEl.createEl('button', { text: 'Clean now', cls: 'mod-warning' });
                        btn.addEventListener('click', () => {
                            void (async () => {
                                const removed = await tab.plugin.cleanupDeadHiddenItems();
                                new Notice(removed > 0 ? `Removed ${removed} dead hidden key(s) in data.json` : 'No dead hidden keys found');
                            })();
                        });
                    }
                },
                {
                    name: 'Reset all preview preferences',
                    desc: 'Clears all per-file preview expand/collapse choices accumulated overtime. Useful for a fresh start with floating preview button.',
                    render: (setting) => {
                        setting.controlEl.empty();
                        const btn = setting.controlEl.createEl('button', { text: 'Clean now', cls: 'mod-warning' });
                        btn.addEventListener('click', () => {
                            void (async () => {
                                const count = await tab.plugin.resetPreviewPreferences();
                                new Notice(count > 0 ? `Cleared ${count} preview preference(s).` : 'No preview preferences to clear');
                            })();
                        });
                    }
                },
                {
                    name: 'Clear section fold preferences',
                    desc: 'Clears manually folded sections accumulated over time. Useful when you want the Fold or expand all sections command to control every section again.',
                    render: (setting) => {
                        setting.controlEl.empty();
                        const btn = setting.controlEl.createEl('button', { text: 'Clean now', cls: 'mod-warning' });
                        btn.addEventListener('click', () => {
                            const count = countSectionFoldPreferences(tab.plugin);
                            tab.plugin.settings.sectionManualFolds = {};
                            void tab.plugin.saveData(tab.plugin.settings).then(() => {
                                tab.plugin.renderBus.invalidate('tree:structure', { reason: 'section folds cleared' });
                                new Notice(count > 0
                                    ? `Cleared ${count} section fold preference(s).`
                                    : 'No section fold preferences to clear');
                            });
                        });
                    }
                },
                {
                    name: 'Clean up orphaned settings fields',
                    desc: 'Removes stale data.json fields left over from older plugin versions. Harmless to run — it only touches fields the current version no longer uses.',
                    render: (setting) => {
                        setting.controlEl.empty();
                        const btn = setting.controlEl.createEl('button', { text: 'Clean now', cls: 'mod-warning' });
                        btn.addEventListener('click', () => {
                            void (async () => {
                                const removed = await tab.plugin.cleanupOrphanedSettingsFields();
                                if (removed.length > 0) {
                                    new Notice(`Removed ${removed.length} orphaned field(s): ${removed.join(', ')}`);
                                } else {
                                    new Notice('No orphaned fields found.');
                                }
                            })();
                        });
                    }
                },
                {
                    name: 'Clear custom icons, colors from files',
                    desc: 'Remove manual assignments. This will not affect colors and icons on portal tabs, folder or tag headers.',
                    render: (setting) => {
                        setting.controlEl.empty();
                        const btn = setting.controlEl.createEl('button', { text: 'Clear now', cls: 'mod-warning' });
                        btn.addEventListener('click', () => {
                            void (async () => {
                                const confirmed = await ConfirmModal.confirm(
                                tab.app, 
                                "Clear all manual icons and colors for files? This cannot be undone.",
                                tab.containerEl.doc
                                );
                                if (!confirmed) return;
                                const count = await tab.plugin.clearCustomFileOverrides();
                                new Notice(`Cleared ${count} file override(s).`);
                            })();
                        });
                    }
                }
            ]
        }
    ]
}

function buildUtilitiesSection(_tab: SpacesSettingTab): SettingGroupItem[] {
    return [
        {
            name: 'Plugin icon library',
            desc: "Icon library only defines the icons for plugin's native elements.",
            control: {
                type: 'dropdown',
                key: 'iconLibrary',
                defaultValue: 'phosphor',
                options: {
                    'phosphor': 'Phosphor',
                    'lucide': 'Lucide'
                }
            }
        },
        {
            name: 'Appearance rules',
            desc: "Automatically assign icons & colors based on frontmatter or file properties (such as Extension).",
            render: (setting) => {
                        const controlEl = setting.controlEl;
                        controlEl.empty();
                        const btn = controlEl.createEl('button', { text: 'Rules' });
                        btn.addEventListener('click', () => {
                            const leaf = _tab.app.workspace.getLeavesOfType(VIEW_TYPE_PORTALS)[0];
                            const view = leaf?.view instanceof PortalsView ? leaf.view : null;
                            new AppearanceRulesModal(_tab.app, _tab.plugin, view, _tab.containerEl.doc).open();
                        });
                    }
        },
        {
            name: 'Register portals in Obsidian command palette',
            desc: 'Adds every portal to command palette as "Portals: Switch to...". You can assign hotkeys in Obsidian.',
            control: { type: 'toggle', key: 'registerPortalsInCmdPalette' }
        },
        {
            name: 'General date display format',
            desc: 'Files are saved with YYYY-MM-DD internally. Does not affect Journal.',
            control: {
                type: 'dropdown',
                key: 'dateDisplayFormat',
                defaultValue: 'YYYY-MM-DD',
                options: {
                    'YYYY-MM-DD': 'YYYY-MM-DD (2026-10-25)',
                    'DD-MM-YYYY': 'DD-MM-YYYY (25-10-2026)',
                    'MM-DD-YYYY': 'MM-DD-YYYY (10-25-2026)'
                }
            }
        },
        {
            name: 'User guide',
            desc: 'Open the full documentation, the guide covers everything about the plugin.',
            render: (setting) => {
                setting.controlEl.empty();
                const btn = setting.controlEl.createEl('button', { text: 'Open guide' });
                btn.addEventListener('click', () => btn.win.open(getGuideUrl(), '_blank', 'noopener,noreferrer'));
            }
        },
        {
            name: 'Release notes',
            desc: 'See the release notes, stay up to date on the latest changes made to the plugin.',
            render: (setting) => {
                setting.controlEl.empty();
                const btn = setting.controlEl.createEl('button', { text: 'Release notes' });
                btn.addEventListener('click', () => btn.win.open(getReleaseNotesUrl(), '_blank', 'noopener,noreferrer'));
            }
        }
    ];
}

//----- CUSTOM RENDER CALLBACKS (used by "render:" entries above) FOR PORTAL TABS PAGE

function renderPinnedVaultAppearance(setting: Setting, tab: SpacesSettingTab): void {
    const plugin = tab.plugin;
    const controlEl = setting.controlEl;
    controlEl.empty();
    // The declarative API builds controls once, so the row would otherwise keep
    // showing the previous root space's colour after pinning is toggled.
    tab.pinnedAppearanceRefresher = () => {
        setting.settingEl.toggle(plugin.settings.pinVaultRoot);
        renderPinnedVaultAppearance(setting, tab);
    };
    controlEl.addClass('portals-portal-controls');

    const actualRootSpace = plugin.settings.spaces.find(s => s.path === '/' && s.type === 'folder');
    const rootSpace = actualRootSpace || { path: '/', type: 'folder', icon: 'folder-simple', color: 'transparent' };
    
    const colorRow = controlEl.createDiv({ cls: 'portals-color-row' });

    // icon button
    const rootCompositeKey = 'folder:/';
    const iconBtn = colorRow.createEl('button',{
        cls: 'clickable-icon',
        attr: { 'aria-label': 'Choose icon' }
    });
    const refreshIcon = () => {
        iconBtn.empty();
        plugin.renderCustomIcon(iconBtn, rootCompositeKey, rootSpace.icon || 'folder-simple');
    };
    refreshIcon();
    iconBtn.addEventListener('click', () => {
        new IconPickerModal(tab.app, plugin.phosphorProvider, plugin.lucideProvider, plugin, (iconKey: string) => {
            plugin.settings.customIcons[rootCompositeKey] = iconKey;
            void plugin.saveSettings('chrome', { reason: 'tab icon changed' }).then(() => refreshIcon());
        }).open();
    });

    // color swatch + picker
    const colorWrapper = colorRow.createDiv({ cls: 'portals-color-wrapper' });
    let initialHex = '#ff0880';
    let initialOpacity = 1;
    if (rootSpace.color && rootSpace.color !== 'transparent') {
        const parsed = parseColorValue(rootSpace.color);
        if (parsed) {
            initialHex = parsed.hex;
            initialOpacity = parsed.hasExplicitOpacity ? parsed.opacity : 1;
        }
    }

    const hiddenColorInput = colorWrapper.createEl('input', {
        type: 'color',
        value: initialHex,
        cls: 'portals-hidden-color-input'
    });
    const customSwatch = colorWrapper.createDiv('portals-color-swatch');
    const hasColor = Boolean(rootSpace.color && rootSpace.color !== 'transparent');
    customSwatch.setCssProps({ '--swatch-bg': hasColor ? formatRgba(initialHex, initialOpacity) : 'transparent' });
    customSwatch.toggleClass('is-unset', !hasColor);
    const opacityWrapper = colorRow.createDiv('portals-opacity-wrapper');
    const opacityInput = opacityWrapper.createEl('input', {
        type: 'number',
        value: String(initialOpacity * 100),
        cls: 'portals-opacity-input',
        attr: { min: '0', max: '100', step: '1' }
    });
    opacityWrapper.createSpan({ cls: 'portals-percent', text: '%' });

    const updateColor = () => {
        const hex = hiddenColorInput.value;
        const rawOpacity = parseFloat(opacityInput.value);
        const opacity = Number.isFinite(rawOpacity) ? Math.min(1, Math.max(0, rawOpacity / 100)) : 1;
        const rgba = formatRgba(hex, opacity);

        // Was `s.path === 'folder'`, which never matches: the pinned root is the
        // space whose path is '/' and type is 'folder'. If it is missing, recreate
        // it rather than silently writing nowhere.
        let realSpace = plugin.settings.spaces.find(s => s.path === '/' && s.type === 'folder');
        if (!realSpace) {
            realSpace = { path: '/', type: 'folder', icon: 'folder-simple', color: 'transparent' };
            plugin.settings.spaces.unshift(realSpace);
        }
        realSpace.color = rgba;
        customSwatch.setCssProps({ '--swatch-bg': rgba });
        customSwatch.removeClass('is-unset');
        // Immediate feedback on the live tab; the settings pane is not re-rendered
        // after a save.
        plugin.getPortalsViews().forEach(view => view.refreshTabBarVisuals());
        void plugin.saveSettings();
    };

    customSwatch.addEventListener('click', () => hiddenColorInput.click());
    // 'change' as well as 'input': some platforms only fire change when the
    // native picker closes.
    hiddenColorInput.addEventListener('input', updateColor);
    hiddenColorInput.addEventListener('change', updateColor);
    opacityInput.addEventListener('input', updateColor);
    opacityInput.addEventListener('change', updateColor);
}

function renderAddPortalButton(setting: Setting, tab: SpacesSettingTab): void {
    const plugin = tab.plugin;
    const controlEl = setting.controlEl;
    controlEl.empty();

    const btn = controlEl.createEl('button', { text: 'Add', cls: 'mod-cta' });
    btn.addEventListener('click', () => {
        new AddPortalModal(tab.app, plugin, (path: string, type: 'folder' | 'tag') => {
            if (plugin.settings.spaces.some(s => s.path === path && s.type === type)) {
                new Notice('This portal already exists.');
                return;
            }
            plugin.settings.spaces.push({
                path,
                type,
                icon: type === 'folder' ? 'folder-simple' : 'tag',
                color: 'transparent'
            });
            if (plugin.settings.spaces.length === 1 && !plugin.settings.pinVaultRoot) {
                plugin.settings.selectedSpace = { path, type };
            }
            // Rebuild the active-tabs list in place. The declarative settings API
            // builds each control once, so without this the new row (and its
            // controls) only appeared after leaving and re-entering settings.
            // First portal also switches the tree from empty to a space; later
            // ones only add a tab.
            const firstPortal = plugin.settings.spaces.length === 1;
            void plugin.saveSettings(firstPortal ? 'all' : 'chrome', { reason: 'portal added from settings' })
                .then(() => tab.activeTabsRefresher?.());
        }, tab.containerEl.doc).open();
    });
}

// Density settings can be synced or kept per device. Cloud-check = the value is
// in data.json; cloud-off = it lives in localStorage and the global key is
// removed, so a bigger screen can stay compact without shrinking the laptop.
function renderDeviceDensityToggle(setting: Setting, tab: SpacesSettingTab, key: DeviceDensityKey): void {
    const plugin = tab.plugin;
    setting.controlEl.empty();
    const effective = (): boolean => readDeviceOverride(key) ?? plugin.settings[key];

    const toggle = new ToggleComponent(setting.controlEl);
    toggle.setValue(effective());
    toggle.onChange(async (next) => {
        if (readDeviceOverride(key) !== null) {
            writeDeviceOverride(key, next);
            plugin.renderBus.invalidate(key === 'compactTabs' ? 'chrome' : 'tree:structure', { reason: 'device density' });
            return;
        }
        await tab.setControlValue(key, next);
    });

    const cloud = setting.controlEl.createEl('button', { cls: 'clickable-icon portals-cloud-toggle' });
    const paint = () => {
        const local = readDeviceOverride(key) !== null;
        setIcon(cloud, local ? 'cloud-off' : 'cloud-check');
        cloud.setAttribute('aria-label', local
            ? 'This device only — click to sync with other devices'
            : 'Synced — click to keep this device only');
    };
    paint();

    cloud.addEventListener('click', () => {
        const local = readDeviceOverride(key);
        const settings = plugin.settings as unknown as Record<string, unknown>;
        if (local === null) {
            // Keep the synced value in data.json: other devices may still use it.
            // This device simply stops reading it, and writes nothing to disk.
            writeDeviceOverride(key, effective());
        } else {
            // Taking the device value back into the synced settings.
            settings[key] = local;
            clearDeviceOverride(key);
            void plugin.saveData(plugin.settings);
        }
        paint();
        toggle.setValue(effective());
        plugin.renderBus.invalidate(key === 'compactTabs' ? 'chrome' : 'tree:structure', { reason: 'device density mode' });
    });
}

function renderSummaryColourToggle(setting: Setting, tab: SpacesSettingTab): void {
    const plugin = tab.plugin;
    setting.controlEl.empty();

    const applicable = plugin.settings.treeStyle === 'portals' && plugin.settings.tabColorEnabled;
    setting.settingEl.toggle(applicable);
    // The declarative API builds this row once; keep a way to re-evaluate it when
    // either condition changes in the same pane.
    tab.summaryColourToggleRefresher = () => renderSummaryColourToggle(setting, tab);

    const toggle = new ToggleComponent(setting.controlEl);
    toggle.setValue(plugin.settings.portalsTabColorsToSummaries);
    toggle.onChange(async (value) => {
        await tab.setControlValue('portalsTabColorsToSummaries', value);
    });
}

function renderActiveTabsSection(setting: Setting, tab: SpacesSettingTab): void {
    setting.settingEl.addClass('portals-full-width-setting');
    const plugin = tab.plugin;
    const app = tab.app;
    const controlEl = setting.controlEl;
    controlEl.empty();
    // Let other controls ask this list to rebuild itself in place.
    tab.activeTabsRefresher = () => renderActiveTabsSection(setting, tab);
    controlEl.addClass('portals-active-tabs-controls');

    const getPortalDisplayName = (portal: SpaceConfig): string => {
        if (portal.type === 'folder') {
            if (portal.path === '/') return app.vault.getName();
            const folder = app.vault.getAbstractFileByPath(portal.path);
            return folder instanceof TFolder ? folder.name : portal.path;
        } else {
            return '#' + portal.path;
        }
    };

    const rootFolders: SpaceConfig[] = [];
    const subFolders: SpaceConfig[] = [];
    const tags: SpaceConfig[] = [];

    for (const portal of plugin.settings.spaces) {
        if (portal.path === '/' && portal.type === 'folder') continue;
        if (portal.type === 'tag') {
            tags.push(portal);
        } else {
            const folder = app.vault.getAbstractFileByPath(portal.path);
            if (folder instanceof TFolder) {
                if (folder.parent === app.vault.getRoot()) rootFolders.push(portal);
                else subFolders.push(portal);
            } else {
                if (portal.path.includes('/')) subFolders.push(portal);
                else rootFolders.push(portal);
            }
        }
    }

    const sortByName = (a: SpaceConfig, b: SpaceConfig) =>
        getPortalDisplayName(a).toLowerCase().localeCompare(getPortalDisplayName(b).toLowerCase());

    rootFolders.sort(sortByName);
    subFolders.sort(sortByName);
    tags.sort(sortByName);

    const renderGroup = (title: string, portals: SpaceConfig[]) => {
        if (portals.length === 0) return;

        const details = controlEl.createEl('details', { cls: 'portals-section-details' });
        if (tab.openSections.has(title)) details.open = true;
        details.addEventListener('toggle', () => {
            if (details.open) tab.openSections.add(title);
            else tab.openSections.delete(title);
        });

        details.createEl('summary', { cls: 'portals-section-summary', text: title });

        for (const portal of portals) {
            const row = details.createDiv({ cls: 'portals-portal-row' });
            const info = row.createDiv({ cls: 'portals-portal-info' });
            info.createSpan({ cls: 'portals-portal-name', text: getPortalDisplayName(portal) });
            info.createSpan({ cls: 'portals-portal-path', text: `${portal.type} · ${portal.path}` });

            const controls = row.createDiv({ cls: 'portals-portal-controls' });
            const colorRow = controls.createDiv({ cls: 'portals-color-row' });

            // Icon
            const compositeKey = `${portal.type}:${portal.path}`;
            const iconBtn = colorRow.createEl('button', {
                cls: 'clickable-icon',
                attr: { 'aria-label': 'Choose icon' }
            });
            plugin.renderCustomIcon(iconBtn, compositeKey, portal.icon || (portal.type === 'folder' ? 'folder-simple' : 'tag'));
            iconBtn.addEventListener('click', () => {
                new IconPickerModal(
                    app,
                    plugin.phosphorProvider,
                    plugin.lucideProvider,
                    plugin,
                    (iconKey: string) => {
                        plugin.settings.customIcons[compositeKey] = iconKey;
                        // Reflect the choice on the row itself; this list is not
                        // re-rendered after a save.
                        plugin.renderCustomIcon(iconBtn, compositeKey, iconKey);
                        void plugin.saveSettings('chrome', { reason: 'tab icon changed' });
                    }
                ).open();
            });

            // Color swatch + picker
            const colorWrapper = colorRow.createDiv({ cls: 'portals-color-wrapper' });
            let initialHex = '#ff0000';
            let initialOpacity = 1;
            if (portal.color && portal.color !== 'transparent') {
                const parsed = parseColorValue(portal.color);
                if (parsed) {
                    initialHex = parsed.hex;
                    initialOpacity = parsed.hasExplicitOpacity ? parsed.opacity : 1;
                }
            }
            const hiddenColorInput = colorWrapper.createEl('input', {
                type: 'color', value: initialHex, cls: 'portals-hidden-color-input'
            });
            const customSwatch = colorWrapper.createDiv('portals-color-swatch');
            // No colour assigned: leave the swatch empty rather than painting the
            // native picker's red starting value, which reads as a real choice.
            const hasColor = Boolean(portal.color && portal.color !== 'transparent');
            customSwatch.setCssProps({ '--swatch-bg': hasColor ? formatRgba(initialHex, initialOpacity) : 'transparent' });
            customSwatch.toggleClass('is-unset', !hasColor);

            const opacityWrapper = colorRow.createDiv({ cls: 'portals-opacity-wrapper' });
            const opacityInput = opacityWrapper.createEl('input', {
                type: 'number', value: String(initialOpacity * 100),
                cls: 'portals-opacity-input',
                attr: { min: '0', max: '100', step: '1' }
            });
            opacityWrapper.createSpan({ cls: 'portals-percent', text: '%' });

            const updateColor = () => {
                const hex = hiddenColorInput.value;
                const rawOpacity = parseFloat(opacityInput.value);
                const opacity = Number.isFinite(rawOpacity) ? Math.min(1, Math.max(0, rawOpacity / 100)) : 1;
                const rgba = formatRgba(hex, opacity);
                portal.color = rgba;
                customSwatch.setCssProps({ '--swatch-bg': rgba });
                customSwatch.removeClass('is-unset');
                // Immediate feedback on the live tab; the settings list itself is
                // never re-rendered, so this was the only visible surface.
                plugin.getPortalsViews().forEach(v => v.refreshTabBarVisuals());
                void plugin.saveSettings();
            };
            customSwatch.addEventListener('click', () => hiddenColorInput.click());
            // 'change' as well as 'input': some platforms only fire change when the
            // native picker is dismissed.
            hiddenColorInput.addEventListener('input', updateColor);
            hiddenColorInput.addEventListener('change', updateColor);
            opacityInput.addEventListener('input', updateColor);
            opacityInput.addEventListener('change', updateColor);

            // Trash
            const trashBtn = colorRow.createEl('button', {
                cls: 'clickable-icon', attr: { 'aria-label': 'Remove portal' }
            });
            plugin.renderPluginIcon(trashBtn, 'trash');
            trashBtn.addEventListener('click', () => {
                // Give feedback now: the settings list is not re-rendered on save,
                // so without this the whole entry lingered until the page was
                // revisited. Remove the entry, not just its control strip.
                const group = row.parentElement;
                row.remove();
                // An empty group header would otherwise linger until the settings
                // pane is rebuilt.
                if (group && group.classList.contains('portals-section-details') &&
                    !group.querySelector('.portals-portal-row')) {
                    group.remove();
                }
                plugin.settings.spaces = plugin.settings.spaces.filter(s => s !== portal);
                plugin.pruneEmptyStacks();
                plugin.forgetPortalPreferences(`${portal.type}:${portal.path}`);
                if (plugin.settings.selectedSpace?.path === portal.path &&
                    plugin.settings.selectedSpace?.type === portal.type) {
                    plugin.settings.selectedSpace = plugin.settings.spaces[0]
                        ? { path: plugin.settings.spaces[0].path, type: plugin.settings.spaces[0].type }
                        : null;
                }
                void plugin.saveSettings();
            });
        }
    };

    renderGroup('Root Folders', rootFolders);
    renderGroup('Sub Folders', subFolders);
    renderGroup('Tags', tags);
}

//----- FUNCTIONS FOR SIDE PORTAL PAGE

function renderTagNotesFolder(setting: Setting, tab: SpacesSettingTab): void {
    const plugin = tab.plugin;
    const controlEl = setting.controlEl;
    controlEl.empty();

    const textInput = controlEl.createEl('input', {
        type: 'text',
        value: plugin.settings.tagNotesFolderPath,
        placeholder: '_Tag Notes',
        cls: 'portals-settings-inline-input'
    });
    textInput.addEventListener('change', () => {
        plugin.settings.tagNotesFolderPath = textInput.value.trim() || '_Tag Notes';
        void plugin.saveSettings();
    });

    const browseBtn = controlEl.createEl('button', { text: 'Browse' });
    browseBtn.addEventListener('click', () => {
        new SelectFolderModal(tab.app, (folder) => {
            plugin.settings.tagNotesFolderPath = folder.path;
            textInput.value = folder.path;
            void plugin.saveSettings();
        }).open();
    });

    const migrateBtn = controlEl.createEl('button', { text: 'Migrate', cls: 'mod-warning' });
    migrateBtn.addEventListener('click', () => {
        void (async () => {
            const result = await plugin.migrateTagNotes();
            if (result.moved > 0) {
                new Notice(`Moved ${result.moved} tag note(s) to "${plugin.settings.tagNotesFolderPath}".`);
            }
            if (result.skipped > 0) {
                new Notice(`Skipped ${result.skipped} note(s) — already exist in destination.`);
            }
            if (result.errors.length > 0) {
                new Notice(`Errors: ${result.errors.join('; ')}`);
            }
            if (result.moved === 0 && result.skipped === 0 && result.errors.length === 0) {
                new Notice('No tag notes found to migrate.');
            }
        })();
    });
}

function renderJournalFolder(setting: Setting, tab: SpacesSettingTab): void {
    const plugin = tab.plugin;
    const controlEl = setting.controlEl;
    controlEl.empty();

    const textInput = controlEl.createEl('input', {
        type: 'text',
        value: plugin.settings.journalFolderPath,
        placeholder: 'e.g., Journal/Daily',
        cls: 'portals-settings-inline-input'
    });
    textInput.addEventListener('change', () => {
        plugin.settings.journalFolderPath = textInput.value;
        void plugin.saveSettings();
    });

    const browseBtn = controlEl.createEl('button', { text: 'Browse folders' });
    browseBtn.addEventListener('click', () => {
        new SelectFolderModal(tab.app, (folder) => {
            plugin.settings.journalFolderPath = folder.path;
            textInput.value = folder.path;
            void plugin.saveSettings();
        }).open();
    });
}

async function handleSidePortalConfigSave(
    tab: SpacesSettingTab,
    left: string[],
    right: string[]
): Promise<void> {
    const plugin = tab.plugin;
    plugin.settings.splitViewTabs = left;
    plugin.settings.alternateSideTabs = right;

    if (!left.includes(plugin.settings.activeSplitTab)) {
        plugin.settings.activeSplitTab = left[0] || 'recent';
    }
    if (right.length && !right.includes(plugin.settings.alternateActiveTab)) {
        plugin.settings.alternateActiveTab = right[0] ?? '';
    } else if (!right.length) {
        plugin.settings.alternateActiveTab = '';
    }

    await plugin.saveSettings();

    const altLeaves = tab.app.workspace.getLeavesOfType(VIEW_TYPE_ALT_SIDE_PANEL);
    for (const leaf of altLeaves) {
        if (leaf.view instanceof AltSidePanelView) {
            leaf.view.refresh();
        }
    }
}

// ----- FUNCTIONS FOR UTILITIES 

function renderAutoBackupRow(setting: Setting, tab: SpacesSettingTab): void {
    const plugin = tab.plugin;
    setting.addToggle(toggle => toggle
        .setValue(plugin.settings.enableAutoBackup)
        .onChange(async (value) => {
            await tab.setControlValue('enableAutoBackup', value);
            tab.update();
        }));
    setting.addButton(btn => makeSyncButton(btn));
}

function renderBackupFolder(setting: Setting, tab: SpacesSettingTab): void {
    const plugin = tab.plugin;
    const controlEl = setting.controlEl;
    controlEl.empty();

    const textInput = controlEl.createEl('input', {
        type: 'text',
        value: plugin.settings.backupFolderPath,
        placeholder: '/',
        cls: 'portals-settings-inline-input'
    });
    textInput.addEventListener('change', () => {
        plugin.settings.backupFolderPath = textInput.value.trim() || '/';
        void plugin.saveSettings();
    });

    const browseBtn = controlEl.createEl('button', { text: 'Browse' });
    browseBtn.addEventListener('click', () => {
        new SelectFolderModal(tab.app, (folder) => {
            plugin.settings.backupFolderPath = folder.path;
            textInput.value = folder.path;
            void plugin.saveSettings();
        }).open();
    });
}

async function exportSettings(tab: SpacesSettingTab): Promise<void> {
    const plugin = tab.plugin;
    const data = JSON.stringify(plugin.settings, null, 2);
    const dateStr = new Date().toISOString().slice(0, 10);
    const fileName = `portals-settings-${dateStr}.json`;

    if (Platform.isDesktop) {
        const blob = new Blob([data], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = tab.containerEl.doc.body.createEl('a', {
            attr: { href: url, download: fileName }
        });
        a.hide();
        a.click();
        a.remove();

        URL.revokeObjectURL(url);
        new Notice('Settings exported');
    } else {
        try {
            const existing = tab.app.vault.getAbstractFileByPath(fileName);
            if (existing) {
                new Notice(`File "${fileName}" already exists. Please rename or delete it first.`);
                return;
            }
            await tab.app.vault.create(fileName, data);
            new Notice(`Settings exported as ${fileName} in vault root`);
        } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            new Notice(`Export failed: ${message}`);
        }
    }
}

function importSettings(tab: SpacesSettingTab): void {
    const plugin = tab.plugin;

    const input = tab.containerEl.doc.body.createEl('input', {
        attr: { type: 'file', accept: 'application/json' }
    });
    input.hide();
    input.addEventListener('change', () => {
        void (async () => {
            const file = input.files?.[0];
            input.remove();
            if (!file) return;
            try {
                const text = await file.text();
                const parsed: unknown = JSON.parse(text);
                if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
                    new Notice('Invalid settings file');
                    return;
                }
                const previous = plugin.settings;
                plugin.settings = normalizeSettings(parsed);
                try {
                    await plugin.saveData(plugin.settings);
                } catch (err) {
                    plugin.settings = previous;
                    const message = err instanceof Error ? err.message : String(err);
                    new Notice(`Failed to save imported settings: ${message}`);
                    return;
                }
                await plugin.saveSettings();
                tab.update();
                tab.activeTabsRefresher?.();
                tab.pinnedAppearanceRefresher?.();
                tab.summaryColourToggleRefresher?.();
                new Notice('Settings imported successfully');
            } catch {
                new Notice('Invalid settings file');
            }
        })();
    })
    input.addEventListener('cancel', () => input.remove());
    input.click();
}