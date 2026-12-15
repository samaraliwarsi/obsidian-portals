import { overlayStack } from '../overlayStack';
import { parseExtensionList } from '../../utils/filePropertyValues';

function truncateMiddle(value: string, max = 24): string {
    if (value.length <= max) return value;
    const tail = Math.floor((max - 1) / 2);
    const head = max - 1 - tail;
    return value.slice(0, head) + '…' + value.slice(-tail);
}

interface FilePropertyValueOptions {
    initialText: string;
    knownExtensions: ReadonlySet<string>;
    onApply: (values: string[], raw: string) => void;
    /** CSS width; defaults to a wide editor for the modal. */
    width?: string;
}

/**
 * Text-first editor for a file-property rule. Extension is the only property for
 * now, so there is no selector: the popover is deliberately a wide textbox that
 * can later hold paths, size ranges, or other values that menus cannot enumerate.
 */
export class FilePropertyValuePopover {
    private static activePopover: FilePropertyValuePopover | null = null;

    private popover: HTMLElement;
    private input: HTMLInputElement;
    private hint: HTMLElement;
    private destroyed = false;
    private clickOutsideHandler!: (e: MouseEvent) => void;
    private resizeHandler!: () => void;
    private resizeObserver!: ResizeObserver;
    private scrollHandler!: (e: Event) => void;
    private readonly overlayLayer = { close: () => this.destroy() };

    constructor(
        private anchor: HTMLElement,
        private options: FilePropertyValueOptions
    ) {
        if (FilePropertyValuePopover.activePopover) {
            FilePropertyValuePopover.activePopover.destroy();
        }
        FilePropertyValuePopover.activePopover = this;
        overlayStack.push(this.overlayLayer);

        this.popover = activeDocument.body.createDiv('portals-search-popover');
        this.popover.setCssStyles({
            width: options.width ?? 'min(420px, calc(100vw - 24px))',
            maxWidth: 'none',
            padding: '8px',
        });

        this.input = this.popover.createEl('input', {
            type: 'text',
            cls: 'portals-search-input',
            placeholder: 'md, pdf',
        });
        this.input.value = options.initialText;

        this.hint = this.popover.createDiv();
        this.hint.setCssStyles({
            marginTop: '6px',
            fontSize: '11px',
            lineHeight: '1.35',
            color: 'var(--text-muted)',
            whiteSpace: 'normal',
            overflowWrap: 'anywhere',
            wordBreak: 'break-word',
            minWidth: '0',
        });

        this.input.addEventListener('input', () => this.validate());
        this.input.addEventListener('keydown', (e) => this.handleKeydown(e));

        this.position();
        this.attachListeners();
        this.validate();
        this.input.focus();
        this.input.select();
    }

    private validate(): { error: string | null; values: string[] } {
        const parsed = parseExtensionList(this.input.value, this.options.knownExtensions);
        if (parsed.error) {
            this.hint.setText(parsed.error);
            this.hint.setCssStyles({ color: 'var(--text-error)' });
            this.input.setCssStyles({ borderColor: 'var(--text-error)' });
            return { error: parsed.error, values: [] };
        }
        this.input.setCssStyles({ borderColor: '' });
        if (parsed.unknown.length > 0) {
            const shown = parsed.unknown.slice(0, 3).map(value => truncateMiddle(value));
            const extra = parsed.unknown.length - shown.length;
            const unknownText = shown.join(', ') + (extra > 0 ? ' +' + extra + ' more' : '');
            this.hint.setText('Not in this vault yet: ' + unknownText + '. Enter to apply anyway.');
            this.hint.setCssStyles({ color: 'var(--text-warning)' });
        } else {
            this.hint.setText('Extensions, comma separated. Enter to apply.');
            this.hint.setCssStyles({ color: 'var(--text-muted)' });
        }
        return { error: null, values: parsed.values };
    }

