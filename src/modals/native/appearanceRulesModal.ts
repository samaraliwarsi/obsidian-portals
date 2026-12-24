import { App, Menu, Notice, Platform } from 'obsidian';
import PortalsPlugin from '../../main';
import { AppearanceRule, FilePropertyId, Frontmatter } from '../../types';
import Sortable from '../../utils/crossDocSortable';
import { SearchPopover } from '../popovers/searchPopover';
import { IconPickerPopover } from '../popovers/iconPickerPopover';
import { ColorPickerPopover } from '../popovers/colorPopover';
import { FilePropertyValuePopover } from '../popovers/filePropertyValuePopover';
import { PortalsView } from '../../view';
import { ConfirmModal } from '../confirmModal';
import { PortalsModal } from '../portalsModal';
import { sortStringsNaturally } from '../../utils/sortHelpers';
import {
    formatFilePropertyValues,
    getFilePropertyDefinition,
    isAppearanceRuleComplete,
    listFilePropertyDefinitions,
    type FileLike,
} from '../../utils/filePropertyValues';
import { showMenuAt } from '../../utils/menuHelpers';

export class AppearanceRulesModal extends PortalsModal {
    private plugin: PortalsPlugin;
    private view: PortalsView | null;
    private rules: AppearanceRule[];
    private listEl!: HTMLElement;
    private allProperties: string[] = [];
    private vaultFiles: FileLike[] = [];
    private activePopover: { destroy(): void } | null = null;
    private sortable: Sortable | null = null;

    constructor(app: App, plugin: PortalsPlugin, view: PortalsView | null, doc?: Document) {
        super(app, {
            containerClass: 'portals-appearance-rules-modal portals-ar-modal',
            backdropClass: 'portals-ar-backdrop',
            doc: doc ?? activeDocument,
        });
        this.plugin = plugin;
        this.view = view || null;
        // Clone to avoid mutating settings until Save is clicked
       this.rules = JSON.parse(JSON.stringify(plugin.settings.appearanceRules || [])) as AppearanceRule[];
    }

    private closeActivePopover() {
        if (this.activePopover) {
            this.activePopover.destroy();
            this.activePopover = null;
        }
    }

