import { App, Scope } from 'obsidian';

// Escape-key layering for custom popovers and native menus opened above Obsidian
// Modals. Each pushed layer gets its own Obsidian keymap Scope, so Escape always
// closes the topmost popover/menu before the underlying Modal's own Scope runs.
export interface OverlayLayer {
    close(): void;
}

interface LayerEntry {
    layer: OverlayLayer;
    scope: Scope;
}

const layers: LayerEntry[] = [];
let boundApp: App | null = null;

export function bindOverlayStack(app: App): void {
    boundApp = app;
}

export function unbindOverlayStack(): void {
    if (boundApp) {
        for (const entry of layers) {
            boundApp.keymap.popScope(entry.scope);
        }
    }
    layers.length = 0;
    boundApp = null;
}

export const overlayStack = {
    push(layer: OverlayLayer, _doc?: Document): void {
        if (!boundApp) return;
        if (layers.some(entry => entry.layer === layer)) return;
        const scope = new Scope();
        scope.register([], 'Escape', () => {
            try {
                layer.close();
            } catch (err) {
                console.error('[Portals] overlay layer failed to close', err);
                overlayStack.remove(layer);
            }
            return false;
        });
        layers.push({ layer, scope });
        boundApp.keymap.pushScope(scope);
    },
    remove(layer: OverlayLayer): void {
        const index = layers.findIndex(entry => entry.layer === layer);
        if (index === -1) return;
        const [entry] = layers.splice(index, 1);
        if (entry && boundApp) {
            boundApp.keymap.popScope(entry.scope);
        }
    },
    depth(): number {
        return layers.length;
    },
};
