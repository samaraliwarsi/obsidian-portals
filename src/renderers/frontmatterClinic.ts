import { App, TFile, Menu, Platform, EventRef } from 'obsidian';
import PortalsPlugin from '../main';
import { SearchPopover } from '../modals/popovers/searchPopover';
import { showMenuAt } from '../utils/menuHelpers';
import { FilePropertyValuePopover } from '../modals/popovers/filePropertyValuePopover';
import {
    formatFilePropertyValues,
    getFilePropertyDefinition,
    listFilePropertyDefinitions,
} from '../utils/filePropertyValues';
import type { ClinicFilter } from '../types';
import { PortalsView } from '../view';
import { ContextMenuFactory } from '../utils/contextMenuFactory';
import { FrontmatterPopup } from '../modals/frontmatterPopup';
import { SaveViewModal } from '../modals/native/saveViewModal';
import { formatDisplayDate, parseLocalDate } from '../utils/dateHelpers';
import { collectTypedPropertyValues, inferPropertyType } from '../utils/frontmatterEditHelpers';
import { sortFilesBySetting, sortStringsNaturally } from '../utils/sortHelpers';
import { beginRender, endRender } from '../pipeline/probe';


const clinicCache = {
    properties: new Map<string, Set<string>>(),
    noFrontmatterPaths: new Set<string>(),
    ready: false,
    buildingPromise: null as Promise<void> | null,
    refs: {
        counts: new Map<string, Map<string, number>>(),
        fileFrontmatter: new Map<string, Map<string, string | string[]>>()
    }
}

function getFrontmatterProperty(frontmatter: unknown, key: string): unknown {
    if (frontmatter && typeof frontmatter === 'object' && !Array.isArray(frontmatter)) {
        return (frontmatter as Record<string, unknown>)[key];
    }
    return undefined;
}

export class FrontmatterClinicRenderer {
    private app: App;
    private plugin: PortalsPlugin;
    private container: HTMLElement;
    private filteredFiles: TFile[] = [];
    private activeSearchPopover: SearchPopover | null = null;
    private activeValuePopover: FilePropertyValuePopover | null = null;
    private view: PortalsView;
    private clinicToolbar: HTMLElement | null = null;
    private clinicSelectedPaths = new Set<string>();
    private frontmatterChangedRef: EventRef | null = null;
    private fmModalOpen = false;
    private deferredRefresh = false;
    private _escapeHandler: ((e: KeyboardEvent) => void) | null = null;
    private destroyed = false;

    static async buildCache(app: App) {
        if (clinicCache.ready) return;
        if (clinicCache.buildingPromise) return clinicCache.buildingPromise;

        clinicCache.buildingPromise = (async () => {
            try {
                clinicCache.properties.clear();
                clinicCache.noFrontmatterPaths.clear();
                clinicCache.refs.counts.clear();
                clinicCache.refs.fileFrontmatter.clear();

                const files = app.vault.getMarkdownFiles();
                for (const file of files) {
                    FrontmatterClinicRenderer.updateFileCache(app, file);
                }
                clinicCache.ready = true;
                const propCount = clinicCache.properties.size;
                let uniqueVals = 0;
                clinicCache.properties.forEach(set => uniqueVals += set.size);
                const noFm = clinicCache.noFrontmatterPaths.size;
                console.debug(`[Portals] Frontmatter cache built: ${propCount} properties, ${uniqueVals} unique values, ${noFm} files without frontmatter`);
            } catch (error) {
                console.error('[Portals] Failed to build frontmatter cache:', error);
                clinicCache.ready = true;
                clinicCache.properties.clear();
                clinicCache.noFrontmatterPaths.clear()
                clinicCache.refs.counts.clear();
                clinicCache.refs.fileFrontmatter.clear();
            } finally {
                clinicCache.buildingPromise = null;
            }
        })();
        await clinicCache.buildingPromise;
    }

    // Clinic handlers declare the change; the RenderBus owns timing, the
    // panel-scroll capture and the refresh itself. flush() keeps a click
    // immediate without calling render() eagerly.
    private requestClinicRender(reason: string): void {
        this.plugin.renderBus.invalidate('panel', { tabId: 'properties', afterMs: 0, reason });
        this.plugin.renderBus.flush();
    }

    private scheduleClinicRefresh(): void {
        if (this.fmModalOpen) {
            this.deferredRefresh = true;
            return;
        }
        // 250ms quiet period: a folder rename emits one metadata change per
        // descendant; the bus coalesces those into one panel invalidate.
        this.plugin.renderBus.invalidate('panel', { tabId: 'properties', afterMs: 250, reason: 'clinic metadata changed' });
    }
    public openFrontmatterModal(files: TFile[]): void {
        this.fmModalOpen = true;
        this.deferredRefresh = false;

        const onClose = () => {
            this.fmModalOpen = false;
            if (this.deferredRefresh) {
                this.deferredRefresh = false;
                this.requestClinicRender('clinic modal closed');
            }
        }
        const modal = new FrontmatterPopup(this.app, this.plugin, this.view, files, onClose);
        modal.open();
    }

    private showSearchPopoverForClinic(anchor: HTMLElement, items: string[], currentSelected: string, onSelect: (item: string) => void) {
        this.activeSearchPopover?.destroy();
        this.activeSearchPopover = new SearchPopover(anchor, {
            items,
            currentSelected,
            onSelect: (item: string) => {
                onSelect(item);
                this.activeSearchPopover = null;
            },
        });
    }

