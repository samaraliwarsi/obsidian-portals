// src/utils/tagHelpers.ts

function normalizeTagEntry(raw: string): string[] {
    return raw
        .split(/[\s,]+/)
        .map(part => part.trim().replace(/^#+/, ''))
        .filter(Boolean);
}

export function getFrontmatterTags(cache: { frontmatter?: { tags?: unknown; tag?: unknown } } | null): string[] {
    const fm = cache?.frontmatter;
    if (!fm) return [];

    const out: string[] = [];
    const collect = (raw: unknown) => {
        if (!raw) return;
        if (Array.isArray(raw)) {
            for (const entry of raw) {
                if (typeof entry === 'string') out.push(...normalizeTagEntry(entry));
            }
        } else if (typeof raw === 'string') {
            out.push(...normalizeTagEntry(raw));
        }
    };

    collect(fm.tags);
    collect(fm.tag);
    return [...new Set(out)];
}
