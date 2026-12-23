import { formatDisplayDate, formatLocalDate, parseLocalDate } from './dateHelpers';
import { sortStringsNaturally } from './sortHelpers';

export type PropertyType = 'string' | 'number' | 'boolean' | 'date' | 'datetime' | 'list';
export type DateDisplayFormat = 'YYYY-MM-DD' | 'DD-MM-YYYY' | 'MM-DD-YYYY';

const BUILTIN_LIST_PROPERTIES = new Set(['tags', 'aliases', 'cssclasses']);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DATETIME_RE = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?$/;

export function isBuiltinListProperty(propertyName: string): boolean {
    return BUILTIN_LIST_PROPERTIES.has(propertyName.trim().toLowerCase());
}

export function getFrontmatterProperty(frontmatter: unknown, key: string): unknown {
    if (frontmatter && typeof frontmatter === 'object' && !Array.isArray(frontmatter)) {
        return (frontmatter as Record<string, unknown>)[key];
    }
    return undefined;
}

/**
 * Converts a stored datetime string (e.g. "2026-04-17 14:30" or "2026-04-17T14:30:00Z")
 * into "YYYY-MM-DDTHH:mm" (or "YYYY-MM-DDTHH:mm:ss") required by <input type="datetime-local">.
 */
export function toDatetimeLocalValue(raw: string): string {
    const match = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}(?::\d{2})?)/.exec(raw.trim());
    if (match?.[1] && match[2]) {
        return `${match[1]}T${match[2]}`;
    }
    return raw.trim();
}

export function inferPropertyType(
    propertyName: string,
    frontmatters: Iterable<Record<string, unknown> | undefined>
): PropertyType {
    if (!propertyName.trim()) return 'string';
    if (isBuiltinListProperty(propertyName)) return 'list';

    let scalarType: PropertyType | null = null;
    let hasConflict = false;

    for (const fm of frontmatters) {
        const v = getFrontmatterProperty(fm, propertyName);
        if (v === undefined || v === null || v === '') continue;

        if (Array.isArray(v)) {
            return 'list';
        }

        let currentType: PropertyType;
        if (typeof v === 'number') {
            currentType = 'number';
        } else if (typeof v === 'boolean') {
            currentType = 'boolean';
        } else if (typeof v === 'string' && DATE_RE.test(v)) {
            currentType = 'date';
        } else if (typeof v === 'string' && DATETIME_RE.test(v)) {
            currentType = 'datetime';
        } else {
            currentType = 'string';
        }

        if (scalarType !== null && scalarType !== currentType) {
            hasConflict = true;
        } else {
            scalarType = currentType;
        }
    }

    if (hasConflict || scalarType === null) return 'string';
    return scalarType;
}

export function collectTypedPropertyValues(
    propertyName: string,
    frontmatters: Iterable<Record<string, unknown> | undefined>,
    dateDisplayFormat: DateDisplayFormat
): Map<string, unknown> {
    const choices = new Map<string, unknown>();
    if (!propertyName) return choices;

    for (const fm of frontmatters) {
        const raw = getFrontmatterProperty(fm, propertyName);
        if (raw === undefined || raw === null) continue;
        const vals = Array.isArray(raw) ? raw : [raw];
        for (const item of vals) {
            if (item === undefined || item === null || item === '') continue;
            let display = String(item);
            if (typeof item === 'string' && DATE_RE.test(item)) {
                const dateObj = parseLocalDate(item);
                if (dateObj) display = formatDisplayDate(dateObj, dateDisplayFormat);
            }
            if (!choices.has(display)) choices.set(display, item);
        }
    }

    return choices;
}

export function collectPropertyValueOptions(
    propertyName: string,
    propertyType: PropertyType,
    frontmatters: Iterable<Record<string, unknown> | undefined>,
    dateDisplayFormat: DateDisplayFormat
): { options: string[]; displayToRaw: Map<string, string> } {
    const valSet = new Set<string>();
    const displayToRaw = new Map<string, string>();

    if (!propertyName) {
        return { options: [], displayToRaw };
    }

    for (const fm of frontmatters) {
        const v = getFrontmatterProperty(fm, propertyName);
        if (v === undefined || v === null) continue;

        const vals = Array.isArray(v) ? v : [v];
        for (const item of vals) {
            if (item === undefined || item === null || item === '') continue;
            const rawStr = String(item);
            let displayStr = rawStr;

            if (propertyType === 'date' && DATE_RE.test(rawStr)) {
                const dateObj = parseLocalDate(rawStr);
                if (dateObj) displayStr = formatDisplayDate(dateObj, dateDisplayFormat);
            } else if (propertyType === 'datetime') {
                displayStr = rawStr.replace('T', ' ');
            }

            if (!displayToRaw.has(displayStr)) {
                displayToRaw.set(displayStr, rawStr);
            }
            valSet.add(displayStr);
        }
    }

    return {
        options: Array.from(valSet).sort(sortStringsNaturally),
        displayToRaw,
    };
}