    static updateFileCache(app: App, file: TFile) {
        const frontmatter = app.metadataCache.getFileCache(file)?.frontmatter || {};
        const currentFM = new Map<string, string | string[]>();
        for (const [key, value] of Object.entries(frontmatter)) {
            currentFM.set(key, value as string | string[]);
        }

        const oldFM: Map<string, string | string[]> = 
            clinicCache.refs.fileFrontmatter.get(file.path) ?? new Map<string, string | string[]>();

        clinicCache.noFrontmatterPaths.delete(file.path);

        if (currentFM.size === 0) {
            clinicCache.noFrontmatterPaths.add(file.path);
            for (const [key, value] of oldFM.entries()) {
                FrontmatterClinicRenderer.decrementValueCounts(key, value);
            }
            clinicCache.refs.fileFrontmatter.delete(file.path);
            return;
        }

        for (const [key, value] of currentFM.entries()) {
            if (!clinicCache.properties.has(key)) {
                clinicCache.properties.set(key, new Set());
            }
            if (!clinicCache.refs.counts.has(key)) {
                clinicCache.refs.counts.set(key, new Map());
            }
            const countMap = clinicCache.refs.counts.get(key)!;
            const values = Array.isArray(value) ? value.map(v => String(v)) : [String(value)];
            for (const v of values) {
                const count = countMap.get(v) || 0;
                countMap.set(v, count + 1);
                clinicCache.properties.get(key)!.add(v);
            }
        }

        for (const [key, oldValue] of oldFM.entries()) {
            const newValue = currentFM.get(key);
            if (newValue === undefined) {
                FrontmatterClinicRenderer.decrementValueCounts(key, oldValue);
            } else {
                const oldValues = new Set(Array.isArray(oldValue) ? oldValue.map(String) : [String(oldValue)]);
                const newValues = new Set(Array.isArray(newValue) ? newValue.map(String) : [String(newValue)]);
                for (const v of oldValues) {
                    if (!newValues.has(v)) {
                        FrontmatterClinicRenderer.decrementValueCount(key, v);
                    }
                }
            }
        }
        clinicCache.refs.fileFrontmatter.set(file.path, currentFM);
    }

    private static decrementValueCounts(key: string, value: string | string[]) {
        const values = Array.isArray(value) ? value.map(String) : [String(value)];
        for (const v of values) {
            FrontmatterClinicRenderer.decrementValueCount(key, v);
        }
    }

    private static decrementValueCount(key: string, value: string) {
        const countMap = clinicCache.refs.counts.get(key);
        if (!countMap) return;
        const count = countMap.get(value) || 0;
        if (count <= 1) {
            countMap.delete(value);
            const propSet = clinicCache.properties.get(key);
            if (propSet) {
                propSet.delete(value);
                if (propSet.size === 0) {
                    clinicCache.properties.delete(key);
                    clinicCache.refs.counts.delete(key);
                }
            }
        } else {
            countMap.set(value, count - 1);
        }
    }

    static removeFileCache(path: string) {
        const oldFM = clinicCache.refs.fileFrontmatter.get(path);
        if (oldFM) {
            for (const [key, value] of oldFM.entries()) {
                FrontmatterClinicRenderer.decrementValueCounts(key, value);
            }
            clinicCache.refs.fileFrontmatter.delete(path);
        }
        clinicCache.noFrontmatterPaths.delete(path);
    }

    static resetCache() {
        clinicCache.properties.clear();
        clinicCache.noFrontmatterPaths.clear();
        clinicCache.refs.counts.clear();
        clinicCache.refs.fileFrontmatter.clear();
        clinicCache.ready = false;
        clinicCache.buildingPromise = null;
    }

    private updateClinicToolbar(): void {
        if (this.clinicToolbar) {
            this.clinicToolbar.remove();
            this.clinicToolbar = null;
            this.view.hideTooltip(0);
        }

        const selectedInView = this.filteredFiles.filter(f => this.clinicSelectedPaths.has(f.path));
            if (selectedInView.length === 0) return;
            const toolbar = this.container.createDiv({ cls: 'fm-clinic-toolbar' });
            this.clinicToolbar = toolbar;

            const editBtn = toolbar.createEl('button', { cls: 'clickable-icon' });
            if (!Platform.isMobile) {
                this.view.attachTooltip(editBtn, 'Edit frontmatter');
            }
            this.plugin.renderPluginIcon(editBtn, 'list-plus');
            editBtn.addEventListener('click', () => {
                this.openFrontmatterModal(selectedInView);
            });

            // 2. Reset colors
            const resetColorBtn = toolbar.createEl('button', { cls: 'clickable-icon' });
            if (!Platform.isMobile) {
                this.view.attachTooltip(resetColorBtn, 'Reset Colors');
            }
            this.plugin.renderPluginIcon(resetColorBtn, 'palette');
            resetColorBtn.addEventListener('click', () => {
                for (const file of selectedInView) {
                    delete this.plugin.settings.customColors[file.path];
                }
                void this.plugin.saveSettings('tree:structure', { reason: 'frontmatter applied' });
            });

            // 4. Deselect
            const deselectBtn = toolbar.createEl('button', { cls: 'clickable-icon' });
            if (!Platform.isMobile) {
                this.view.attachTooltip(deselectBtn, 'Deselect all');
            }
            this.plugin.renderPluginIcon(deselectBtn, 'x');
            deselectBtn.addEventListener('click', () => {
                this.view.hideTooltip(0);
                this.clinicSelectedPaths.clear();
                this.container.querySelectorAll('.fm-file-item.is-selected').forEach(el => el.classList.remove('is-selected'));
                this.view.rangeSelectionAnchor = null;
                this.updateClinicToolbar();
            });

            toolbar.createSpan({
                cls: 'portals-selection-count',
                text: `${selectedInView.length} selected`,
            });
    }

    static getProperties() {
        // Sorted copy: every dropdown that lists properties reads this, and the
        // cache order is scan order, which looks random in a picker.
        return new Map(
            [...clinicCache.properties.entries()].sort(([a], [b]) => sortStringsNaturally(a, b)),
        );
    }

    static getNoFrontmatterPaths() {
        return clinicCache.noFrontmatterPaths;
    }

    static isCacheReady() {
        return clinicCache.ready;
    }

    constructor(app: App, plugin: PortalsPlugin, container: HTMLElement, view: PortalsView) {
        this.app = app;
        this.plugin = plugin;
        this.container = container;
        this.view = view;
    }

    private isFilePropertyFilter(filter?: Pick<ClinicFilter, 'fileProperty'>): boolean {
        return !!getFilePropertyDefinition(filter?.fileProperty);
    }

