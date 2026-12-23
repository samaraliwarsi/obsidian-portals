// One Escape handler for every layer we own. Without this, a modal and a popover
// it spawned both react to Escape, closing two things at once.
export interface OverlayLayer {
    close(): void;
}

interface LayerEntry {
    layer: OverlayLayer;
    doc: Document;
}

const layers: LayerEntry[] = [];
const boundWindows = new Set<Window>();

function onKeyDown(e: KeyboardEvent): void {
    if (e.key !== 'Escape') return;
    const doc = e.doc;
    if (!doc) return;
    const top = [...layers].reverse().find(entry => entry.doc === doc);
    if (!top) return;
    e.preventDefault();
    // stopImmediatePropagation, not stopPropagation: the popovers also bind their
    // own Escape handlers on their document, and a plain stop would let those run
    // and close a second layer in the same keypress.
    e.stopImmediatePropagation();
    try {
        top.layer.close();
    } catch (err) {
        // A layer that fails to close must not swallow Escape permanently, or the
        // key would stop working everywhere until reload.
        console.error('[Portals] overlay layer failed to close', err);
        overlayStack.remove(top.layer);
    }
}

function bindWindow(win: Window): void {
    if (boundWindows.has(win)) return;
    win.addEventListener('keydown', onKeyDown, { capture: true });
    boundWindows.add(win);
}

// Bind explicitly during plugin load, on the capture phase, rather than lazily on
// the first layer. Order matters more than phase: listeners on the same node and
// phase run in registration order, so a lazy binding lands AFTER Obsidian has
// registered its modal's Escape handler and loses the race every time.
// Native Interface documents can have their own window; bind each new owner
// window before pushing a layer into it.
export function bindOverlayStack(): void {
    bindWindow(activeWindow);
    bindWindow(activeDocument.win);
}

export function unbindOverlayStack(): void {
    for (const win of boundWindows) {
        win.removeEventListener('keydown', onKeyDown, { capture: true });
    }
    boundWindows.clear();
    layers.length = 0;
}

export const overlayStack = {
    push(layer: OverlayLayer, doc: Document = activeDocument): void {
        bindWindow(doc.win);
        if (layers.some(entry => entry.layer === layer)) return;
        layers.push({ layer, doc });
    },
    remove(layer: OverlayLayer): void {
        const index = layers.findIndex(entry => entry.layer === layer);
        if (index !== -1) layers.splice(index, 1);
    },
    depth(): number {
        return layers.length;
    },
};
