import { App, Modal } from 'obsidian';

export interface PortalsModalOptions {
    containerClass: string;
    backdropClass?: string;
    rootClass?: string;
    closeOnBackdrop?: boolean;
    /** May open above another PortalsModal (e.g. a confirm dialog raised from one). */
    nested?: boolean;
    /** Retained for caller compatibility; native Modal owns its document. */
    doc?: Document;
}

// Base for Portals modals, backed by Obsidian's native Modal so desktop,
// popout windows, and mobile (both Native interface on and off) are handled
// by Obsidian's own modal layer and keymap scope stack.
export abstract class PortalsModal extends Modal {
    // One modal of ours at a time, except for explicitly nested ones.
    private static readonly openStack: PortalsModal[] = [];

    private opened = false;

    protected constructor(app: App, private readonly options: PortalsModalOptions) {
        super(app);
    }

    protected get container(): HTMLElement {
        return this.contentEl;
    }

    protected get doc(): Document {
        return this.containerEl.doc;
    }

    protected get win(): Window {
        return this.containerEl.win;
    }

    public get isOpen(): boolean {
        return this.opened;
    }

    /** Close every open Portals modal, e.g. during plugin unload. */
    public static closeAll(): void {
        for (const modal of [...PortalsModal.openStack].reverse()) {
            try {
                modal.close();
            } catch (err) {
                console.error('[Portals] failed to close modal during cleanup', err);
                modal.opened = false;
            }
        }
        PortalsModal.openStack.length = 0;
    }

    public override open(): void {
        const alreadyThisClass = PortalsModal.openStack.some(m => m.constructor === this.constructor);
        const blocked = alreadyThisClass || (!this.options.nested && PortalsModal.openStack.length > 0);
        if (blocked) return;
        super.open();
    }

    public override onOpen(): void {
        this.opened = true;
        PortalsModal.openStack.push(this);

        const classes = ['portals-native-modal', ...this.options.containerClass.split(/\s+/).filter(Boolean)];
        this.modalEl.addClasses(classes);

        if (this.options.closeOnBackdrop === false) {
            this.shouldRestoreSelection = false;
        }

        try {
            this.contentEl.empty();
            this.buildContent(this.contentEl);
        } catch (err) {
            console.error('[Portals] failed to open modal', err);
            this.close();
        }
    }

    public override onClose(): void {
        if (!this.opened) return;
        this.opened = false;
        const index = PortalsModal.openStack.indexOf(this);
        if (index !== -1) PortalsModal.openStack.splice(index, 1);
        try {
            this.beforeClose();
        } catch (err) {
            console.error('[Portals] failed to close modal cleanly', err);
        } finally {
            this.contentEl.empty();
        }
    }

    /** Subclass cleanup that must run before the DOM is removed. */
    protected beforeClose(): void {
        // nothing by default
    }

    protected abstract buildContent(container: HTMLElement): void;
}