    private getFilePropertyFilter(): ClinicFilter | undefined {
        const filters = this.plugin.settings.clinicState.filters;
        return filters.length === 1 && this.isFilePropertyFilter(filters[0]) ? filters[0] : undefined;
    }

    private isFilePropertyMode(): boolean {
        return !!this.getFilePropertyFilter();
    }

    private setFrontmatterFilter(filter: ClinicFilter, property: string): void {
        delete filter.fileProperty;
        delete filter.fileValues;
        filter.property = property;
        filter.value = '';
        void this.plugin.saveData(this.plugin.settings).then(() => this.requestClinicRender('clinic state changed'));
    }

    private setFilePropertyFilter(property: ClinicFilter['fileProperty']): void {
        if (!property) return;
        this.plugin.settings.clinicState.filters = [{ property: '', value: '', fileProperty: property, fileValues: [] }];
        void this.plugin.saveData(this.plugin.settings).then(() => this.requestClinicRender('clinic state changed'));
    }

    private openFilePropertyValueEditor(anchor: HTMLElement): void {
        const filter = this.getFilePropertyFilter();
        if (!filter?.fileProperty) return;
        const property = filter.fileProperty;
        this.activeValuePopover?.destroy();
        this.activeValuePopover = new FilePropertyValuePopover(anchor, {
            property,
            initialText: (filter.fileValues ?? []).join(', '),
            files: this.app.vault.getFiles(),
            width: 'min(200px, calc(100vw - 24px))',
            onApply: (values) => {
                filter.fileValues = values;
                this.activeValuePopover = null;
                void this.plugin.saveData(this.plugin.settings).then(() => this.requestClinicRender('clinic state changed'));
            },
        });
    }

    async render(): Promise<void> {
        const probe = beginRender('panel:clinic', {
            detail: 'frontmatter panel',
            root: this.container,
            scrollSelector: '.portals-split-content',
        });
        try {
            await this.renderInternal();
        } finally {
            endRender(probe);
        }
    }