export function matchesScalarValue(
    candidate: unknown,
    targetInput: string,
    dateDisplayFormat: DateDisplayFormat,
    displayToRaw?: ReadonlyMap<string, string>
): boolean {
    if (candidate === undefined || candidate === null) return false;

    const trimmedTarget = targetInput.trim();
    const candidateStr = String(candidate);

    if (candidateStr === targetInput || candidateStr === trimmedTarget) {
        return true;
    }

    const mappedRaw = displayToRaw?.get(targetInput) ?? displayToRaw?.get(trimmedTarget);
    if (mappedRaw !== undefined && candidateStr === mappedRaw) {
        return true;
    }

    if (typeof candidate === 'number') {
        if (trimmedTarget !== '') {
            const parsedNum = Number(trimmedTarget);
            if (!Number.isNaN(parsedNum) && parsedNum === candidate) return true;
        }
    }

    if (typeof candidate === 'boolean') {
        const lower = trimmedTarget.toLowerCase();
        if ((lower === 'true' && candidate === true) || (lower === 'false' && candidate === false)) {
            return true;
        }
    }

    if (typeof candidate === 'string' && DATE_RE.test(candidate)) {
        const dateObj = parseLocalDate(candidate);
        if (dateObj && formatDisplayDate(dateObj, dateDisplayFormat) === trimmedTarget) {
            return true;
        }
    }

    if (typeof candidate === 'string' && DATETIME_RE.test(candidate)) {
        if (candidate.replace('T', ' ') === trimmedTarget.replace('T', ' ')) {
            return true;
        }
    }

    return false;
}

/**
 * Finds the first matching individual scalar value for `propertyName` across vault frontmatter.
 * Never returns a containing array from another file.
 */
export function findOriginalScalarValue(
    propertyName: string,
    targetValue: string,
    frontmatters: Iterable<Record<string, unknown> | undefined>,
    dateDisplayFormat: DateDisplayFormat,
    displayToRaw?: ReadonlyMap<string, string>
): unknown {
    if (!propertyName || !targetValue) return undefined;

    for (const fm of frontmatters) {
        const raw = getFrontmatterProperty(fm, propertyName);
        if (raw === undefined || raw === null) continue;
        const vals: unknown[] = Array.isArray(raw) ? raw : [raw];
        const matched = vals.find(v => matchesScalarValue(v, targetValue, dateDisplayFormat, displayToRaw));
        if (matched !== undefined) {
            return matched;
        }
    }

    return undefined;
}

