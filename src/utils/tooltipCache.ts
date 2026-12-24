export interface TooltipCacheEntry {
    wordCount: number;
    mtime: number;
}

/** Small LRU-ish cache for file tooltip word counts, keyed by vault path. */
export class TooltipCache {
    private readonly cache = new Map<string, TooltipCacheEntry>();

    constructor(private readonly limit = 500) {}

    get pathCount(): number {
        return this.cache.size;
    }

    get(path: string): TooltipCacheEntry | undefined {
        return this.cache.get(path);
    }

    set(path: string, entry: TooltipCacheEntry): void {
        // Re-insert so the most recently used entry moves to the end.
        this.cache.delete(path);
        this.cache.set(path, entry);
        while (this.cache.size > this.limit) {
            const oldest = this.cache.keys().next().value;
            if (oldest === undefined) break;
            this.cache.delete(oldest);
        }
    }

    forget(path: string, isFolder = false): void {
        if (!isFolder) {
            this.cache.delete(path);
            return;
        }
        for (const key of [...this.cache.keys()]) {
            if (key === path || key.startsWith(path + '/')) this.cache.delete(key);
        }
    }

    clear(): void {
        this.cache.clear();
    }
}