    private handleKeydown(e: KeyboardEvent): void {
        if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            this.destroy();
            return;
        }
        if (e.key === 'Enter') {
            e.preventDefault();
            const { error, values } = this.validate();
            if (error) return;
            this.options.onApply(values, this.input.value.trim());
            this.destroy();
        }
    }

    private position(): void {
        if (this.destroyed) return;

        this.popover.setCssStyles({
            position: 'fixed',
            top: '0px',
            left: '0px',
            visibility: 'hidden',
            display: 'flex',
        });

        const popoverRect = this.popover.getBoundingClientRect();
        const anchorRect = this.anchor.getBoundingClientRect();
        const viewportHeight = window.visualViewport ? window.visualViewport.height : window.innerHeight;
        const viewportWidth = window.visualViewport ? window.visualViewport.width : window.innerWidth;
        const viewportTop = window.visualViewport ? window.visualViewport.offsetTop : 0;
        const viewportLeft = window.visualViewport ? window.visualViewport.offsetLeft : 0;
        const gap = 4;

        let top: number;
        if (anchorRect.top - viewportTop >= popoverRect.height + gap) {
            top = anchorRect.top - popoverRect.height - gap;
        } else {
            top = anchorRect.bottom + gap;
        }
        let left = anchorRect.left;
        if (left + popoverRect.width > viewportLeft + viewportWidth - 10) {
            left = viewportLeft + viewportWidth - popoverRect.width - 10;
        }
        if (left < viewportLeft + 10) left = viewportLeft + 10;
        top = Math.max(viewportTop + 10, Math.min(top, viewportTop + viewportHeight - popoverRect.height - 10));

        this.popover.setCssStyles({
            position: 'fixed',
            top: top + 'px',
            left: left + 'px',
            zIndex: 'calc(var(--layer-modal) + 1)',
            visibility: 'visible',
        });
    }

    private attachListeners(): void {
        const stopEvent = (e: Event) => {
            e.stopPropagation();
            e.stopImmediatePropagation();
        };
        this.popover.addEventListener('focusin', stopEvent);
        this.popover.addEventListener('focusout', stopEvent);
        this.popover.addEventListener('mousedown', stopEvent);
        this.popover.addEventListener('click', stopEvent);
        this.popover.addEventListener('pointerdown', stopEvent);

        this.clickOutsideHandler = (e: MouseEvent) => {
            if (!this.popover.contains(e.target as Node) && !this.anchor.contains(e.target as Node)) {
                this.destroy();
            }
        };
        window.setTimeout(() => {
            if (!this.destroyed) {
                activeDocument.addEventListener('mousedown', this.clickOutsideHandler, { capture: true });
            }
        }, 10);

        this.scrollHandler = (e: Event) => {
            if (!this.popover.contains(e.target as Node)) this.destroy();
        };
        activeDocument.addEventListener('scroll', this.scrollHandler, { capture: true });

        this.resizeHandler = () => this.position();
        window.addEventListener('resize', this.resizeHandler);
        if (window.visualViewport) {
            window.visualViewport.addEventListener('resize', this.resizeHandler);
        }

        this.resizeObserver = new ResizeObserver(() => this.position());
        this.resizeObserver.observe(this.anchor);
        if (this.anchor.parentElement) this.resizeObserver.observe(this.anchor.parentElement);
    }

    public destroy(): void {
        if (this.destroyed) return;
        this.destroyed = true;
        overlayStack.remove(this.overlayLayer);
        activeDocument.removeEventListener('mousedown', this.clickOutsideHandler, { capture: true });
        activeDocument.removeEventListener('scroll', this.scrollHandler, { capture: true });
        window.removeEventListener('resize', this.resizeHandler);
        if (window.visualViewport) {
            window.visualViewport.removeEventListener('resize', this.resizeHandler);
        }
        this.resizeObserver?.disconnect();
        this.popover.remove();
        if (FilePropertyValuePopover.activePopover === this) {
            FilePropertyValuePopover.activePopover = null;
        }
    }
}
