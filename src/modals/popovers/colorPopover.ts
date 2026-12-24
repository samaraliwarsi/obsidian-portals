import { Notice, Platform } from 'obsidian';
import PortalsPlugin from '../../main';
import { DEFAULT_PORTALS_PALETTE } from '../colorModal';
import { overlayStack } from '../overlayStack';

export class ColorPickerPopover {
    private popover: HTMLElement;
    private destroyed = false;
    private readonly overlayLayer = { close: () => this.destroy() };
    private readonly doc: Document;
    private readonly win: Window;
    private resizeObserver!: ResizeObserver;
    private resizeHandler!: () => void;
    private clickOutsideHandler!: (e: MouseEvent) => void;
    private keyHandler!: (e: KeyboardEvent) => void;
    private scrollHandler!: (e: Event) => void;
    private readonly swatchTimers = new Set<number>();

    constructor(
        private plugin: PortalsPlugin,
        private anchor: HTMLElement,
        private parent: HTMLElement,
        private onSelect: (color: string) => void,
        currentColor?: string
    ) {
        /*
        if (getComputedStyle(parent).position === 'static') {
            parent.setCssStyles({ position: 'relative' });
        }*/

        this.doc = this.anchor.doc;
        this.win = this.anchor.win;
        this.popover = this.doc.body.createDiv('portals-inline-color-popover');
        overlayStack.push(this.overlayLayer, this.doc);
        this.popover.addClass('portals-colpop')
        this.buildUI(currentColor);
        this.position();
        this.attachListeners();
    }

    private persistPalette(): void {
        void this.plugin.saveData(this.plugin.settings).catch((err: unknown) => {
            console.error('[Portals] failed to save color palette', err);
            new Notice('Failed to save color palette.');
        });
    }