    private async renderInternal(): Promise<void> {
        this.destroyed = false;

        if (this.clinicToolbar) {
            this.clinicToolbar.remove();
            this.clinicToolbar = null;
        }
        this.activeValuePopover?.destroy();
        this.activeValuePopover = null;
        this.container.empty()
        this.container.addClass('portals-frontmatter-clinic');

        this.activeSearchPopover = null;

        // Lazy-load cache
        if (!FrontmatterClinicRenderer.isCacheReady()) {
            const loadingEl =this.container.createEl('p', { 
                text: 'Scanning frontmatter...', 
                cls: 'fm-noFound-txt' 
            });
            await FrontmatterClinicRenderer.buildCache(this.app);
            if (this.destroyed) return;
            loadingEl.remove();
        }

        // Set accent color from active space
        const rootSpace = this.plugin.settings.spaces.find(s => s.path === '/' && s.type === 'folder');
        const tabColorEnabled = this.plugin.tabColorsDriveSummaries();
        if (tabColorEnabled && rootSpace?.color && rootSpace.color !== 'transparent') {
            this.container.setCssProps({ '--sideportal-accent-color': rootSpace.color });
        } else {
            this.container.setCssProps({ '--sideportal-accent-color': '' });
        }

        const isRightSidebar = this.container.closest('.mod-right-split') !== null;
        const tooltipDir: 'left' | 'right' = isRightSidebar ? 'left' : 'right';
        try {
            this.filterFiles();
            const filePropertyFilter = this.getFilePropertyFilter();
            const filePropertyDefinition = filePropertyFilter
                ? getFilePropertyDefinition(filePropertyFilter.fileProperty)
                : undefined;
            const filePropertyMode = !!filePropertyDefinition;
            const validPaths = new Set(this.filteredFiles.map(f => f.path));
            for (const path of Array.from(this.clinicSelectedPaths)) {
                if (!validPaths.has(path)) {
                    this.clinicSelectedPaths.delete(path);
                }
            }

            const controlDetails = this.container.createEl('details', { cls: 'fm-clinic-controls' });
            controlDetails.open = this.plugin.settings.clinicState.controlsOpen ?? true;

            const controlSummary = controlDetails.createEl('summary', { cls: 'fm-clinic-controls-summary' });
            controlSummary.createSpan({ text: 'Controls' });

            controlDetails.addEventListener('toggle', () => {
                this.plugin.settings.clinicState.controlsOpen = controlDetails.open;
                void this.plugin.saveData(this.plugin.settings);
            });

            const controlsContent = controlDetails.createDiv({ cls: 'fm-clinic-controls-content' });

            // --- SAVED VIEWS ROW ---
            const viewsRow = controlsContent.createDiv({ cls: 'fm-clinic-views-row' });
            const viewSelect = viewsRow.createEl('select', { cls: 'portals-reset-dropD dropdown' });
            viewSelect.createEl('option', { value: '', text: 'custom view' });

            let activeViewName = '';
            const currentFilterStr = JSON.stringify(this.plugin.settings.clinicState.filters);
            
            for (const viewName of Object.keys(this.plugin.settings.clinicState.savedViews)) {
                const opt = viewSelect.createEl('option', { value: viewName, text: viewName });
                const savedView = this.plugin.settings.clinicState.savedViews[viewName];

                if (savedView && JSON.stringify(savedView.filters) === currentFilterStr && savedView.groupBy === this.plugin.settings.clinicState.groupBy) {
                    opt.selected = true;
                    activeViewName = viewName;
                }
            }

            viewSelect.addEventListener('change', () => {
                const viewName = viewSelect.value;
                if (viewName && this.plugin.settings.clinicState.savedViews[viewName]) {
                    const view = this.plugin.settings.clinicState.savedViews[viewName];

                    this.plugin.settings.clinicState.filters = JSON.parse(JSON.stringify(view.filters)) as ClinicFilter[];
                    this.plugin.settings.clinicState.groupBy = view.groupBy;
                    void this.plugin.saveData(this.plugin.settings).then(() => this.requestClinicRender('clinic state changed'));
                }
            });

            if (activeViewName) {
                const deleteViewBtn = viewsRow.createEl('button', { cls: 'clickable-icon fm-view-icon' });
                this.plugin.renderPluginIcon(deleteViewBtn, 'trash');
                if (!Platform.isMobile) {
                    this.view.attachTooltip(deleteViewBtn, 'Delete view', 300, tooltipDir);
                }
                deleteViewBtn.addEventListener('click', () => {
                    delete this.plugin.settings.clinicState.savedViews[activeViewName];
                    this.plugin.settings.clinicState.filters = [{ property: '', value: ''}];
                    this.plugin.settings.clinicState.groupBy = '';
                    void this.plugin.saveData(this.plugin.settings).then(() => this.requestClinicRender('clinic state changed'));
                });
            }

            const saveViewBtn = viewsRow.createEl('button', { cls: 'clickable-icon fm-view-icon' });
            this.plugin.renderPluginIcon(saveViewBtn, 'save');
            if (!Platform.isMobile) {
                this.view.attachTooltip(saveViewBtn, activeViewName ? 'Update view' : 'Save as new view', 300, tooltipDir);
            }
            saveViewBtn.addEventListener('click', () => {
                new SaveViewModal(this.app, activeViewName, (name) => {
                    this.plugin.settings.clinicState.savedViews[name] = {
                        filters: JSON.parse(JSON.stringify(this.plugin.settings.clinicState.filters)) as ClinicFilter[],
                        groupBy: this.plugin.settings.clinicState.groupBy
                    };
                    void this.plugin.saveData(this.plugin.settings).then(() => this.requestClinicRender('clinic state changed'));
                }).open();
            });

            // --- GROUPING ROW ---
            const groupRow = controlsContent.createDiv({ cls: 'fm-clinic-views-row' });

            const groupSelect = groupRow.createEl('select', { cls: 'portals-reset-dropD dropdown' });
            groupSelect.createEl('option', { value: '', text: 'none (flat list)' });

            const groupIcon = groupRow.createSpan({ cls: 'clickable-icon fm-group-icon' });
            this.plugin.renderPluginIcon(groupIcon, 'rows');
            if (!Platform.isMobile) {
                this.view.attachTooltip(groupIcon, 'Group by', 300, tooltipDir);
            }

            const sortIcon = groupRow.createSpan({ cls: 'clickable-icon fm-group-icon' });
            this.plugin.renderPluginIcon(sortIcon, 'caret-circle-up-down');
            if (!Platform.isMobile) {
                this.view.attachTooltip(sortIcon, 'Sort files', 300, tooltipDir);
            }
            this.sortClinicFiles(sortIcon);
            
            const allProps = Array.from(FrontmatterClinicRenderer.getProperties().keys()).sort(sortStringsNaturally);
            const currentGroupBy = filePropertyDefinition?.clinicGroupKey ?? this.plugin.settings.clinicState.groupBy;
            for (const definition of listFilePropertyDefinitions()) {
                if (!definition.clinicGroupKey) continue;
                const opt = groupSelect.createEl('option', {
                    value: definition.clinicGroupKey,
                    text: definition.clinicGroupLabel ?? definition.label.toLowerCase(),
                });
                if (currentGroupBy === definition.clinicGroupKey) opt.selected = true;
            }
            for (const prop of allProps) {
                const opt = groupSelect.createEl('option', { value: prop, text: prop });
                if (currentGroupBy === prop) {
                    opt.selected = true;
                }
            }
            if (filePropertyMode) groupSelect.disabled = true;

            groupSelect.addEventListener('change', () => {
                this.plugin.settings.clinicState.groupBy = groupSelect.value;
                void this.plugin.saveData(this.plugin.settings).then(() => this.requestClinicRender('clinic state changed'));
            });

            // --- FILTER ROWS ---
            const filtersContainer = controlsContent.createDiv({ cls: 'fm-clinic-filters-container' });
            
            this.plugin.settings.clinicState.filters.forEach((filter, index) => {
                const headerRow = filtersContainer.createDiv({ cls: 'fm-clinic-header' });
                
                const fileDefinition = getFilePropertyDefinition(filter.fileProperty);
                const isFile = !!fileDefinition;
                const propBtn = headerRow.createEl('button', { cls: 'portals-reset-btn fm-property-btn' });
                this.plugin.renderPluginIcon(propBtn, 'funnel');
                propBtn.createSpan({ text: fileDefinition ? fileDefinition.label : filter.property || 'Select property', cls: 'fm-btn-text' });

                propBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const menu = new Menu();
                    menu.addItem(item => item.setTitle('Frontmatter').setIsLabel(true));
                    menu.addItem(item => item.setTitle('None').onClick(() => {
                        this.setFrontmatterFilter(filter, '');
                    }));
                    menu.addItem(item => item.setTitle('No frontmatter').onClick(() => {
                        this.setFrontmatterFilter(filter, 'No frontmatter');
                    }));
                    for (const prop of FrontmatterClinicRenderer.getProperties().keys()) {
                        menu.addItem(item => item.setTitle(prop).onClick(() => {
                            this.setFrontmatterFilter(filter, prop);
                        }));
                    }
                    menu.addSeparator();
                    menu.addItem(item => item.setTitle('File property').setIsLabel(true));
                    for (const definition of listFilePropertyDefinitions()) {
                        menu.addItem(item => item.setTitle(definition.label)
                            .setChecked(fileDefinition?.id === definition.id)
                            .onClick(() => {
                                this.setFilePropertyFilter(definition.id);
                            }));
                    }
                    showMenuAt(menu, propBtn);
                });

                // Value Button
                const valueBtn = headerRow.createEl('button', { cls: 'portals-reset-btn fm-value-btn' });
                this.plugin.renderPluginIcon(valueBtn, 'funnel-simple');

                let displayFilterValue = filter.value;
                if (displayFilterValue && displayFilterValue !== '__none__' && /^\d{4}-\d{2}-\d{2}$/.test(displayFilterValue)) {
                    const d = parseLocalDate(displayFilterValue);
                    if (d) displayFilterValue = formatDisplayDate(d, this.plugin.settings.dateDisplayFormat);
                }

                const fileValues = filter.fileValues ?? [];
                const valueLabel = fileDefinition
                    ? fileValues.length > 0 ? formatFilePropertyValues(fileDefinition.id, fileValues) : 'Click to type'
                    : filter.value === ''
                        ? 'All values'
                        : filter.value === '__none__' ? 'None' : displayFilterValue;
                valueBtn.createSpan({ text: valueLabel, cls: 'fm-btn-text' });

                if (filter.property === 'No frontmatter') {
                    valueBtn.disabled = true;
                } else {
                    valueBtn.addEventListener('click', (e) => {
                        e.stopPropagation();
                        if (isFile) {
                            this.openFilePropertyValueEditor(valueBtn);
                            return;
                        }
                        if (!filter.property) return;
                        const menu = new Menu();
                        menu.addItem(item => item.setTitle('All values').onClick(() => {
                            filter.value = '';
                            void this.plugin.saveData(this.plugin.settings).then(() => this.requestClinicRender('clinic state changed'));
                        }));
                        menu.addItem(item => item.setTitle('None').onClick(() => {
                            filter.value = '__none__';
                            void this.plugin.saveData(this.plugin.settings).then(() => this.requestClinicRender('clinic state changed'));
                        }));
                        menu.addSeparator();
                        const values = FrontmatterClinicRenderer.getProperties().get(filter.property) || new Set();
                        for (const val of Array.from(values).sort(sortStringsNaturally)) {
                            let displayVal = val;
                            if (/^\d{4}-\d{2}-\d{2}$/.test(val)) {
                                const d = parseLocalDate(val);
                                if (d) displayVal = formatDisplayDate(d, this.plugin.settings.dateDisplayFormat);
                            }
                            menu.addItem(item => item.setTitle(displayVal).onClick(() => {
                                filter.value = val;
                                void this.plugin.saveData(this.plugin.settings).then(() => this.requestClinicRender('clinic state changed'));
                            }));
                        }
                        showMenuAt(menu, valueBtn);
                    });
                }

                if (!Platform.isMobile) {
                    this.view.attachTooltip(propBtn, 'Right-click: find');
                    this.view.attachTooltip(valueBtn, 'Right-click: find');
                }

                // Right-click Property (SearchPopover)
                propBtn.addEventListener('contextmenu', (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const properties = Array.from(FrontmatterClinicRenderer.getProperties().keys());
                    properties.unshift('No frontmatter');
                    const fileDefinitions = listFilePropertyDefinitions();
                    for (const definition of fileDefinitions) properties.push(definition.label);

                    this.showSearchPopoverForClinic(propBtn, properties, fileDefinition?.label ?? filter.property, (selected) => {
                        const pickedDefinition = fileDefinitions.find(definition => definition.label === selected);
                        if (pickedDefinition) {
                            this.setFilePropertyFilter(pickedDefinition.id);
                        } else {
                            this.setFrontmatterFilter(filter, selected);
                        }
                    });
                });

                // Right-click Value (SearchPopover)
                valueBtn.addEventListener('contextmenu', (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (isFile) {
                        this.openFilePropertyValueEditor(valueBtn);
                        return;
                    }
                    if (!filter.property || filter.property === 'No frontmatter') return;

                    const valuesSet = FrontmatterClinicRenderer.getProperties().get(filter.property) || new Set<string>();
                    const values = ['All values', 'None', ...Array.from(valuesSet).sort(sortStringsNaturally)];

                    this.showSearchPopoverForClinic(valueBtn, values,
                        filter.value === '' ? 'All values' : filter.value === '__none__' ? 'None' : filter.value,
                        (selected) => {
                            switch (selected) {
                                case 'All values': filter.value = ''; break;
                                case 'None': filter.value = '__none__'; break;
                                default: filter.value = selected; break;
                            }
                            void this.plugin.saveData(this.plugin.settings).then(() => this.requestClinicRender('clinic state changed'));
                        }
                    );
                });

                // Remove Filter Button
                if (!isFile && (index > 0 || this.plugin.settings.clinicState.filters.length > 1)) {
                    const removeBtn = headerRow.createEl('button', { cls: 'clickable-icon fm-remove-filter-btn' });
                    this.plugin.renderPluginIcon(removeBtn, 'x');
                    if (!Platform.isMobile) {
                        this.view.attachTooltip(removeBtn, 'Remove filter', 300, tooltipDir);
                    }
                    removeBtn.addEventListener('click', (e) => {
                        e.stopPropagation();
                        this.plugin.settings.clinicState.filters.splice(index, 1);
                        if (this.plugin.settings.clinicState.filters.length === 0) {
                            this.plugin.settings.clinicState.filters.push({ property: '', value: '' });
                        }
                        void this.plugin.saveData(this.plugin.settings).then(() => this.requestClinicRender('clinic state changed'));
                    });
                }
            });

