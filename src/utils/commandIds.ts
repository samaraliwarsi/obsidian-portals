function fnv1a(value: string): string {
    let hash = 2166136261;
    for (let i = 0; i < value.length; i++) {
        hash ^= value.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(36);
}

/**
 * Stable, collision-resistant command ID for a portal. The readable slug keeps
 * existing IDs recognizable; the hash disambiguates paths that slug identically
 * (for example `A/B` and `A-B`).
 */
export function portalCommandId(type: string, path: string): string {
    const slug = path.replace(/[^a-zA-Z0-9]/g, '-');
    return `switch-portal-${type}-${slug}-${fnv1a(`${type}:${path}`)}`;
}
