import { App, TFile, Notice, Menu, Platform, parseYaml } from 'obsidian';
import type PortalsPlugin from '../main';
import type { PortalsView } from '../view';
import { SearchPopover } from './popovers/searchPopover';
import { ConfirmModal } from './confirmModal';
import { Frontmatter } from '../types';
import { sortStringsNaturally } from '../utils/sortHelpers';
import { PortalsModal } from './portalsModal';
import {
    PropertyType,
    applyFrontmatterMutation,
    collectPropertyValueOptions,
    findOriginalScalarValue,
    inferPropertyType,
    toDatetimeLocalValue,
} from '../utils/frontmatterEditHelpers';

declare module 'obsidian' {
    interface Menu {
        dom?: HTMLElement;
    }
}

export class FrontmatterPopup extends PortalsModal {
    private plugin: PortalsPlugin;
    private view: PortalsView;
    private files: TFile[];
    private propBtn!: HTMLButtonElement;
    private propertyInput!: HTMLInputElement;
    private propertyIsExisting = false;
    private valBtn!: HTMLButtonElement;
    private valueInput!: HTMLInputElement;
    private valueIsExisting = false;
    private valueGroup!: HTMLElement;
    private typeBtn!: HTMLButtonElement;
    private propertySearchPopover: SearchPopover | null = null;
    private valueSearchPopover: SearchPopover | null = null;
    private allProperties: string[] = [];
    private propertyValues: string[] = [];
    private displayToRawValue = new Map<string, string>();
    private propertyType: PropertyType = 'string';
    private propertyName = '';
    private value = '';
    private yamlTextarea!: HTMLTextAreaElement;
    private copyYamlBtn!: HTMLButtonElement;
    private pasteYamlBtn!: HTMLButtonElement;
    private clearYamlBtn!: HTMLButtonElement;

    constructor(app: App, plugin: PortalsPlugin, view: PortalsView, files: TFile[], private onClose?: () => void, doc?: Document) {
        super(app, {
            containerClass: 'portals-fm-modal bulk-fm-modal',
            backdropClass: 'portals-fm-backdrop',
            doc: doc ?? activeDocument,
        });
        this.plugin = plugin;
        this.view = view;
        this.files = [...files];
    }

    protected buildContent(_container: HTMLElement): void {
        this.buildUI();
    }

    protected beforeClose(): void {
        // Tooltips are separate DOM elements driven by mouseenter/mouseleave. If
        // the modal closes while one is showing, the leave event never fires on
        // the removed button and the tooltip is left stranded on screen.
        this.view.hideTooltip(0);
        this.propertySearchPopover?.destroy();
        this.valueSearchPopover?.destroy();
        this.onClose?.();
    }

    private *iterateVaultFrontmatters(): Iterable<Record<string, unknown> | undefined> {
        for (const file of this.app.vault.getMarkdownFiles()) {
            yield this.app.metadataCache.getFileCache(file)?.frontmatter;
        }
    }

    private refreshPropertyList(): void {
        const propSet = new Set<string>();
        for (const fm of this.iterateVaultFrontmatters()) {
            if (fm) Object.keys(fm).forEach(k => propSet.add(k));
        }
        this.allProperties = Array.from(propSet).filter(p => p.length > 0).sort(sortStringsNaturally);
    }

    private selectExistingProperty(p: string): void {
        this.propertyName = p;
        this.propBtn.setText(p);
        this.propertyInput.value = p;
        this.propertyIsExisting = true;
        this.value = '';
        this.valueIsExisting = false;
        this.derivePropertyType();
        this.updateValueOptions();
        this.updateValueInput();
    }

    private selectExistingValue(v: string): void {
        this.value = v;
        this.valueIsExisting = true;
        if (this.valueInput) {
            this.valueInput.value = this.getInputCompatibleValue(v);
        }
        this.updateValueInputState();
    }

    private getInputCompatibleValue(val: string): string {
        if (!val) return '';
        const raw = this.displayToRawValue.get(val) ?? val;
        if (this.propertyType === 'date') {
            return raw;
        }
        if (this.propertyType === 'datetime') {
            return toDatetimeLocalValue(raw);
        }
        return val;
    }

