import { Menu } from 'obsidian';
import { overlayStack } from '../modals/overlayStack';

/**
 * Open a menu anchored to an element on the next task.
 *
 * Opening it synchronously from a click handler lets the same click/mouseup
 * sequence dismiss the menu on Windows. Deferring lets the event finish first;
 * macOS ordering was hiding this.
 */
export function showMenuAt(menu: Menu, anchor: HTMLElement): void {
    const rect = anchor.getBoundingClientRect();
    const doc = anchor.doc;
    anchor.win.setTimeout(() => {
        // Native menus are not part of the custom modal stack, so push a layer
        // that hides the menu first when Escape is pressed above a PortalsModal.
        const layer = { close: () => { menu.hide(); } };
        menu.onHide(() => overlayStack.remove(layer));
        overlayStack.push(layer, doc);
        menu.showAtPosition({ x: rect.left, y: rect.bottom }, doc);
    }, 0);
}