    protected buildContent(container: HTMLElement): void {
        const contentEl = container;
        contentEl.empty();
        contentEl.createDiv({ text: 'Appearance Rules', cls: 'portals-ar-modal-title' });
        contentEl.createDiv({ 
            text: 'Drag items higher for higher priority. Manual file override is top priority.',
            //text: 'Rules priority is top-to-bottom. Manual file overrides take highest priority.',
            cls: 'portals-ar-modal-subtext'
        });

        // Gather all unique properties in the vault
        const props = new Set<string>();
        for (const f of this.app.vault.getMarkdownFiles()) {
            const fm = this.app.metadataCache.getFileCache(f)?.frontmatter;
            if (fm) Object.keys(fm).forEach(k => props.add(k));
        }
        this.allProperties = Array.from(props).sort(sortStringsNaturally);
        this.vaultFiles = this.app.vault.getFiles();

        this.listEl = contentEl.createDiv({ cls: 'portals-ar-sortable-list portals-rules-list' });
        this.renderList();

        // Add button
        const addBtn = contentEl.createEl('button', { text: '+ New Rule', cls: 'portals-reset-btn portals-ar-add-btn' });
        addBtn.addEventListener('click', () => {
            this.rules.push({
                id: `rule-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                property: '',
                value: '',
                icon: 'lucide:file',
                color: ''
            });
            this.renderList();
        });

        // Footer
        const btnDiv = contentEl.createDiv({ cls: 'modal-button-container' });
        btnDiv.createEl('button', { text: 'Clear All', cls: 'mod-warning' })
            .addEventListener('click', () => {
                void (async () => {
                    if (this.rules.length === 0) {
                        new Notice('No rules to clear.');
                        return;
                    }
                    const confirmed = await ConfirmModal.confirm(
                        this.app,
                        'Are you sure you want to delete all rules? This cannot be undone.',
                        this.containerEl.doc
                    );
                    if (!confirmed) return;

                    const previous = this.plugin.settings.appearanceRules;
                    this.rules = [];
                    this.plugin.settings.appearanceRules = [];
                    try {
                        await this.plugin.saveData(this.plugin.settings);
                    } catch (err) {
                        this.plugin.settings.appearanceRules = previous;
                        this.rules = JSON.parse(JSON.stringify(previous)) as AppearanceRule[];
                        console.error('[Portals] failed to clear appearance rules', err);
                        new Notice('Failed to clear appearance rules.');
                        if (this.isPortalsModalOpen()) this.renderList();
                        return;
                    }

                    // One intent: the tree patches rows in place, and the change
                    // shows up in captures as intent:tree:appearance.
                    this.plugin.renderBus.invalidate('tree:appearance', { reason: 'appearance rules cleared' });
                    this.plugin.refreshAltRightPanelContent();

                    new Notice('All appearance rules cleared.');
                    if (this.isPortalsModalOpen()) this.renderList();
                })();
        });

        btnDiv.createEl('button', { text: 'Close' })
            .addEventListener('click', () => this.close());
        btnDiv.createEl('button', { text: 'Save Rules', cls: 'mod-cta' })
            .addEventListener('click', () => {
                // Blank editor rows are not rules; don't persist placeholders.
                const previous = this.plugin.settings.appearanceRules;
                this.plugin.settings.appearanceRules = JSON.parse(
                    JSON.stringify(this.rules.filter(isAppearanceRuleComplete))
                ) as AppearanceRule[];
                // Persist first; announce success only after it resolves.
                void this.plugin.saveData(this.plugin.settings).then(() => {
                    this.plugin.renderBus.invalidate('tree:appearance', { reason: 'appearance rules saved' });
                    this.plugin.refreshAltRightPanelContent();
                    new Notice('Appearance rules saved.');
                }).catch((err: unknown) => {
                    this.plugin.settings.appearanceRules = previous;
                    console.error('[Portals] failed to save appearance rules', err);
                    new Notice('Failed to save appearance rules.');
                });
        });
    }

    private renderList() {
        this.sortable?.destroy();
        this.sortable = null;
        this.listEl.empty();

        if (this.rules.length === 0) {
            this.listEl.createDiv({ text: 'No rules defined yet. Click "Add New Rule" to start.', cls: 'portals-ar-empty-state' });
            return;
        }

        for (const rule of this.rules) {
            const row = this.listEl.createDiv({ cls: 'portals-sortable-item portals-rule-row' });
            row.dataset.id = rule.id;

            // 1. Drag Handle
            const decisionWrap = row.createDiv({ cls: 'portals-ar-rule-row-div' });
            const handle = decisionWrap.createSpan({ cls: 'portals-ar-reorder-handle' });
            this.plugin.renderPluginIcon(handle, 'dots-six-vertical');

            // 2. Property Button
            const propBtn = decisionWrap.createEl('button', { 
                cls: 'portals-reset-btn portals-ar-prop-btn',
                text: rule.property || 'Property' 
            });

            // 3. Value Button. Built before the handlers so both buttons can
            // update together when the property/file-property mode changes.
            const valBtn = decisionWrap.createEl('button', {
                cls: 'portals-reset-btn portals-ar-prop-btn', 
                text: rule.value || 'Value' 
            });

            const updateLabels = () => {
                const fileDefinition = !rule.property && rule.fileProperty
                    ? getFilePropertyDefinition(rule.fileProperty)
                    : undefined;
                const isFile = !!fileDefinition;
                propBtn.setText(rule.property || (fileDefinition ? fileDefinition.label : 'Target'));

                for (const btn of [propBtn, valBtn]) {
                    btn.toggleClass('portals-ar-target-frontmatter', !!rule.property);
                    btn.toggleClass('portals-ar-target-file', isFile);
                }

                if (rule.property) {
                    valBtn.setText(rule.value || 'Value');
                } else if (fileDefinition) {
                    valBtn.setText(rule.fileValues?.length
                        ? formatFilePropertyValues(fileDefinition.id, rule.fileValues)
                        : 'Click to type');
                } else {
                    valBtn.setText('Value');
                }
            };
            updateLabels();

            if (!Platform.isMobile) {
                if (this.view) {
                    this.view.attachTooltip(propBtn, 'Right-click: find', 300, 'left');
                    this.view.attachTooltip(valBtn, 'Right-click: find', 300, 'right');
                } else {
                    propBtn.setAttribute('aria-label', 'Right-click to search');
                    valBtn.setAttribute('aria-label', 'Right-click to search');
                }
            }

            const setFileProperty = (property: FilePropertyId, openEditor: boolean) => {
                rule.property = '';
                rule.value = '';
                rule.fileProperty = property;
                rule.fileValues = [];
                updateLabels();
                if (openEditor) openFilePropertyEditor(property);
            };

            const openFilePropertyEditor = (property: FilePropertyId) => {
                this.closeActivePopover();
                this.activePopover = new FilePropertyValuePopover(valBtn, {
                    property,
                    initialText: rule.fileProperty === property ? (rule.fileValues ?? []).join(', ') : '',
                    files: this.vaultFiles,
                    onApply: (values) => {
                        rule.property = '';
                        rule.value = '';
                        rule.fileProperty = property;
                        rule.fileValues = values;
                        updateLabels();
                    },
                });
            };

            const openFilePropertyMenu = () => {
                this.closeActivePopover();
                const menu = new Menu();
                for (const definition of listFilePropertyDefinitions()) {
                    menu.addItem(item => item.setTitle(definition.label).onClick(() => {
                        setFileProperty(definition.id, true);
                    }));
                }
                showMenuAt(menu, valBtn);
            };

            // left click: frontmatter values, or the file-property entry point
            propBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.closeActivePopover();
                const menu = new Menu();
                menu.addItem(item => item.setTitle('Frontmatter').setIsLabel(true));
                this.allProperties.forEach(p => {
                    menu.addItem(item => item
                        .setTitle(p)
                        .onClick(() => {
                            rule.property = p;
                            rule.value = '';
                            rule.fileProperty = undefined;
                            rule.fileValues = undefined;
                            updateLabels();
                        }));
                });
                menu.addSeparator();
                menu.addItem(item => item.setTitle('File property').setIsLabel(true));
                for (const definition of listFilePropertyDefinitions()) {
                    menu.addItem(item => item
                        .setTitle(definition.label)
                        .setChecked(rule.fileProperty === definition.id)
                        .onClick(() => {
                            setFileProperty(definition.id, true);
                        }));
                }
                showMenuAt(menu, propBtn);
            });

            // right click: search popover for frontmatter properties
            propBtn.addEventListener('contextmenu', (e) => {
                e.preventDefault();
                e.stopPropagation();
                this.closeActivePopover();
                this.activePopover = new SearchPopover(propBtn, {
                    items: this.allProperties,
                    currentSelected: rule.property,
                    onSelect: (val) => {
                        rule.property = val;
                        rule.value = '';
                        rule.fileProperty = undefined;
                        rule.fileValues = undefined;
                        updateLabels();
                    },
                });
            });

            valBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.closeActivePopover();
                if (!rule.property) {
                    if (rule.fileProperty) openFilePropertyEditor(rule.fileProperty);
                    else openFilePropertyMenu();
                    return;
                }
                const vals = this.getValuesForProperty(rule.property);
                const menu = new Menu();
                vals.forEach(v => {
                    menu.addItem(item => item
                        .setTitle(v)
                        .onClick(() => {
                            rule.value = v;
                            updateLabels();
                        }));
                });
                showMenuAt(menu, valBtn);
            });

            valBtn.addEventListener('contextmenu', (e) => {
                e.preventDefault();
                e.stopPropagation();
                if (!rule.property) {
                    if (rule.fileProperty) openFilePropertyEditor(rule.fileProperty);
                    else openFilePropertyMenu();
                    return;
                }
                this.closeActivePopover();
                const vals = this.getValuesForProperty(rule.property);                
                this.activePopover = new SearchPopover(valBtn, {
                    items: Array.from(vals).sort(sortStringsNaturally),
                    currentSelected: rule.value,
                    onSelect: (val) => {
                        rule.value = val;
                        updateLabels();
                    },
                });
            });

            // 4. Icon Button
            const controlWrap = row.createDiv({ cls: 'portals-ar-rule-row-div' });
            const iconBtn = controlWrap.createEl('button', { 
                cls: 'portals-reset-btn portals-ar-icon-btn' 
            });
            this.plugin.renderIconString(iconBtn, rule.icon, 'file');
            iconBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.closeActivePopover();
                this.activePopover = new IconPickerPopover(
                    this.app, this.plugin, iconBtn, this.container,
                    (iconKey) => {
                        rule.icon = iconKey;
                        iconBtn.empty();
                        this.plugin.renderIconString(iconBtn, iconKey, 'file');
                    }
                );
            });

            // 5. Color Button
            const colorBtn = controlWrap.createEl('button', { cls: 'portals-reset-btn portals-ar-color-btn' });
            const swatch = colorBtn.createDiv({ cls: 'cm-color-swatch' });
            swatch.setCssProps({ '--swatch-bg': rule.color || 'transparent' });
            colorBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.closeActivePopover();
                this.activePopover = new ColorPickerPopover(
                    this.plugin,
                    colorBtn,
                    this.container,
                    (newColor) => {
                        rule.color = newColor;
                        swatch.setCssProps({ '--swatch-bg': newColor || 'transparent' });
                    },
                    rule.color
                );
            });

            // 6. Delete Button
            const delBtn = controlWrap.createEl('button', { cls: 'portals-reset-btn portals-ar-del-btn clickable-icon' });
            this.plugin.renderPluginIcon(delBtn, 'trash');
            delBtn.addEventListener('click', () => {
                this.rules = this.rules.filter(r => r.id !== rule.id);
                this.renderList();
            });
        }

        // Initialize Sortable
        this.sortable = new Sortable(this.listEl, {
            animation: 150,
            handle: '.portals-ar-reorder-handle',
            draggable: '.portals-rule-row',
            onEnd: () => {
                const newOrderIds = Array.from(this.listEl.querySelectorAll('.portals-rule-row'))
                    .map(el => (el as HTMLElement).dataset.id);
                
                // Reorder the array based on DOM order
                this.rules.sort((a, b) => newOrderIds.indexOf(a.id) - newOrderIds.indexOf(b.id));
            }
        });
    }

    private getValuesForProperty(prop: string): string[] {
        const vals = new Set<string>();
        for (const f of this.app.vault.getMarkdownFiles()) {
            const fm: Frontmatter | undefined = this.app.metadataCache.getFileCache(f)?.frontmatter;
            const raw = fm?.[prop];
            if (raw !== undefined && raw !== null) {
                if (Array.isArray(raw)) {
                    raw.forEach(x => vals.add(String(x)));
                } else {
                    vals.add(String(raw));
                }
            }
        }
        return Array.from(vals).sort(sortStringsNaturally);
    }

    protected beforeClose(): void {
        // A tooltip showing when the modal closes would otherwise be stranded:
        // its mouseleave never fires on the removed button.
        this.view?.hideTooltip(0);
        this.closeActivePopover();
        this.sortable?.destroy();
        this.sortable = null;
    }
}