    private invalidatePreservingSelection(): void {
        const savedSelection = new Set(this.view.selectedItems);
        this.plugin.renderBus.invalidate('tree:structure', { reason: 'frontmatter applied' });
        this.view.selectedItems = savedSelection;
        this.win.setTimeout(() => this.view.reapplySelectionHighlights(), 50);
    }

    private buildUI(): void {
        const { container, files } = this;

        // Title
        container.createDiv({ text: 'Frontmatter editing', cls: 'fm-popup-title' });
        container.createEl('p', {
            text: files.length === 1
                ? `Editing frontmatter of ${files[0]?.name ?? 'a file'}`
                : `Editing frontmatter of ${files.length} markdown files`,
            cls: 'portals-fm-modal-select-status'
        });

        // Gather all known properties
        this.refreshPropertyList();

        // ── Property picker ──
        const propRow = container.createDiv({ cls: 'fm-input-wrapper' });
        propRow.createSpan({ text: 'Property', cls: 'fm-wrapper-text' });
        const propGroup = propRow.createDiv({ cls: 'fm-input-group' });
        this.propBtn = propGroup.createEl('button', {
            text: this.propertyName || 'Choose from existing, right-click to search',
            cls: 'portals-reset-btn fm-input-btn'
        });
        if (!Platform.isMobile) {
            this.view.attachTooltip(this.propBtn, 'Select or search property', 300, 'right');
        }
        // Left‑click → show menu of all properties
        this.propBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const menu = new Menu();
            menu.dom?.addClass?.('bulk-fm-menu');
            this.allProperties.forEach(p => {
                menu.addItem(item => item
                    .setTitle(p)
                    .onClick(() => {
                        this.selectExistingProperty(p);
                    }));
            });
            const rect = this.propBtn.getBoundingClientRect();
            menu.showAtPosition({ x: rect.left, y: rect.bottom }, this.doc);
        });
        this.propBtn.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            this.showPropertySearch(this.propBtn);
        });

        this.propertyInput = propGroup.createEl('input', {
            type: 'text',
            placeholder: 'Custom property name',
            value: this.propertyName,
            cls: 'portals-fm-search-input',
        });
        if (!Platform.isMobile) {
            this.view.attachTooltip(this.propertyInput, 'Create new property', 300, 'right');
        }
        this.propertyInput.addEventListener('input', () => {
            this.propertyName = this.propertyInput.value;
            this.propBtn.setText(this.propertyName || 'Choose from existing, right-click to search');
            this.propertyIsExisting = this.allProperties.includes(this.propertyName);
            this.valueIsExisting = false;
            this.derivePropertyType();
            this.updateValueOptions();
            this.updateValueInput();
        });

        // ── Type selector ──
        const typeRow = container.createDiv({ cls: 'fm-type-wrapper' });
        typeRow.createSpan({ text: 'Ensure type on new items, ignore on existing items:', cls: 'fm-type-text' });
        this.typeBtn = typeRow.createEl('button', { text: this.propertyType, cls: 'fm-type-btn' });
        if (!Platform.isMobile) {
            this.view.attachTooltip(this.typeBtn, 'Select type', 300, 'right');
        }
        this.typeBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const menu = new Menu();
            menu.dom?.addClass?.('bulk-fm-menu');
            (['string', 'number', 'boolean', 'date', 'datetime', 'list'] as PropertyType[]).forEach(t => {
                menu.addItem(item => item
                    .setTitle(t)
                    .onClick(() => {
                        this.propertyType = t;
                        this.typeBtn.setText(t);
                        this.value = '';
                        this.valueIsExisting = false;
                        this.updateValueOptions();
                        this.updateValueInput();
                    }));
            });
            const rect = this.typeBtn.getBoundingClientRect();
            menu.showAtPosition({ x: rect.left, y: rect.bottom }, this.doc);
        });

        // ── Value picker ──
        const valRow = container.createDiv({ cls: 'fm-input-wrapper' });
        valRow.createSpan({ text: 'Value', cls: 'fm-wrapper-text' });
        const valGroup = valRow.createDiv({ cls: 'fm-input-group' });
        this.valueGroup = valGroup;
        this.valBtn = valGroup.createEl('button', { cls: 'portals-reset-btn fm-input-btn' });
        if (!Platform.isMobile) {
            this.view.attachTooltip(this.valBtn, 'Select or search value', 300, 'right');
        }
        this.valBtn.addEventListener('click', (e) => {
            if (!this.propertyName) {
                new Notice('Please select a property first.');
                return;
            }
            e.stopPropagation();
            const menu = new Menu();
            menu.dom?.addClass?.('bulk-fm-menu');
            this.propertyValues.forEach(v => {
                menu.addItem(item => item
                    .setTitle(v)
                    .onClick(() => {
                        this.selectExistingValue(v);
                    }));
            });
            const rect = this.valBtn.getBoundingClientRect();
            menu.showAtPosition({ x: rect.left, y: rect.bottom }, this.doc);
        });
        this.valBtn.addEventListener('contextmenu', (e) => {
            if (!this.propertyName) {
                new Notice('Please select a property first.');
                return;
            }
            e.preventDefault();
            this.showValueSearch(this.valBtn);
        });

        this.updateValueInput();

        const yamlSection = container.createEl('details', { cls: 'fm-yaml-section' });
        const yamlSummary = yamlSection.createEl('summary', { text: 'YAML section' });
        yamlSummary.addClass('fm-yaml-summary');

        const yamlContent = yamlSection.createDiv({ cls: 'fm-yaml-content' });

        this.yamlTextarea = yamlContent.createEl('textarea', {
            attr: {
                placeholder: 'Paste YAML here, e.g.\nStatus: active\nPriority: 2',
            },
            cls: 'fm-yaml-textarea',
        });
        this.yamlTextarea.rows = 4;

        yamlContent.createEl('p', {
            text: 'Paste with or without "---" markers. Use "Paste" to apply, not "Save".',
            cls: 'portals-fm-modal-select-status',
        });
        if (!Platform.isMobile) {
            this.view.attachTooltip(this.yamlTextarea, 'Add custom YAML here', 300, 'right');
        }
        const yamlBtnRow = yamlContent.createDiv({ cls: 'fm-yaml-btn-row' });
        this.copyYamlBtn = yamlBtnRow.createEl('button', { text: 'Copy', cls: 'portals-reset-btn fm-yaml-btn' });
        this.view.attachTooltip(this.copyYamlBtn, 'Copy from file');
        this.pasteYamlBtn = yamlBtnRow.createEl('button', { text: 'Paste', cls: 'portals-reset-btn fm-yaml-btn' });
        this.view.attachTooltip(this.pasteYamlBtn, 'Paste to files');
        this.clearYamlBtn = yamlBtnRow.createEl('button', { text: 'Clear', cls: 'portals-reset-btn fm-yaml-btn warning' });
        this.view.attachTooltip(this.clearYamlBtn, 'Clear all');
        this.copyYamlBtn.disabled = this.files.length !== 1;

        // Copy action
        this.copyYamlBtn.addEventListener('click', () => {
            void (async () => {
                if (this.files.length !== 1) return;
                const file = this.files[0];
                if (!file) return;
                try {
                    const content = await this.app.vault.read(file);
                    // Extract frontmatter between first two '---' lines
                    const lines = content.split('\n');
                    const firstLine = lines[0]?.trim() ?? '';
                    if (firstLine !== '---') {
                        new Notice('File has no frontmatter.');
                        return;
                    }
                    let endIndex = -1;
                    for (let i = 1; i < lines.length; i++) {
                        if (lines[i]?.trim() === '---') { endIndex = i; break; }
                    }
                    if (endIndex === -1) {
                        new Notice('Invalid frontmatter.');
                        return;
                    }
                    const yamlText = lines.slice(1, endIndex).join('\n');
                    this.yamlTextarea.value = yamlText;
                } catch {
                    new Notice('Failed to read file.');
                }
            })();
        });

        // Paste action
        this.pasteYamlBtn.addEventListener('click', () => {
            let yamlText = this.yamlTextarea.value.trim();
            if (!yamlText) { new Notice('Please paste YAML first.'); return; }

            if (yamlText.startsWith('---')) {
                yamlText = yamlText.substring(3).trim();
            }
            if (yamlText.endsWith('---')) {
                yamlText = yamlText.substring(0, yamlText.length - 3).trim();
            }
            if (!yamlText) {
                new Notice('Invalid YAML. The block is empty.');
                return;
            }

            let newProps: Record<string, unknown>;
            try {
                const parsed: unknown = parseYaml(yamlText);
                if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
                    new Notice('Invalid YAML. Please check that it starts with a property name (e.g., "status: active").');
                    return;
                }
                newProps = parsed as Frontmatter;
            } catch {
                new Notice('Invalid YAML. Check the formatting and try again.');
                return;
            }

            const count = this.files.length;
            if (count === 0) return;

            let changed = 0;
            const applyChanges = async () => {
                for (const file of this.files) {
                    if (file.extension !== 'md') continue;
                    try {
                        await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
                            for (const key of Object.keys(newProps)) {
                                fm[key] = newProps[key];
                            }
                        });
                        changed++;
                    } catch (e) {
                        console.error(`Failed to update frontmatter for ${file.path}`, e);
                    }
                }
                if (changed) {
                    this.invalidatePreservingSelection();
                }
                new Notice(`Pasted YAML into ${changed} file(s).`);
            };
            void applyChanges();
        });

        // Clear all button
        this.clearYamlBtn.addEventListener('click', () => {
            if (this.files.length === 0) return;
            void (async () => {
                const confirmed = await ConfirmModal.confirm(this.app, `Remove all frontmatter from ${this.files.length} file(s)? This cannot be undone.`, this.doc);
                if (!confirmed) return;

                let cleared = 0;
                for (const file of this.files) {
                    if (file.extension !== 'md') continue;
                    try {
                        await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
                            for (const key of Object.keys(fm)) {
                                delete fm[key];
                            }
                        });
                        cleared++;
                    } catch {
                        console.error(`Failed to clear frontmatter for ${file.path}`);
                    }
                }
                if (cleared) {
                    this.invalidatePreservingSelection();
                }
                new Notice(`Cleared frontmatter in ${cleared} file(s).`);
            })();
        });

        // ── Buttons ──
        const btnDiv = container.createDiv({ cls: 'modal-button-container' });
        btnDiv.createEl('button', {
            text: 'Save',
            cls: 'mod-cta'
        }).addEventListener('click', () => {
            void this.apply('add');
        });
        btnDiv.createEl('button', {
            text: 'Remove',
            cls: 'mod-warning'
        }).addEventListener('click', () => {
            void this.apply('remove');
        });
        btnDiv.createEl('button', {
            text: 'Close'
        }).addEventListener('click', () => this.close());
        this.updateValueInputState();
    }

    private updateValueInputState(): void {
        if (!this.valBtn || !this.valueInput) return;
        if (this.propertyName.trim()) {
            // Normal active state
            this.valBtn.setText(this.value || 'Choose from existing, right-click to search');
            this.valueInput.disabled = false;
            this.valueInput.placeholder = 'Type or select a value';
        } else {
            // No property selected yet – disable and show guidance
            this.valBtn.setText('Select a property first');
            this.valueInput.disabled = true;
            this.valueInput.placeholder = 'Select a property first';
        }
    }

    private updateValueInput(): void {
        if (this.valueInput) this.valueInput.remove();
        const oldBtn = this.valueGroup.querySelector('.fm-today-btn');
        if (oldBtn) oldBtn.remove();

        const inputVal = this.getInputCompatibleValue(this.value);
        if (this.propertyType === 'date') {
            this.valueInput = this.valueGroup.createEl('input', {
                type: 'date',
                value: inputVal,
                cls: 'portals-fm-search-input',
            });
        } else if (this.propertyType === 'datetime') {
            this.valueInput = this.valueGroup.createEl('input', {
                type: 'datetime-local',
                value: inputVal,
                cls: 'portals-fm-search-input',
            });
        } else {
            this.valueInput = this.valueGroup.createEl('input', {
                type: 'text',
                value: inputVal,
                cls: 'portals-fm-search-input',
            });
        }

        if (!Platform.isMobile) {
            this.view.attachTooltip(this.valueInput, 'Create new value', 300, 'right');
        }

        this.valueInput.addEventListener('input', () => {
            this.value = this.valueInput.value;
            this.valueIsExisting = false;
            this.updateValueInputState();
        });
        this.valueInput.addEventListener('contextmenu', (e) => {
            if (!this.propertyName) return;
            e.preventDefault();
            this.showValueSearch(this.valueInput);
        });
        // If date/datetime, add a "Today" button
        if (this.propertyType === 'date' || this.propertyType === 'datetime') {
            const todayBtn = this.valueGroup.createEl('button', { text: 'Today', cls: 'fm-today-btn' });
            this.view.attachTooltip(todayBtn, 'Set today');
            todayBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                const now = new Date();
                const yyyy = now.getFullYear();
                const mm = String(now.getMonth() + 1).padStart(2, '0');
                const dd = String(now.getDate()).padStart(2, '0');
                if (this.propertyType === 'date') {
                    const dateStr = `${yyyy}-${mm}-${dd}`;
                    this.value = dateStr;
                    this.valueInput.value = dateStr;
                } else {
                    // datetime-local expects YYYY-MM-DDTHH:MM
                    const hh = String(now.getHours()).padStart(2, '0');
                    const min = String(now.getMinutes()).padStart(2, '0');
                    const datetimeStr = `${yyyy}-${mm}-${dd}T${hh}:${min}`;
                    this.value = datetimeStr;
                    this.valueInput.value = datetimeStr;
                }
                this.valueIsExisting = false;
                this.updateValueInputState();
            });
        }
        this.updateValueInputState();
    }

    private derivePropertyType(): void {
        const type = inferPropertyType(this.propertyName, this.iterateVaultFrontmatters());
        this.propertyType = type;
        this.typeBtn.setText(type);
    }

    private updateValueOptions(): void {
        const { options, displayToRaw } = collectPropertyValueOptions(
            this.propertyName,
            this.propertyType,
            this.iterateVaultFrontmatters(),
            this.plugin.settings.dateDisplayFormat
        );
        this.propertyValues = options;
        this.displayToRawValue = displayToRaw;
    }

    private showPropertySearch(anchor: HTMLElement): void {
        this.propertySearchPopover?.destroy();
        const popover = new SearchPopover(anchor, {
            items: this.allProperties,
            currentSelected: this.propertyName,
            onSelect: (item) => {
                this.selectExistingProperty(item);
            },
        });
        this.propertySearchPopover = popover;
    }

    private showValueSearch(anchor: HTMLElement): void {
        this.valueSearchPopover?.destroy();
        const popover = new SearchPopover(anchor, {
            items: this.propertyValues,
            currentSelected: this.value,
            onSelect: (item) => {
                this.selectExistingValue(item);
            },
        });
        this.valueSearchPopover = popover;
    }

    private async apply(op: 'add' | 'remove'): Promise<void> {
        if (!this.propertyName.trim()) {
            new Notice('Please select or enter a property name first.');
            return;
        }
        if (op === 'add' && !this.value.trim()) {
            new Notice('Please enter or select a value first.');
            return;
        }

        const displayFormat = this.plugin.settings.dateDisplayFormat;
        const originalScalarValue = (op === 'add' && this.propertyIsExisting && this.valueIsExisting)
            ? findOriginalScalarValue(
                this.propertyName,
                this.value,
                this.iterateVaultFrontmatters(),
                displayFormat,
                this.displayToRawValue
            )
            : undefined;

        let changed = 0;
        for (const file of this.files) {
            if (file.extension !== 'md') continue;
            try {
                let fileChanged = false;
                await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
                    fileChanged = applyFrontmatterMutation(fm, {
                        op,
                        propertyName: this.propertyName,
                        propertyType: this.propertyType,
                        value: this.value,
                        propertyIsExisting: this.propertyIsExisting,
                        valueIsExisting: this.valueIsExisting,
                        originalScalarValue,
                        dateDisplayFormat: displayFormat,
                        displayToRaw: this.displayToRawValue,
                    });
                });
                if (fileChanged) {
                    changed++;
                }
            } catch (e) {
                console.error(`Failed to process frontmatter for ${file.path}`, e);
            }
        }

        if (changed) {
            this.invalidatePreservingSelection();
            this.win.setTimeout(() => {
                if (this.container.isConnected) {
                    this.refreshPropertyList();
                    this.updateValueOptions();
                }
            }, 150);
        }

        new Notice(`Updated ${changed} file(s).`);
        this.value = '';
        this.valueIsExisting = false;
        if (this.valueInput) {
            this.valueInput.value = '';
        }
        this.updateValueInputState();
    }
}
