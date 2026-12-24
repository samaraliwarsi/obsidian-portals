import { App, Modal, Notice } from 'obsidian';
import PortalsPlugin from '../../main';
import Sortable from '../../utils/crossDocSortable';
import { PortalsView } from '../../view';

// ==================== REORDER MODAL ====================
export class ReorderItemsModal extends Modal {
    private sourceEl: HTMLElement | null;
    private detailsEl: HTMLElement |null;
    private detailsHighlightClass: string = '';
    private sortable: Sortable | null = null;

    constructor(
        app: App,
        private plugin: PortalsPlugin,
        private view: PortalsView,
        private items: { path: string; displayName: string }[],
        sourceEl?: HTMLElement,
    ) {
        super(app);
        this.sourceEl = sourceEl ?? null;
        this.detailsEl = sourceEl?.closest('.folder-details') as HTMLElement ?? null;

        if (this.detailsEl && this.detailsEl.instanceOf(HTMLDetailsElement)) {
            this.detailsHighlightClass = this.detailsEl.open
                ? 'portals-reordering-details-open-active'
                : 'portals-reordering-details-closed-active';
        } else {
            this.detailsHighlightClass = 'portals-reordering-details-active';
        }
    }

    onOpen() {
        const { contentEl } = this;
        contentEl.empty();
        contentEl.addClass('portals-reorder-modal');
        contentEl.addClass('portals-modal');

        this.contentEl.createDiv({ text: 'Reorder items', cls: 'portals-reorder-title'});

        const list = contentEl.createDiv({ cls: 'portals-sortable-list' });

        for (const item of this.items) {
            const row = list.createDiv({ cls: 'portals-sortable-item' });
            row.createSpan({ text: item.displayName });
            row.dataset.path = item.path;
            const reorderHandle = row.createSpan({ cls: 'portals-reorder-handle'})
            this.plugin.renderPluginIcon(reorderHandle, 'dots-six-vertical');
        }
        if (this.sourceEl) {
            this.sourceEl.addClass('portals-reordering-source-active');
        }
        if (this.detailsEl) {
            this.detailsEl.addClass(this.detailsHighlightClass);
        }

        this.sortable?.destroy();
        this.sortable = new Sortable(list, {
            animation: 150,
            delay: 250,
            delayOnTouchOnly: true,
            draggable: '.portals-sortable-item',
            onEnd: () => {
                const newOrder = Array.from(list.querySelectorAll('.portals-sortable-item'))
                    .map(el => (el as HTMLElement).dataset.path!);
                // Save positions
                const previous = { ...this.plugin.settings.customTreeOrder };
                const custom = this.plugin.settings.customTreeOrder;
                for (const item of this.items) {
                    delete custom[item.path];
                }
                newOrder.forEach((key, index) => {
                    custom[key] = index;
                });
                void this.plugin.saveData(this.plugin.settings).then(() => {
                    this.plugin.renderBus.invalidate('tree:structure', { reason: 'reorder applied' });
                }).catch((err: unknown) => {
                    this.plugin.settings.customTreeOrder = previous;
                    console.error('[Portals] failed to save custom order', err);
                    new Notice('Failed to save the new order.');
                });
            },
        });
        const btnDiv = contentEl.createDiv({ cls: 'modal-button-container' });
        btnDiv.createEl('button', { text: 'Done', cls: 'mod-cta' })
            .addEventListener('click', () => this.close());
    }
    onClose() {
        this.sortable?.destroy();
        this.sortable = null;
        if (this.sourceEl) {
            this.sourceEl.removeClass('portals-reordering-source-active');
        }
        if (this.detailsEl) {
            this.detailsEl.removeClass(this.detailsHighlightClass);
        }
        this.contentEl.empty();
    }
}
