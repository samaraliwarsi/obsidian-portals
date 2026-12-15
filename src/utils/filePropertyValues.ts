import type { AppearanceRule, FilePropertyId } from '../types';

export interface ParsedExtensionList {
    values: string[];
    unknown: string[];
    error: string | null;
}

/** The subset of TFile the file-property layer is allowed to read. Keep it
 * structural so parser/matcher tests stay dependency-free. */
export interface FileLike {
    extension: string;
    path?: string;
    basename?: string;
    name?: string;
    stat?: { size?: number; ctime?: number; mtime?: number };
}

export type ParsedFilePropertyValues = ParsedExtensionList;

export interface FilePropertyDefinition {
    id: FilePropertyId;
    /** Shown in Appearance/Clinic menus and on target buttons. */
    label: string;
    /** Textbox placeholder for list-based properties. */
    placeholder: string;
    /** Default hint when the input is valid and all values are known. */
    hint: string;
    /** Optional default popover width; surfaces can override (Clinic is compact). */
    width?: string;
    parse(input: string, files: readonly FileLike[]): ParsedFilePropertyValues;
    matches(file: FileLike, values: readonly string[]): boolean;
    formatValues(values: readonly string[]): string;
    /** Optional warning line after a valid parse with unknown values. */
    describeUnknown?(unknown: readonly string[]): string | null;
    /** Optional extra validation for "complete rule" checks. */
    isComplete?(values: readonly string[]): boolean;
    /** Clinic grouping: stable key stored in clinicState.groupBy. */
    clinicGroupKey?: string;
    clinicGroupLabel?: string;
    clinicGroupValue?(file: FileLike): string;
}

/** Lower-case, trim, drop braces and leading dots, split on commas/whitespace. */
export function splitExtensionList(input: string): string[] {
    const seen = new Set<string>();
    const values: string[] = [];
    for (const part of input.replace(/[{}]/g, ' ').toLowerCase().split(/[,\s]+/)) {
        const value = part.trim().replace(/^\.+/, '');
        if (!value || seen.has(value)) continue;
        seen.add(value);
        values.push(value);
    }
    return values;
}

/**
 * Parse the extension textbox. Unknown extensions are a warning, not an error:
 * the vault may not contain one yet, and a valid extension can be declared in
 * advance. Syntax errors block the rule.
 */
export function parseExtensionList(input: string, knownExtensions?: ReadonlySet<string>): ParsedExtensionList {
    const values = splitExtensionList(input);
    if (values.length === 0) {
        return { values: [], unknown: [], error: 'Enter at least one extension, for example md, pdf.' };
    }
    for (const value of values) {
        if (!/^[a-z0-9][a-z0-9+_-]*$/.test(value)) {
            return { values: [], unknown: [], error: 'Not a valid extension: ' + value };
        }
    }
    const unknown = knownExtensions
        ? values.filter(value => !knownExtensions.has(value))
        : [];
    return { values, unknown, error: null };
}

/** Extensions currently present in the vault, lower-case and without the dot. */
export function collectVaultExtensions(files: readonly { extension: string }[]): Set<string> {
    const extensions = new Set<string>();
    for (const file of files) {
        const extension = file.extension.toLowerCase();
        if (extension) extensions.add(extension);
    }
    return extensions;
}

/** Case-insensitive extension match against a parsed value list. */
export function matchesExtension(extension: string, values: readonly string[]): boolean {
    const target = extension.toLowerCase();
    return values.some(value => value.toLowerCase() === target);
}

function truncateMiddle(value: string, max = 24): string {
    if (value.length <= max) return value;
    const tail = Math.floor((max - 1) / 2);
    const head = max - 1 - tail;
    return value.slice(0, head) + '…' + value.slice(-tail);
}

// Registry of supported file properties. Add a new id to FilePropertyId, then
// add its definition here; surfaces read labels, parsing, matching and formatting
// from this table instead of branching on property names.
export const FILE_PROPERTIES: Record<FilePropertyId, FilePropertyDefinition> = {
    extension: {
        id: 'extension',
        label: 'Extension',
        placeholder: 'md, pdf',
        hint: 'Extensions, comma separated. Enter to apply.',
        parse: (input, files) => parseExtensionList(input, collectVaultExtensions(files)),
        matches: (file, values) => matchesExtension(file.extension, values),
        formatValues: values => values.join(', '),
        describeUnknown: unknown => {
            const shown = unknown.slice(0, 3).map(value => truncateMiddle(value));
            const extra = unknown.length - shown.length;
            const unknownText = shown.join(', ') + (extra > 0 ? ' +' + extra + ' more' : '');
            return 'Not in this vault yet: ' + unknownText + '. Enter to apply anyway.';
        },
        clinicGroupKey: '__extension__',
        clinicGroupLabel: 'extension',
        clinicGroupValue: file => file.extension || 'None',
    },
};

export function getFilePropertyDefinition(id: string | undefined | null): FilePropertyDefinition | undefined {
    if (!id) return undefined;
    return FILE_PROPERTIES[id as FilePropertyId];
}

export function listFilePropertyDefinitions(): FilePropertyDefinition[] {
    return Object.values(FILE_PROPERTIES);
}

export function matchFileProperty(fileProperty: FilePropertyId, file: FileLike, values: readonly string[]): boolean {
    const definition = getFilePropertyDefinition(fileProperty);
    return definition ? definition.matches(file, values) : false;
}

export function formatFilePropertyValues(fileProperty: FilePropertyId | undefined, values: readonly string[]): string {
    const definition = getFilePropertyDefinition(fileProperty);
    return definition ? definition.formatValues(values) : values.join(', ');
}

/** Only complete rules are persisted; blank editor rows must not reach data.json. */
export function isAppearanceRuleComplete(rule: AppearanceRule): boolean {
    if (rule.fileProperty) {
        const definition = getFilePropertyDefinition(rule.fileProperty);
        if (!definition) return false;
        const values = rule.fileValues ?? [];
        if (values.length === 0) return false;
        return definition.isComplete ? definition.isComplete(values) : true;
    }
    return rule.property.trim().length > 0 && rule.value.trim().length > 0;
}