    private buildUI(currentColor?: string) {
        const textGrid = this.popover.createDiv({ cls: 'portals-colpop-text-div' });
        textGrid.createSpan({
            cls: 'portals-colpop-title',
            text: 'Color Palettes'
        });

        textGrid.createSpan({
            cls: 'portals-colpop-desc',
            text: 'Click: apply, double-click: edit, right-click: reset'
        });

        const palette = [...(this.plugin.settings.userPalette ?? DEFAULT_PORTALS_PALETTE)];
        const swatchGrid = this.popover.createDiv({ cls: 'portals-colpop-swatches' });

        // Create ONE hidden picker for all swatches to share
        const hiddenPalettePicker = this.popover.createEl('input', {
            type: 'color',
            cls: 'portals-inline-color-picker-hidden'
        });

        // Handle the double-click edit result
        hiddenPalettePicker.addEventListener('change', () => {
            const index = parseInt(hiddenPalettePicker.dataset.index || '-1', 10);
            if (index >= 0 && index < palette.length) {
                const newColor = hiddenPalettePicker.value;
                palette[index] = newColor;
                
                // Update the UI swatch immediately
                const swatch = swatchGrid.children[index] as HTMLElement;
                if (swatch) {
                    swatch.setCssProps({ '--swatch-bg': newColor });
                    swatch.setAttribute('title', newColor);
                }
                
                // Palette persistence only: nothing on screen derives from
                // it, so a full rebuild would be wasted work.
                this.plugin.settings.userPalette = [...palette];
                this.persistPalette();
            }
        });

        for (let i = 0; i < palette.length; i++) {
            const color = palette[i]!;
            const swatch = swatchGrid.createDiv({ cls: 'portals-colpop-swatch' });
            swatch.setCssProps({ '--swatch-bg': color });
            swatch.setAttribute('title', color);

            let clickTimeout: number | null = null;

            // 1. SINGLE CLICK: Apply color & close
            swatch.addEventListener('click', (e) => {
                e.stopPropagation();
                if (clickTimeout !== null) {
                    this.win.clearTimeout(clickTimeout);
                    this.swatchTimers.delete(clickTimeout);
                }
                const timer = this.win.setTimeout(() => {
                    clickTimeout = null;
                    this.swatchTimers.delete(timer);
                    if (this.destroyed) return;
                    this.onSelect(palette[i]!);
                    this.destroy();
                }, 200);
                clickTimeout = timer;
                this.swatchTimers.add(timer);
            });

            // 2. DOUBLE CLICK: Open hidden picker to edit
            swatch.addEventListener('dblclick', (e) => {
                e.stopPropagation();
                if (clickTimeout !== null) {
                    this.win.clearTimeout(clickTimeout); // Cancel the single-click apply
                    this.swatchTimers.delete(clickTimeout);
                    clickTimeout = null;
                }
                
                hiddenPalettePicker.dataset.index = String(i);
                hiddenPalettePicker.value = palette[i]!;
                hiddenPalettePicker.click();
            });

            // 3. RIGHT CLICK: Reset to default
            swatch.addEventListener('contextmenu', (e) => {
                e.preventDefault();
                e.stopPropagation();
                
                const defaultColor = DEFAULT_PORTALS_PALETTE[i] || '#000000';
                palette[i] = defaultColor;
                swatch.setCssProps({ '--swatch-bg': defaultColor });
                swatch.setAttribute('title', defaultColor);
                
                this.plugin.settings.userPalette = [...palette];
                this.persistPalette();
            });
        }

        // --- Keep the Custom color row from before ---
        const titleRow = this.popover.createDiv({ cls: 'portals-colpop-custom-title-row' });
        titleRow.createSpan({ text: 'Custom', cls: 'portals-colpop-label' });

        const customRow = this.popover.createDiv({ cls: 'portals-colpop-control-row' });
        const customSwatch = customRow.createDiv({ cls: 'portals-colpop-custom-swatch' });
        const picker = customSwatch.createEl('input', {
            type: 'color',
            cls: 'portals-inline-color-picker-hidden'
        });

        const seed = currentColor && currentColor.startsWith('#') ? currentColor : '#328cec';
        picker.value = seed;
        customSwatch.setCssProps({ '--swatch-bg': seed });

        customSwatch.addEventListener('click', (e) => {
            e.stopPropagation();
            picker.click();
        });
        picker.addEventListener('input', () => {
            customSwatch.setCssProps({ '--swatch-bg': picker.value });
        });
        picker.addEventListener('change', () => {
            this.onSelect(picker.value);
            this.destroy();
        });

        if (currentColor) {
            const clearBtn = customRow.createEl('button', {
                text: 'Remove color',
                cls: 'portals-reset-btn portals-colpop-clear'
            });
            clearBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.onSelect('');
                this.destroy();
            });
        }
    }

    private position() {
        if (this.destroyed) return;

        const anchorRect = this.anchor.getBoundingClientRect();
        const parentRect = this.parent.getBoundingClientRect();

        this.popover.setCssStyles({
            position: 'fixed',
            top: '0px',
            left: '0px',
            visibility: 'hidden',
            display: 'block'
        });
        const popoverRect = this.popover.getBoundingClientRect();

        // USE VISUAL VIEWPORT (Accounts for mobile keyboard)
        const viewportHeight = this.win.visualViewport ? this.win.visualViewport.height : this.win.innerHeight;
        const viewportWidth = this.win.visualViewport ? this.win.visualViewport.width : this.win.innerWidth;

        let top = 0;
        let left = 0;

        if (Platform.isMobile) {
            // Center on the *visible* screen (above keyboard)
            top = (viewportHeight - popoverRect.height) / 2;
            left = (viewportWidth - popoverRect.width) / 2;
        } else {
            // Desktop: Center vertically on the modal, stick to the left of the button
            const parentCenterY = parentRect.top + (parentRect.height / 2);
            top = parentCenterY - (popoverRect.height / 2);
            
            const gap = 8;
            left = anchorRect.left - popoverRect.width - gap;

            // Failsafes
            if (left < 10) {
                left = anchorRect.right + gap;
                if (left + popoverRect.width > viewportWidth - 10) {
                    left = viewportWidth - popoverRect.width - 10;
                }
            }
        }

        // Clamp vertically so it NEVER goes behind the keyboard or off-screen
        top = Math.max(10, Math.min(top, viewportHeight - popoverRect.height - 10));

        this.popover.setCssStyles({
            top: `${top}px`,
            left: `${left}px`,
            visibility: 'visible'
        });
    }

    private attachListeners() {
        // This prevents Obsidian from knowing you clicked the popover
        const stopEvent = (e: Event) => {
            e.stopPropagation();
            e.stopImmediatePropagation();
        };
        
        // Bind to multiple events to ensure macOS/Windows/Linux all catch it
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
        
        // 10ms delay prevents the CURRENT click from instantly closing the popover
        this.win.setTimeout(() => {
            if (!this.destroyed) {
                this.doc.addEventListener('mousedown', this.clickOutsideHandler, { capture: true });
            }
        }, 10);

        this.keyHandler = (e: KeyboardEvent) => {
            if (e.key === 'Escape') this.destroy();
        };
        this.doc.addEventListener('keydown', this.keyHandler);

        this.scrollHandler = (e: Event) => {
            if (!this.popover.contains(e.target as Node)) {
                this.destroy();
            }
        };
        this.parent.addEventListener('scroll', this.scrollHandler, { capture: true });

        // Listen for window resizes
        this.resizeHandler = () => this.position();
        this.win.addEventListener('resize', this.resizeHandler);
        // listen for mobile keyboard open and close
        if (this.win.visualViewport) {
            this.win.visualViewport.addEventListener('resize', this.resizeHandler);
        }
        this.resizeObserver = new (this.win as Window & { ResizeObserver: typeof ResizeObserver }).ResizeObserver(() => this.position());
        this.resizeObserver.observe(this.anchor);
        this.resizeObserver.observe(this.parent);
    }

    public destroy() {
        if (this.destroyed) return;
        this.destroyed = true;
        for (const timer of this.swatchTimers) this.win.clearTimeout(timer);
        this.swatchTimers.clear();
        overlayStack.remove(this.overlayLayer);
        
        this.doc.removeEventListener('mousedown', this.clickOutsideHandler, { capture: true });
        this.doc.removeEventListener('keydown', this.keyHandler);
        this.parent.removeEventListener('scroll', this.scrollHandler, { capture: true });

        this.win.removeEventListener('resize', this.resizeHandler);
        if (this.win.visualViewport) {
            this.win.visualViewport.removeEventListener('resize', this.resizeHandler);
        }
        if (this.resizeObserver) {
            this.resizeObserver.disconnect();
        }
        
        this.popover.remove();
    }
}
