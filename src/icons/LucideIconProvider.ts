// src/icons/LucideIconProvider.ts
import { getIconIds, setIcon } from 'obsidian';
import { IconProvider } from './iconProvider';
import { PHOSPHOR_TO_LUCIDE } from './iconMappings';

export class LucideIconProvider implements IconProvider {
    name = 'lucide';
    private iconCache: string[] | null = null;
    private iconIdSet: Set<string> | null = null;

    // Returns a sorted array of Lucide names (without 'lucide-' prefix).
    // Uses Obsidian's internal icon registry.
    getIconList(): string[] {
        if (!this.iconCache) {
            this.iconCache = getIconIds()
                .filter((id) => id.startsWith('lucide-'))
                .map((id) => id.replace('lucide-', ''))
                .sort();
        }
        return this.iconCache;
    }

    private getIconIdSet(): Set<string> {
        if (!this.iconIdSet) {
            this.iconIdSet = new Set(getIconIds());
        }
        return this.iconIdSet;
    }

    /**
     * Renders a Lucide icon inside a given HTML element.
     * @param element - The container to render the icon into.
     * @param iconName - The icon name without the 'lucide-' prefix (e.g., 'folder').
     */
    renderIcon(element: HTMLElement, iconName: string): void {
        const available = this.getIconIdSet();
        let lucideId = `lucide-${iconName}`;
        if (!available.has(lucideId)) {
            const mapped = PHOSPHOR_TO_LUCIDE[iconName];
            if (mapped) {
                lucideId = `lucide-${mapped}`;
            }
            if (!available.has(lucideId)) {
                lucideId = 'lucide-help-circle';
            }
        }
        element.removeClass('portals-emoji-icon');
        //element.addClass('lu');
        setIcon(element, lucideId);
    }
}