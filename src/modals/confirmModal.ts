import { App } from 'obsidian';
import { PortalsModal } from './portalsModal';

export class ConfirmModal extends PortalsModal {
    private resolve!: (value: boolean) => void;
    promise: Promise<boolean>;
    private message: string;
    private settled = false;

    constructor(app: App, message: string, doc?: Document) {
        super(app, {
            containerClass: 'portals-confirm-container portals-cnf-modal',
            backdropClass: 'portals-confirm-backdrop',
            // Legitimately opened on top of another modal (bulk edit confirm).
            nested: true,
            doc,
        });
        this.message = message;
        this.promise = new Promise<boolean>((res) => { this.resolve = res; });
    }

    protected buildContent(container: HTMLElement): void {
        container.createEl('p', { text: this.message, cls: 'portals-confirm-message' });
        const btnDiv = container.createDiv({ cls: 'modal-button-container' });
        btnDiv.createEl('button', { text: 'Cancel' }).onclick = () => this.settle(false);
        btnDiv.createEl('button', { text: 'OK', cls: 'mod-warning' }).onclick = () => this.settle(true);

        // Enter accepts the confirmation unless a button (e.g. Cancel) already has focus.
        this.scope.register([], 'Enter', (e: KeyboardEvent) => {
            if (this.containerEl.doc.activeElement instanceof HTMLButtonElement) return;
            e.preventDefault();
            this.settle(true);
            return false;
        });
    }

    // Escape, backdrop click or Enter reaches here; the awaiting caller must
    // always get an answer, or `await ConfirmModal.confirm(...)` never returns.
    protected beforeClose(): void {
        this.settle(false);
    }

    private settle(value: boolean): void {
        if (this.settled) return;
        this.settled = true;
        this.resolve(value);
        this.close();
    }

    static async confirm(app: App, message: string, doc?: Document): Promise<boolean> {
        const modal = new ConfirmModal(app, message, doc);
        modal.open();
        if (!modal.isPortalsModalOpen()) return false;
        return modal.promise;
    }
}
