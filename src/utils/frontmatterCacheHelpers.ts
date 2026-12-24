export type CachedFrontmatterValue = string | string[];

export interface FrontmatterCacheState {
    properties: Map<string, Set<string>>;
    noFrontmatterPaths: Set<string>;
    refs: {
        counts: Map<string, Map<string, number>>;
        fileFrontmatter: Map<string, Map<string, CachedFrontmatterValue>>;
    };
}

function normalizeScalar(value: unknown): string | null {
    if (value === null || value === undefined) return null;
    if (typeof value === 'string') return value;
    if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') {
        return String(value);
    }
    // Objects (including dates) are not property values in the Clinic cache;
    // stringifying them would create phantom values like "[object Object]".
    return null;
}

function normalizeValue(value: unknown): CachedFrontmatterValue | null {
    if (Array.isArray(value)) {
        const values = value
            .map(normalizeScalar)
            .filter((entry): entry is string => entry !== null);
        return values.length > 0 ? values : null;
    }
    return normalizeScalar(value);
}

export function buildCachedFrontmatter(
    frontmatter: Record<string, unknown> | null | undefined
): Map<string, CachedFrontmatterValue> {
    const current = new Map<string, CachedFrontmatterValue>();
    if (!frontmatter) return current;
    for (const [key, value] of Object.entries(frontmatter)) {
        const normalized = normalizeValue(value);
        if (normalized !== null) current.set(key, normalized);
    }
    return current;
}

function decrementValueCount(state: FrontmatterCacheState, key: string, value: string): void {
    const countMap = state.refs.counts.get(key);
    if (!countMap) return;
    const count = countMap.get(value) || 0;
    if (count <= 1) {
        countMap.delete(value);
        const propSet = state.properties.get(key);
        if (propSet) {
            propSet.delete(value);
            if (propSet.size === 0) {
                state.properties.delete(key);
                state.refs.counts.delete(key);
            }
        }
    } else {
        countMap.set(value, count - 1);
    }
}

function decrementValueCounts(state: FrontmatterCacheState, key: string, value: CachedFrontmatterValue): void {
    const values = Array.isArray(value) ? value : [value];
    for (const v of values) decrementValueCount(state, key, v);
}

function addValueCounts(state: FrontmatterCacheState, key: string, value: CachedFrontmatterValue): void {
    if (!state.properties.has(key)) state.properties.set(key, new Set());
    if (!state.refs.counts.has(key)) state.refs.counts.set(key, new Map());
    const countMap = state.refs.counts.get(key)!;
    const propSet = state.properties.get(key)!;
    const values = Array.isArray(value) ? value : [value];
    for (const v of values) {
        countMap.set(v, (countMap.get(v) || 0) + 1);
        propSet.add(v);
    }
}

export function removeFrontmatterFileCache(state: FrontmatterCacheState, path: string): void {
    const oldFM = state.refs.fileFrontmatter.get(path);
    if (oldFM) {
        for (const [key, value] of oldFM.entries()) {
            decrementValueCounts(state, key, value);
        }
        state.refs.fileFrontmatter.delete(path);
    }
    state.noFrontmatterPaths.delete(path);
}

/**
 * Replaces one file's contribution to the cache: removes every old value first,
 * then adds every current value. This keeps refcounts exact across repeated
 * metadata updates instead of incrementing unchanged values again.
 */
export function reconcileFileFrontmatterCache(
    state: FrontmatterCacheState,
    path: string,
    currentFM: Map<string, CachedFrontmatterValue>
): void {
    removeFrontmatterFileCache(state, path);
    if (currentFM.size === 0) {
        state.noFrontmatterPaths.add(path);
        return;
    }
    for (const [key, value] of currentFM.entries()) {
        addValueCounts(state, key, value);
    }
    state.refs.fileFrontmatter.set(path, currentFM);
}
