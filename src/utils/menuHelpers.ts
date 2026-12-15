import { Menu } from 'obsidian';

/**
 * Open a menu anchored to an element on the next task.
 *
 * Opening it synchronously from a click handler lets the same click/mouseup
 * sequence dismiss the menu on Windows. Deferring lets the event finish first;
 * macOS ordering was hiding this.
 */
export function showMenuAt(menu: Menu, anchor: HTMLElement): void {
    const rect = anchor.getBoundingClientRect();
    window.setTimeout(() => {
        menu.showAtPosition({ x: rect.left, y: rect.bottom });
    }, 0);
}
