const SAFE_BOOKMARK_PROTOCOLS = new Set(['http:', 'https:', 'mailto:', 'obsidian:']);

/**
 * Returns a normalized URL for a bookmark, or null when it uses an unsafe or
 * unsupported scheme (javascript:, data:, file:, ...). Unknown/malformed URLs
 * are rejected rather than passed to window.open.
 */
export function sanitizeBookmarkUrl(raw: string | undefined | null): string | null {
    if (!raw) return null;
    try {
        const url = new URL(raw);
        return SAFE_BOOKMARK_PROTOCOLS.has(url.protocol) ? url.href : null;
    } catch {
        return null;
    }
}
