// One Escape handler for every layer we own. Without this, a modal and a popover
// it spawned both react to Escape, closing two things at once.
export interface OverlayLayer {
    close(): void;
}

const layers: OverlayLayer[] = [];
let boundDocument: Document | null = null;

function onKeyDown(e: KeyboardEvent): void {
    if (e.key !== 'Escape') return;
    const top = layers[layers.length - 1];
    if (!top) return;
    e.preventDefault();
    // stopImmediatePropagation, not stopPropagation: the popovers also bind their
    // own Escape handlers on activeDocument, and a plain stop would let those run
    // and close a second layer in the same keypress.
    e.stopImmediatePropagation();
    try {
        top.close();
    } catch (err) {
        // A layer that fails to close must not swallow Escape permanently, or the
        // key would stop working everywhere until reload.
        console.error('[Portals] overlay layer failed to close', err);
        overlayStack.remove(top);
    }
}

// Bind explicitly during plugin load, on the capture phase, rather than lazily on
// the first layer. Order matters more than phase: listeners on the same node and
// phase run in registration order, so a lazy binding lands AFTER Obsidian has
// registered its modal's Escape handler and loses the race every time.
// `activeDocument` is not stable across pop-out windows, so remember which one we
// bound and remove it on unload.
export function bindOverlayStack(): void {
    if (boundDocument === activeDocument) return;
    if (boundDocument) {
        boundDocument.removeEventListener('keydown', onKeyDown, { capture: true });
    }
    activeDocument.addEventListener('keydown', onKeyDown, { capture: true });
    boundDocument = activeDocument;
}

export function unbindOverlayStack(): void {
    if (boundDocument) {
        boundDocument.removeEventListener('keydown', onKeyDown, { capture: true });
        boundDocument = null;
    }
    layers.length = 0;
}

export const overlayStack = {
    push(layer: OverlayLayer): void {
        if (layers.includes(layer)) return;
        layers.push(layer);
    },
    remove(layer: OverlayLayer): void {
        const index = layers.indexOf(layer);
        if (index !== -1) layers.splice(index, 1);
    },
    depth(): number {
        return layers.length;
    },
};
