import type { AppearanceRule } from '../types';

export interface ParsedExtensionList {
    values: string[];
    unknown: string[];
    error: string | null;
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
export function collectVaultExtensions(files: { extension: string }[]): Set<string> {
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

/** Only complete rules are persisted; blank editor rows must not reach data.json. */
export function isAppearanceRuleComplete(rule: AppearanceRule): boolean {
    if (rule.fileProperty === 'extension') {
        return (rule.fileValues?.length ?? 0) > 0;
    }
    return rule.property.trim().length > 0 && rule.value.trim().length > 0;
}
