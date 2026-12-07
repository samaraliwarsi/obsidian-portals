export type TabNameDisplay = 'none' | 'activeOnly' | 'all';

/**
 * Whether a portal tab shows its name under the current display mode.
 * The pinned vault root never shows a name: it is the home affordance.
 */
export function shouldShowTabName(
    mode: TabNameDisplay,
    path: string,
    isActive: boolean,
): boolean {
    if (path === '/') return false;
    if (mode === 'all') return true;
    if (mode === 'activeOnly') return isActive;
    return false;
}
