import type { SpaceConfig, PortalStack, AppearanceRule, ClinicFilter } from '../types';
import type { SpacesSettings } from '../settings';

function isPlainObject(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function cloneValue<T>(value: T): T {
    if (Array.isArray(value)) {
        const items: unknown[] = value;
        return items.map((item: unknown): unknown => cloneValue(item)) as unknown as T;
    }
    if (isPlainObject(value)) {
        const out: Record<string, unknown> = {};
        for (const [key, item] of Object.entries(value)) out[key] = cloneValue(item);
        return out as T;
    }
    return value;
}

function stringArray(value: unknown, fallback: string[]): string[] {
    if (!Array.isArray(value)) return cloneValue(fallback);
    return value.filter((item): item is string => typeof item === 'string');
}

function stringRecord(value: unknown, fallback: Record<string, string>): Record<string, string> {
    if (!isPlainObject(value)) return cloneValue(fallback);
    const out: Record<string, string> = {};
    for (const [key, item] of Object.entries(value)) {
        if (typeof item === 'string') out[key] = item;
    }
    return out;
}

function booleanRecord(value: unknown, fallback: Record<string, boolean>): Record<string, boolean> {
    if (!isPlainObject(value)) return cloneValue(fallback);
    const out: Record<string, boolean> = {};
    for (const [key, item] of Object.entries(value)) {
        if (typeof item === 'boolean') out[key] = item;
    }
    return out;
}

function numberRecord(value: unknown, fallback: Record<string, number>): Record<string, number> {
    if (!isPlainObject(value)) return cloneValue(fallback);
    const out: Record<string, number> = {};
    for (const [key, item] of Object.entries(value)) {
        if (typeof item === 'number' && Number.isFinite(item)) out[key] = item;
    }
    return out;
}

function stringArrayRecord(value: unknown, fallback: Record<string, string[]>): Record<string, string[]> {
    if (!isPlainObject(value)) return cloneValue(fallback);
    const out: Record<string, string[]> = {};
    for (const [key, item] of Object.entries(value)) {
        if (Array.isArray(item)) out[key] = item.filter((entry): entry is string => typeof entry === 'string');
    }
    return out;
}

function foldRecord(value: unknown, fallback: Record<string, Record<string, boolean>>): Record<string, Record<string, boolean>> {
    if (!isPlainObject(value)) return cloneValue(fallback);
    const out: Record<string, Record<string, boolean>> = {};
    for (const [key, item] of Object.entries(value)) {
        if (isPlainObject(item)) out[key] = booleanRecord(item, {});
    }
    return out;
}

function spaceRef(value: unknown): { path: string; type: 'folder' | 'tag' } | null {
    if (!isPlainObject(value) || typeof value.path !== 'string' || !value.path) return null;
    if (value.type !== 'folder' && value.type !== 'tag') return null;
    return { path: value.path, type: value.type };
}

const SIDE_TAB_IDS = new Set(['recent', 'context-notes', 'bookmarks', 'journal', 'hidden', 'properties', 'trash', 'reminders']);
const ENUMS: Record<string, readonly string[]> = {
    filePaneColorStyle: ['gradient', 'solid', 'none'],
    sortBy: ['name', 'created', 'modified'],
    sortOrder: ['asc', 'desc'],
    tabNameDisplay: ['none', 'activeOnly', 'all'],
    treeStyle: ['default', 'minimal', 'boxed', 'portals', 'shades', 'hues'],
    journalDateFormat: ['DD-MM-YYYY', 'MM-DD-YYYY', 'YYYY-MM-DD'],
    journalQuoteIndicator: ['quotes', 'warnings', 'all', 'none'],
    contextNoteHighlightStyle: ['icon', 'underline', 'none'],
    contextNoteFollowActive: ['off', 'on-status', 'on-noStatus'],
    showStackCount: ['always', 'collapsed', 'never'],
    quickAddIcon: ['off', 'on', 'desktop-only'],
    tabIconPosition: ['left', 'right'],
    stackIconPosition: ['left', 'right'],
    sectionCriterion: ['extension', 'property'],
    journalDefaultCurrentMode: ['random', 'marked', 'onThisDay'],
    iconLibrary: ['phosphor', 'lucide'],
    reminderOrder: ['overdue-first', 'future-first'],
    reminderTreeIndicator: ['off', 'simple', 'dynamic'],
    reminderStartupNotification: ['none', 'notice', 'modal'],
    dateDisplayFormat: ['YYYY-MM-DD', 'DD-MM-YYYY', 'MM-DD-YYYY'],
    showTaskProgress: ['off', 'number', 'ring', 'bar'],
};

const enumValue = (key: string, value: unknown, fallback: string): string => {
    if (typeof value !== 'string') return fallback;
    const allowed = ENUMS[key];
    if (allowed && !allowed.includes(value)) return fallback;
    return value;
};

function normalizeSpace(value: unknown): SpaceConfig | null {
    if (!isPlainObject(value) || typeof value.path !== 'string' || !value.path) return null;
    if (value.type !== 'folder' && value.type !== 'tag') return null;
    const type = value.type;
    const space: SpaceConfig = {
        path: value.path,
        type,
        icon: typeof value.icon === 'string' ? value.icon : (type === 'folder' ? 'folder-simple' : 'tag'),
        color: typeof value.color === 'string' ? value.color : 'transparent',
    };
    if (Array.isArray(value.groupTags)) {
        space.groupTags = value.groupTags.filter((tag): tag is string => typeof tag === 'string');
    }
    if (typeof value.displayName === 'string') space.displayName = value.displayName;
    if (typeof value.stackId === 'string') space.stackId = value.stackId;
    if (typeof value.quickTabNumber === 'number' && Number.isInteger(value.quickTabNumber)
        && value.quickTabNumber >= 1 && value.quickTabNumber <= 10) {
        space.quickTabNumber = value.quickTabNumber;
    }
    return space;
}

function normalizePortalStack(value: unknown, fallback: PortalStack): PortalStack | null {
    if (!isPlainObject(value) || typeof value.id !== 'string' || !value.id || typeof value.name !== 'string') return null;
    return {
        id: value.id,
        name: value.name,
        icon: typeof value.icon === 'string' ? value.icon : undefined,
        color: typeof value.color === 'string' ? value.color : fallback.color,
        collapsed: typeof value.collapsed === 'boolean' ? value.collapsed : fallback.collapsed,
        order: typeof value.order === 'number' && Number.isFinite(value.order) ? value.order : undefined,
    };
}

function normalizeClinicFilter(value: unknown): ClinicFilter | null {
    if (!isPlainObject(value) || typeof value.property !== 'string') return null;
    const filter: ClinicFilter = {
        property: value.property,
        value: typeof value.value === 'string' ? value.value : '',
    };
    if (value.fileProperty === 'extension') filter.fileProperty = 'extension';
    if (Array.isArray(value.fileValues)) {
        filter.fileValues = value.fileValues.filter((entry): entry is string => typeof entry === 'string');
    }
    return filter;
}

function normalizeAppearanceRule(value: unknown): AppearanceRule | null {
    if (!isPlainObject(value) || typeof value.property !== 'string' || typeof value.id !== 'string' || !value.id) return null;
    const rule: AppearanceRule = {
        id: value.id,
        property: value.property,
        value: typeof value.value === 'string' ? value.value : '',
        icon: typeof value.icon === 'string' ? value.icon : 'file',
        color: typeof value.color === 'string' ? value.color : 'transparent',
    };
    if (value.fileProperty === 'extension') rule.fileProperty = 'extension';
    if (Array.isArray(value.fileValues)) {
        rule.fileValues = value.fileValues.filter((entry): entry is string => typeof entry === 'string');
    }
    return rule;
}

function normalizeClinicState(value: unknown, fallback: SpacesSettings['clinicState']): SpacesSettings['clinicState'] {
    const raw = isPlainObject(value) ? value : {};
    let filters: ClinicFilter[];
    if (!('filters' in raw) && ('selectedProperty' in raw || 'selectedValue' in raw)) {
        // Legacy single-property Clinic shape.
        const property = typeof raw.selectedProperty === 'string' ? raw.selectedProperty : '';
        filters = property ? [{ property, value: typeof raw.selectedValue === 'string' ? raw.selectedValue : '' }] : [];
    } else {
        filters = Array.isArray(raw.filters)
            ? raw.filters.map(normalizeClinicFilter).filter((item): item is ClinicFilter => item !== null)
            : cloneValue(fallback.filters);
    }
    const savedViews: SpacesSettings['clinicState']['savedViews'] = {};
    if (isPlainObject(raw.savedViews)) {
        for (const [name, view] of Object.entries(raw.savedViews)) {
            if (!isPlainObject(view)) continue;
            const viewFilters = Array.isArray(view.filters)
                ? view.filters.map(normalizeClinicFilter).filter((item): item is ClinicFilter => item !== null)
                : [];
            savedViews[name] = {
                filters: viewFilters,
                groupBy: typeof view.groupBy === 'string' ? view.groupBy : '',
            };
        }
    }
    return {
        filters,
        clinicSortBy: enumValue('sortBy', raw.clinicSortBy, fallback.clinicSortBy) as SpacesSettings['clinicState']['clinicSortBy'],
        clinicSortorder: enumValue('sortOrder', raw.clinicSortorder, fallback.clinicSortorder) as SpacesSettings['clinicState']['clinicSortorder'],
        savedViews,
        groupBy: typeof raw.groupBy === 'string' ? raw.groupBy : fallback.groupBy,
        controlsOpen: typeof raw.controlsOpen === 'boolean' ? raw.controlsOpen : fallback.controlsOpen,
        groupStates: booleanRecord(raw.groupStates, fallback.groupStates),
    };
}

/**
 * Validates and deep-fills persisted/imported settings against the defaults.
 * Nested defaults are cloned (never shared), unknown keys are dropped, and
 * wrong-typed values fall back to the default instead of crashing a renderer.
 */
export function normalizeSettings<T extends object>(raw: unknown, defaults: T): T {
    const defaultsRecord = defaults as unknown as Record<string, unknown>;
    const input = isPlainObject(raw) ? raw : {};
    const result = cloneValue(defaultsRecord);

    for (const key of Object.keys(defaultsRecord)) {
        if (!(key in input)) continue;
        const value = input[key];
        const fallback = defaultsRecord[key];
        let normalized: unknown;

        switch (key) {
            case 'spaces':
                normalized = Array.isArray(value)
                    ? value.map(normalizeSpace).filter((space): space is SpaceConfig => space !== null)
                    : cloneValue((defaultsRecord.spaces as SpaceConfig[]));
                break;
            case 'portalStacks':
                normalized = Array.isArray(value)
                    ? value.map(item => normalizePortalStack(item, (defaultsRecord.portalStacks as PortalStack[])[0] ?? {
                        id: '', name: '', color: 'transparent', collapsed: false,
                    })).filter((stack): stack is PortalStack => stack !== null)
                    : cloneValue((defaultsRecord.portalStacks as PortalStack[]));
                break;
            case 'appearanceRules':
                normalized = Array.isArray(value)
                    ? value.map(normalizeAppearanceRule).filter((rule): rule is AppearanceRule => rule !== null)
                    : cloneValue((defaultsRecord.appearanceRules as AppearanceRule[]));
                break;
            case 'selectedSpace':
            case 'previousSelectedSpace':
                normalized = value === null ? null : spaceRef(value);
                break;
            case 'clinicState':
                normalized = normalizeClinicState(value, (defaultsRecord.clinicState as SpacesSettings['clinicState']));
                break;
            case 'splitViewTabs':
            case 'alternateSideTabs':
                normalized = Array.isArray(value)
                    ? [...new Set(stringArray(value, []).filter(id => SIDE_TAB_IDS.has(id)))]
                    : cloneValue(defaultsRecord[key] as never);
                break;
            case 'activeSplitTab': {
                const tab = typeof value === 'string' && SIDE_TAB_IDS.has(value) ? value : defaultsRecord[key] as never;
                normalized = tab;
                break;
            }
            case 'alternateActiveTab': {
                const tab = typeof value === 'string' && (value === '' || SIDE_TAB_IDS.has(value))
                    ? value
                    : defaultsRecord[key] as never;
                normalized = tab;
                break;
            }
            case 'userPalette': {
                const palette = stringArray(value, (defaultsRecord.userPalette as string[] | undefined) ?? []);
                normalized = palette.length > 0 ? palette : cloneValue((defaultsRecord.userPalette as string[] | undefined) ?? []);
                break;
            }
            case 'iconFavorites':
                normalized = Array.isArray(value)
                    ? value.filter((item): item is { name: string; library: 'phosphor' | 'lucide' | 'emoji' } =>
                        isPlainObject(item) && typeof item.name === 'string'
                        && (item.library === 'phosphor' || item.library === 'lucide' || item.library === 'emoji'))
                        .map(item => ({ name: item.name, library: item.library }))
                    : cloneValue((defaultsRecord.iconFavorites as SpacesSettings['iconFavorites']));
                break;
            case 'recentFilesList':
            case 'openFolders':
            case 'markedJournalNotes':
            case 'tabBarOrder':
                normalized = stringArray(value, defaultsRecord[key] as never);
                break;
            case 'expandedGroups':
            case 'expandedTagHierarchy':
                normalized = stringArrayRecord(value, defaultsRecord[key] as never);
                break;
            case 'customIcons':
            case 'customColors':
            case 'tagColors':
                normalized = stringRecord(value, defaultsRecord[key] as never);
                break;
            case 'hiddenItems':
            case 'previewExcludedFiles':
            case 'sectionFoldDefaults':
                normalized = booleanRecord(value, defaultsRecord[key] as never);
                break;
            case 'reminderSectionStates':
                normalized = { ...cloneValue((defaultsRecord.reminderSectionStates as Record<string, boolean>)), ...booleanRecord(value, {}) };
                break;
            case 'customTreeOrder':
                normalized = numberRecord(value, (defaultsRecord.customTreeOrder as Record<string, number>));
                break;
            case 'sectionOrders':
                normalized = stringArrayRecord(value, (defaultsRecord.sectionOrders as Record<string, string[]>));
                break;
            case 'sectionManualFolds':
                normalized = foldRecord(value, (defaultsRecord.sectionManualFolds as Record<string, Record<string, boolean>>));
                break;
            case 'spaceSectionPrefs': {
                const prefs: SpacesSettings['spaceSectionPrefs'] = {};
                if (isPlainObject(value)) {
                    for (const [name, entry] of Object.entries(value)) {
                        if (!isPlainObject(entry)) continue;
                        const normalizedEntry: { criterion?: 'extension' | 'property'; propertyName?: string } = {};
                        if (entry.criterion === 'extension' || entry.criterion === 'property') normalizedEntry.criterion = entry.criterion;
                        if (typeof entry.propertyName === 'string') normalizedEntry.propertyName = entry.propertyName;
                        prefs[name] = normalizedEntry;
                    }
                }
                normalized = prefs;
                break;
            }
            default: {
                if (Array.isArray(fallback)) normalized = stringArray(value, fallback as string[]);
                else if (typeof fallback === 'string') normalized = enumValue(key, value, fallback);
                else if (typeof fallback === 'boolean') normalized = typeof value === 'boolean' ? value : fallback;
                else if (typeof fallback === 'number') normalized = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
                else if (isPlainObject(fallback)) normalized = isPlainObject(value) ? cloneValue(value) : cloneValue(fallback);
                else normalized = fallback;
                break;
            }
        }
        result[key] = normalized;
    }

    return result as T;
}