export function parseTypedValue(
    input: string,
    propertyType: PropertyType,
    propertyName = ''
): string | number | boolean | string[] {
    const isTags = propertyName.trim().toLowerCase() === 'tags';

    switch (propertyType) {
        case 'number': {
            const n = parseFloat(input);
            return Number.isNaN(n) ? 0 : n;
        }
        case 'boolean':
            return input.trim().toLowerCase() === 'true';
        case 'list': {
            const seen = new Set<string>();
            const result: string[] = [];
            for (const part of input.split(',')) {
                let item = part.trim();
                if (isTags) item = item.replace(/^#+/, '').trim();
                if (item.length > 0 && !seen.has(item)) {
                    seen.add(item);
                    result.push(item);
                }
            }
            return result;
        }
        case 'date': {
            const trimmed = input.trim();
            if (DATE_RE.test(trimmed)) return trimmed;
            const parsedDate = parseLocalDate(trimmed);
            return parsedDate ? formatLocalDate(parsedDate) : trimmed;
        }
        case 'datetime':
            return input.trim();
        default:
            return input;
    }
}

export interface FrontmatterMutationParams {
    op: 'add' | 'remove';
    propertyName: string;
    propertyType: PropertyType;
    value: string;
    propertyIsExisting: boolean;
    valueIsExisting: boolean;
    originalScalarValue?: unknown;
    dateDisplayFormat: DateDisplayFormat;
    displayToRaw?: ReadonlyMap<string, string>;
}

/**
 * Mutates a single file's frontmatter object in-place according to Save ('add') or Remove ('remove') rules.
 * Returns true if `fm` was modified, or false if the file passed through unchanged.
 */
/**
 * Merge a value selected from the Clinic inline value picker into a list
 * property without dropping existing items. Existing arrays are copied; a
 * legacy scalar is promoted into a list. Duplicates (including string-equal
 * typed values) are ignored.
 */
export function mergeInlineListValue(existing: unknown, newValue: unknown): unknown[] {
    const list: unknown[] = [];
    if (Array.isArray(existing)) {
        for (const item of existing) list.push(item);
    } else if (existing !== undefined && existing !== null && existing !== '') {
        list.push(existing);
    }
    const alreadyPresent = list.some(item => item === newValue || String(item) === String(newValue));
    if (!alreadyPresent) list.push(newValue);
    return list;
}

export function applyFrontmatterMutation(
    fm: Record<string, unknown>,
    params: FrontmatterMutationParams
): boolean {
    const prop = params.propertyIsExisting ? params.propertyName : params.propertyName.trim();
    if (!prop.trim()) return false;

    const existing = fm[prop];
    const isTags = prop.trim().toLowerCase() === 'tags';

    if (params.op === 'add') {
        if (!params.value.trim()) return false;

        const isListMode =
            isBuiltinListProperty(prop) ||
            params.propertyType === 'list' ||
            Array.isArray(existing);

        if (isListMode) {
            let itemsToAdd: unknown[];
            if (params.propertyIsExisting && params.valueIsExisting && params.originalScalarValue !== undefined) {
                itemsToAdd = [params.originalScalarValue];
            } else {
                const parsed = parseTypedValue(params.value, 'list', prop);
                itemsToAdd = Array.isArray(parsed) ? parsed : [parsed];
            }
            if (itemsToAdd.length === 0) return false;

            const baseList: unknown[] = [];
            if (Array.isArray(existing)) {
                for (const item of existing) baseList.push(item);
            } else if (existing !== undefined && existing !== null && existing !== '') {
                baseList.push(existing);
            }

            let added = false;
            for (const item of itemsToAdd) {
                const alreadyPresent = baseList.some(x => x === item || String(x) === String(item));
                if (!alreadyPresent) {
                    baseList.push(item);
                    added = true;
                }
            }

            if (!added) return false;
            fm[prop] = baseList;
            return true;
        }

        // Scalar property assignment
        let newVal: unknown;
        if (params.propertyIsExisting && params.valueIsExisting && params.originalScalarValue !== undefined) {
            newVal = params.originalScalarValue;
        } else if (
            (params.propertyType === 'date' || params.propertyType === 'datetime') &&
            params.displayToRaw?.has(params.value)
        ) {
            newVal = params.displayToRaw.get(params.value)!;
        } else {
            newVal = parseTypedValue(params.value, params.propertyType, prop);
        }

        if (existing === newVal) return false;
        fm[prop] = newVal;
        return true;
    }

    // op === 'remove'
    if (existing === undefined) return false;

    const trimmedVal = params.value.trim();
    if (trimmedVal === '') {
        delete fm[prop];
        return true;
    }

    const isListContext =
        isBuiltinListProperty(prop) ||
        params.propertyType === 'list' ||
        Array.isArray(existing);

    const rawTargets = (!params.valueIsExisting && isListContext && trimmedVal.includes(','))
        ? trimmedVal.split(',').map(s => s.trim()).filter(s => s.length > 0)
        : [params.value];

    const targets = isTags
        ? rawTargets.map(t => t.trim().replace(/^#+/, '').trim()).filter(t => t.length > 0)
        : rawTargets;

    if (targets.length === 0) return false;

    const matchesAnyTarget = (item: unknown): boolean =>
        targets.some(t => matchesScalarValue(item, t, params.dateDisplayFormat, params.displayToRaw));

    if (Array.isArray(existing)) {
        const remaining = existing.filter(item => !matchesAnyTarget(item));
        if (remaining.length === existing.length) return false;
        if (remaining.length === 0) {
            delete fm[prop];
        } else {
            fm[prop] = remaining;
        }
        return true;
    }

    if (existing === null || existing === '') return false;
    if (matchesAnyTarget(existing)) {
        delete fm[prop];
        return true;
    }

    return false;
}