            // Add Filter Button — not available in file-property mode: one
            // file-property filter only, and it cannot mix with frontmatter filters.
            if (!this.isFilePropertyMode()) {
                const addFilterRow = filtersContainer.createEl('div', { cls: 'fm-clinic-add-filter-row' });
                const addFilterBtn = addFilterRow.createEl('button', { cls: 'portals-reset-btn' });
                this.plugin.renderPluginIcon(addFilterBtn, 'plus');
                addFilterBtn.createSpan({ text: 'Add filter', cls: 'fm-btn-text' });
                addFilterBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    this.plugin.settings.clinicState.filters.push({ property: '', value: '' });
                    void this.plugin.saveData(this.plugin.settings).then(() => this.requestClinicRender('clinic state changed'));
                });
            }

            const hasFiles = this.filteredFiles.length > 0;

            if (!this.plugin.settings.hideFilteredCount && hasFiles) {
                const countRow = this.container.createDiv({ cls: 'fm-count-row' });
                countRow.createSpan({ cls: 'fm-file-count', text: `${this.filteredFiles.length} results` });
            }

            // File list container
            const listContainer = this.container.createDiv({ cls: 'fm-clinic-file-list' });
            
            if (!hasFiles) {
                const hasActiveFilters = this.plugin.settings.clinicState.filters.some(f => f.property !== '' || this.isFilePropertyFilter(f));
                const fileNeedsValue = filePropertyMode && filePropertyDefinition
                    && (this.plugin.settings.clinicState.filters[0]?.fileValues?.length ?? 0) === 0;
                const msg = fileNeedsValue && filePropertyDefinition
                    ? `Choose a ${filePropertyDefinition.label.toLowerCase()} value to list files.`
                    : hasActiveFilters
                        ? 'No files match the current filters.'
                        : 'Select a property to filter files.'
                listContainer.createEl('p', { cls: 'fm-noFound-txt', text: msg });
                return;
            }

            const groupBy = filePropertyDefinition?.clinicGroupKey ?? this.plugin.settings.clinicState.groupBy;
            if (!groupBy) {
                for (const file of this.filteredFiles) {
                    this.renderFileItem(file, listContainer);
                }
            } else {
                const groups: Record<string, TFile[]> = {};
                const fileGroupDefinition = groupBy
                    ? listFilePropertyDefinitions().find(definition => definition.clinicGroupKey === groupBy)
                    : undefined;
                
                for (const file of this.filteredFiles) {
                    let groupName = 'None';
                    if (fileGroupDefinition?.clinicGroupValue) {
                        groupName = fileGroupDefinition.clinicGroupValue(file);
                    } else if (!fileGroupDefinition) {
                        const cache = this.app.metadataCache.getFileCache(file);
                        const fm = cache?.frontmatter;
                        const val = getFrontmatterProperty(fm, groupBy);
                        if (val !== undefined && val !== null) {
                            groupName = Array.isArray(val) ? val.join(', ') : String(val);
                            if (/^\d{4}-\d{2}-\d{2}$/.test(groupName)) {
                                const d = parseLocalDate(groupName);
                                if (d) groupName = formatDisplayDate(d, this.plugin.settings.dateDisplayFormat);
                            }
                        }
                    }
                    if (!groups[groupName]) groups[groupName] = [];
                    groups[groupName]?.push(file);
                }
                
                const sortedGroupNames = Object.keys(groups).sort((a, b) => {
                    if (a === 'None') return 1;
                    if (b === 'None') return -1;
                    return sortStringsNaturally(a, b);
                });
                
                for (const groupName of sortedGroupNames) {
                    const groupFiles = groups[groupName];
                    if (!groupFiles) continue;

                    const details = listContainer.createEl('details', { cls : 'fm-clinic-group' });
                    details.open = this.plugin.settings.clinicState.groupStates?.[groupName] ?? true;

                    details.addEventListener('toggle', () => {
                        if (!this.plugin.settings.clinicState.groupStates) {
                            this.plugin.settings.clinicState.groupStates = {};
                        }
                        this.plugin.settings.clinicState.groupStates[groupName] = details.open;
                        void this.plugin.saveData(this.plugin.settings);
                    })

                    const summary = details.createEl('summary', { cls: 'fm-clinic-group-header' });
                    const nameSpan = summary.createSpan({ text: groupName, cls: 'fm-clinic-group-name' });
                    if (!Platform.isMobile) {
                        this.view.attachTooltip(nameSpan, groupName, 300, tooltipDir);
                    }
                    summary.createSpan({ text: `${groupFiles.length}`, cls: 'fm-file-count' });
                    const groupContent = details.createDiv({ cls: 'fm-clinic-group-content' });

                    for (const file of groupFiles) {
                        this.renderFileItem(file, groupContent);
                    }
                }
            }
            
            this.updateClinicToolbar();
            if (this.destroyed) return;

            if (!this.frontmatterChangedRef) {
                this.frontmatterChangedRef = this.app.metadataCache.on('changed', (file) => {
                    if (file instanceof TFile && file.extension === 'md') {
                        if (this.plugin.settings.activeSplitTab === 'properties' || this.plugin.settings.alternateActiveTab === 'properties') {
                            void this.scheduleClinicRefresh();
                        }
                    }
                });
            }
            if (!this._escapeHandler) {
                this._escapeHandler = (e: KeyboardEvent) => {
                    if (e.key !== 'Escape') return;
                    if (this.clinicSelectedPaths.size === 0) return;
                    const activeEl = activeDocument.activeElement;
                    if (activeEl instanceof HTMLElement &&
                        activeEl.closest('.modal-container, .modal, .prompt')
                    ) return;
                    e.preventDefault();
                    e.stopPropagation();
                    this.clinicSelectedPaths.clear();
                    this.container.querySelectorAll('.fm-file-item.is-selected').forEach(el => el.classList.remove('is-selected'));
                    this.view.rangeSelectionAnchor = null;
                    this.updateClinicToolbar();
                };
                activeDocument.addEventListener('keydown', this._escapeHandler);
            }
        } catch (err) {
            console.error('[Clinic] render() CRASHED:', err);
        }
    }

    private renderFileItem(file: TFile, container: HTMLElement) {
        const fileRow = container.createDiv({ cls: 'file-item fm-file-item' });
        fileRow.dataset.path = file.path;

        if (this.clinicSelectedPaths.has(file.path)) {
            fileRow.addClass('is-selected');
        }
        this.view.addHoverPreview(fileRow, file.path);

        const nameSpan = fileRow.createSpan({ text: file.basename, cls: 'fm-file-name' });

        const savedColor = this.plugin.settings.customColors[file.path];
        if (savedColor) {
            fileRow.classList.add('has-file-color');
            fileRow.setCssProps({ '--file-color': savedColor });
            const icon = fileRow.querySelector('.file-icon i');
            if (icon) icon.addClass('has-file-color');
        }

        // Display current value(s) for selected property. File-property mode
        // groups by file metadata, so it has no frontmatter badge to show.
        const filePropertyMode = this.isFilePropertyMode();
        let badgeProperty = filePropertyMode ? '' : this.plugin.settings.clinicState.filters[0]?.property;
        if (!badgeProperty && !filePropertyMode && this.plugin.settings.clinicState.groupBy) {
            badgeProperty = this.plugin.settings.clinicState.groupBy;
        }

        if (badgeProperty && badgeProperty !== 'No frontmatter') {
            const cache = this.app.metadataCache.getFileCache(file);
            const frontmatter = cache?.frontmatter;
            let displayValue = '';
            if (frontmatter && frontmatter[badgeProperty] !== undefined) {
                const val = getFrontmatterProperty(frontmatter, badgeProperty);
                displayValue = Array.isArray(val) ? val.join(', ') : String(val);

                if (/^\d{4}-\d{2}-\d{2}$/.test(displayValue)) {
                    const d = parseLocalDate(displayValue);
                    if (d) displayValue = formatDisplayDate(d, this.plugin.settings.dateDisplayFormat);
                }
            } else {
                displayValue = 'none';
            }
            
            if (this.plugin.settings.showCurrentPropertyValue) {
                const valueSpan = fileRow.createSpan({ text: displayValue, cls: 'fm-current-value clickable' });
                const isRightSidebar = this.container.closest('.mod-right-split') !== null;
                const tooltipDir: 'left' | 'right' = isRightSidebar ? 'left' : 'right';
                if (!Platform.isMobile) {
                    this.view.attachTooltip(valueSpan, `Edit value`, 300, tooltipDir)
                }
                
                valueSpan.addEventListener('click', (e) => {
                    e.preventDefault();
                    e.stopPropagation(); 

                    const vaultFrontmatters = this.app.vault.getMarkdownFiles()
                        .map(vaultFile => this.app.metadataCache.getFileCache(vaultFile)?.frontmatter as Record<string, unknown> | undefined);
                    const typedValues = collectTypedPropertyValues(
                        badgeProperty,
                        vaultFrontmatters,
                        this.plugin.settings.dateDisplayFormat,
                    );
                    const propertyType = inferPropertyType(badgeProperty, vaultFrontmatters);
                    const displayValues = Array.from(typedValues.keys()).sort(sortStringsNaturally);

                    if (!displayValues.includes('none')) {
                        displayValues.unshift('none');
                    }

                    this.showSearchPopoverForClinic(valueSpan, displayValues, displayValue, (selected) => {
                        const selectedRaw = selected === 'none' ? 'none' : typedValues.get(selected);
                        const newValue = selectedRaw === undefined ? selected : selectedRaw;
                        void (async () => {
                            await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
                                if (selected === 'none') {
                                    delete fm[badgeProperty];
                                } else if (propertyType === 'list' && !Array.isArray(newValue)) {
                                    fm[badgeProperty] = [newValue];
                                } else {
                                    fm[badgeProperty] = newValue;
                                }
                            });
                        })();
                    });
                });
            }
        }
        this.attachClinicSwipe(fileRow, file.path);

        fileRow.addEventListener('click', (e: MouseEvent) => {
            if (e.altKey) {
                e.preventDefault();
                e.stopPropagation();
                const key = file.path;
                if (e.shiftKey && this.view.rangeSelectionAnchor) {
                    const list = this.container.querySelector('.fm-clinic-file-list') as HTMLElement;
                    if (list) {
                        const elements = Array.from(list.querySelectorAll<HTMLElement>('[data-path]'));
                        const orderedKeys = elements.map(el => el.dataset.path!);
                        const anchorIdx = orderedKeys.indexOf(this.view.rangeSelectionAnchor);
                        const targetIdx = orderedKeys.indexOf(key);
                        if (anchorIdx !== -1 && targetIdx !== -1) {
                            const [from, to] = [Math.min(anchorIdx, targetIdx), Math.max(anchorIdx, targetIdx)];
                            this.clinicSelectedPaths.clear();
                            list.querySelectorAll('.is-selected').forEach(el => el.classList.remove('is-selected'));
                            for (let i = from; i<= to; i++) {
                                const rangeKey = orderedKeys[i]!;
                                this.clinicSelectedPaths.add(rangeKey);
                                const el = elements[i];
                                if (el) el.classList.add('is-selected');
                            }
                        }
                    }
                } else {
                    if (this.clinicSelectedPaths.has(key)) {
                        this.clinicSelectedPaths.delete(key);
                        fileRow.removeClass('is-selected');
                        if (this.view.rangeSelectionAnchor === key) {
                            this.view.rangeSelectionAnchor = null;
                        }
                    } else {
                        this.clinicSelectedPaths.add(key);
                        fileRow.addClass('is-selected');
                        this.view.rangeSelectionAnchor = key;
                    }
                }
                this.updateClinicToolbar();
            } else if (e.metaKey || e.ctrlKey) {
                e.preventDefault();
                void this.app.workspace.getLeaf('tab').openFile(file);
            } else if (e.shiftKey) {
                e.preventDefault();
                void this.app.workspace.getLeaf('split').openFile(file);
            } else {
                void this.app.workspace.getLeaf().openFile(file);
            }
        });

        fileRow.addEventListener('contextmenu', (e: MouseEvent) => {
            e.stopPropagation();
            e.preventDefault();
            ContextMenuFactory.showFileMenu(this.view, file, nameSpan, e);
        });

        fileRow.addEventListener('mouseup', (e: MouseEvent) => {
            if (e.button === 1) {
                e.preventDefault();
                e.stopPropagation();
                this.view.openFileInNewTab(file);
            }
        });
        this.updateClinicToolbar();
    }

    private sortClinicFiles(target: HTMLElement) {
        target.addEventListener('click', (e) => {
            e.stopPropagation();
            const menu = new Menu();
            const state = this.plugin.settings.clinicState;
            const setSort = (by: 'name' | 'created' | 'modified', order: 'asc' | 'desc') => {
                state.clinicSortBy = by;
                state.clinicSortorder = order;
                void this.plugin.saveData(this.plugin.settings).then(() => this.requestClinicRender('clinic state changed'));
            };

            menu.addItem(item => item
                .setTitle('Name ascending')
                .setChecked(state.clinicSortBy === 'name' && state.clinicSortorder === 'asc')
                .onClick(() => setSort('name', 'asc')));
            menu.addItem(item => item
                .setTitle('Name descending')
                .setChecked(state.clinicSortBy === 'name' && state.clinicSortorder === 'desc')
                .onClick(() => setSort('name', 'desc')));
            menu.addSeparator();
            menu.addItem(item => item
                .setTitle('Created (oldest first)')
                .setChecked(state.clinicSortBy === 'created' && state.clinicSortorder === 'asc')
                .onClick(() => setSort('created', 'asc')));
            menu.addItem(item => item
                .setTitle('Created (newest first)')
                .setChecked(state.clinicSortBy === 'created' && state.clinicSortorder === 'desc')
                .onClick(() => setSort('created', 'desc')));
            menu.addSeparator();
            menu.addItem(item => item
                .setTitle('Modified (oldest first)')
                .setChecked(state.clinicSortBy === 'modified' && state.clinicSortorder === 'asc')
                .onClick(() => setSort('modified', 'asc')));
            menu.addItem(item => item
                .setTitle('Modified (newest first)')
                .setChecked(state.clinicSortBy === 'modified' && state.clinicSortorder === 'desc')
                .onClick(() => setSort('modified', 'desc')));
            showMenuAt(menu, target);
            
        });
    }

    private sortForFilter() {
        const { clinicSortBy, clinicSortorder } = this.plugin.settings.clinicState;
        this.filteredFiles = sortFilesBySetting(
            this.filteredFiles,
            this.plugin.settings,
            clinicSortBy,
            clinicSortorder
        );
    }

    private filterFiles() {
        const files = this.app.vault.getMarkdownFiles();
        const filters = this.plugin.settings.clinicState.filters;

        // file-property mode: no value defined means nothing to list yet;
        // values filter files and grouping splits the result by the property.
        const filePropertyFilter = this.getFilePropertyFilter();
        const filePropertyDefinition = filePropertyFilter
            ? getFilePropertyDefinition(filePropertyFilter.fileProperty)
            : undefined;
        if (filePropertyFilter && filePropertyDefinition) {
            const values = filePropertyFilter.fileValues ?? [];
            this.filteredFiles = values.length === 0
                ? []
                : this.app.vault.getFiles().filter(file => filePropertyDefinition.matches(file, values));
            this.sortForFilter();
            return;
        }

        // special case: no frontmatter 
        if (filters.length === 1 && filters[0]?.property === 'No frontmatter') {
            this.filteredFiles = files.filter(file => FrontmatterClinicRenderer.getNoFrontmatterPaths().has(file.path));
            this.sortForFilter();
            return;
        }
        
        this.filteredFiles = files.filter(file => {
            const cache = this.app.metadataCache.getFileCache(file);
            const frontmatter = cache?.frontmatter;
            
            for (const filter of filters) {
                if (!filter.property) continue;
                const propValue = getFrontmatterProperty(frontmatter, filter.property);
            
                if (filter.value === '') {
                    // All values for this property
                    if (propValue === undefined || propValue === null || propValue === '' || (Array.isArray(propValue) && propValue.length === 0)) return false;
                } else if (filter.value === '__none__') {
                    // "None" for this property
                    const isNone = propValue === undefined || propValue === null || propValue === '' || (Array.isArray(propValue) && propValue.length === 0);
                    if (!isNone) return false;
                } else {
                    if (propValue === undefined) return false;
                    if (Array.isArray(propValue)) {
                        if (!propValue.map(v => String(v)).includes(filter.value)) return false;
                    } else {
                        if (String(propValue) !== filter.value) return false;
                    }
                }
            }
            return true;
        });
        this.sortForFilter();
    }

    private attachClinicSwipe(el: HTMLElement, filePath: string) {
        let touchStartPos: { x: number; y: number } | null = null;
        let isSwiping = false;

        el.addEventListener('touchstart', (e: TouchEvent) => {
            const touch = e.touches[0];
            if (touch) {
                touchStartPos = { x: touch.clientX, y: touch.clientY };
                isSwiping = false;
            }
        }, { passive: true });

        el.addEventListener('touchmove', (e: TouchEvent) => {
            if (!touchStartPos) return;
            const touch = e.touches[0];
            if (!touch) return;
            const deltaX = touch.clientX - touchStartPos.x;
            const deltaY = touch.clientY - touchStartPos.y;
            if (!isSwiping && Math.abs(deltaX) > 10 && Math.abs(deltaY) < 20) {
                isSwiping = true;
                el.addClass('swipe-active');
            }
        }, { passive: true });

        el.addEventListener('touchend', (e: TouchEvent) => {
            if (!touchStartPos) {
                if (isSwiping) el.removeClass('swipe-active');
                touchStartPos = null; isSwiping = false; 
                return;
            }
            const changedTouch = e.changedTouches[0];
            if (changedTouch && isSwiping) {
                const deltaX = changedTouch.clientX - touchStartPos.x;
                const deltaY = changedTouch.clientY - touchStartPos.y;
                if (deltaX > 30 && Math.abs(deltaY) < 30) {
                    if(this.clinicSelectedPaths.has(filePath)) {
                        this.clinicSelectedPaths.delete(filePath);
                        el.removeClass('is-selected');
                    } else {
                        this.clinicSelectedPaths.add(filePath);
                        el.addClass('is-selected');
                    }
                    this.updateClinicToolbar();
                }
            }
            if (isSwiping) el.removeClass('swipe-active');
            touchStartPos = null; isSwiping = false;
        });
        el.addEventListener('touchcancel', () => {
            if (isSwiping) el.removeClass('swipe-active');
            touchStartPos = null; isSwiping = false;
        });
    }

    public destroy() {
        this.destroyed = true;
        this.clinicSelectedPaths.clear();
        if (this.clinicToolbar) {
            this.clinicToolbar.remove();
            this.clinicToolbar = null;
        }
        this.activeSearchPopover?.destroy();
        this.activeValuePopover?.destroy();
        this.activeValuePopover = null;

        if (this.frontmatterChangedRef) {
            this.app.metadataCache.offref(this.frontmatterChangedRef);
            this.frontmatterChangedRef = null;
        }
        if (this._escapeHandler) {
            activeDocument.removeEventListener('keydown', this._escapeHandler);
            this._escapeHandler = null;
        }
    }
}
