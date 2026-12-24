import { Platform } from 'obsidian';
import SortableJS, { Options } from 'sortablejs';

export interface CrossDocSortableOptions {
    draggable?: string;
    handle?: string;
    delay?: number;
    delayOnTouchOnly?: boolean;
    touchStartThreshold?: number;
    scrollSensitivity?: number;
    direction?: 'horizontal' | 'vertical' | 'auto';
    fallbackClass?: string;
    animation?: number;
    group?: string | Record<string, unknown>;
    swapThreshold?: number;
    invertSwap?: boolean;
    /** Observe the owning window in capture phase instead of only the
     * container. Needed when an app-level touch handler sits above the list. */
    windowStart?: boolean;
    onStart?: () => void;
    onEnd?: () => void;
}

type DragSource = 'touch' | 'mouse';

interface DragSession {
    item: HTMLElement;
    target: Element;
    source: DragSource;
    downEvent: Event;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    timer: number | null;
    menuTimer: number | null;
    watchdog: number | null;
    armed: boolean;
    dragging: boolean;
    originalOpacity: string;
    horizontal: boolean;
    ghostStartLeft: number;
    ghostStartTop: number;
    originWidth: number;
    originHeight: number;
    originalOrder: HTMLElement[] | null;
    scrollParent: HTMLElement | null;
    raf: number | null;
    pointerId: number | null;
    touchId: number | null;
    /** Touch presses with a delay are long-press candidates; suppress the
     * browser/Obsidian context menu while the finger is down and show it on
     * release if the press never became a drag. */
    suppressMenu: boolean;
    menuRequested: boolean;
}

let activeInstance: CrossDocSortable | null = null;

function setActiveInstance(instance: CrossDocSortable | null): void {
    activeInstance = instance;
}

/** True while any cross-document sortable is actually dragging. The render
 * bus uses this so a rebuild can never remove the node under the finger. */
export function isCrossDocSortableDragging(): boolean {
    return activeInstance?.isDragging() === true;
}

/**
 * SortableJS resolves its drag listeners and element lookup against the global
 * document/window. Obsidian 1.16's Native interface puts sidebar views and
 * settings in their own documents, so dragging there needs an owner-document
 * implementation. Mobile also uses this path in both Native-interface modes so
 * touch, context menu and long-press handling stay identical.
 *
 * Desktop main-window usages keep the existing SortableJS implementation.
 */
export default class CrossDocSortable {
    private readonly native: SortableJS | null = null;
    private readonly el: HTMLElement;
    private readonly options: CrossDocSortableOptions;
    private readonly doc: Document;
    private readonly win: Window;
    private readonly usesPointer: boolean;
    private readonly startOnWindow: boolean;
    private session: DragSession | null = null;
    private destroyed = false;
    private suppressClickUntil = 0;
    private readonly claimedEvents = new WeakSet<Event>();

    private readonly onPointerDown = (event: Event): void => {
        const e = event as PointerEvent;
        if (!this.claim(event)) return;
        if (e.pointerType === 'touch') return;
        if (e.button !== 0) return;
        this.handleDown(e, e.target, 'mouse', e.clientX, e.clientY, e.pointerId, null);
    };
    private readonly onMouseDown = (event: Event): void => {
        const e = event as MouseEvent;
        if (!this.claim(event)) return;
        if (e.button !== 0) return;
        this.handleDown(e, e.target, 'mouse', e.clientX, e.clientY, null, null);
    };
    private readonly onTouchStart = (event: Event): void => {
        const e = event as TouchEvent;
        if (!this.claim(event)) return;
        // A missing old identifier means its touchend/touchcancel was lost
        // (e.g. the row was replaced). Drop the stale session instead of
        // ignoring every new touch for the watchdog duration.
        const active = activeInstance?.session ?? null;
        if (active?.source === 'touch' && active.touchId !== null
            && !this.hasTouch(e.touches, active.touchId)
            && !this.hasTouch(e.changedTouches, active.touchId)) {
            activeInstance?.cancelActive();
        }
        const touch = e.changedTouches[0] ?? e.touches[0];
        if (!touch) return;
        this.handleDown(event, e.target, 'touch', touch.clientX, touch.clientY, null, touch.identifier);
    };

    private readonly onPointerMove = (event: Event): void => {
        const e = event as PointerEvent;
        if (!this.claim(event)) return;
        const session = this.session;
        if (!session || session.source !== 'mouse' || session.pointerId !== e.pointerId) return;
        this.handleMove(e, e.clientX, e.clientY);
    };
    private readonly onPointerUp = (event: Event): void => {
        const e = event as PointerEvent;
        if (!this.claim(event)) return;
        const session = this.session;
        if (!session || session.source !== 'mouse' || session.pointerId !== e.pointerId) return;
        this.handleUp();
    };
    private readonly onPointerCancel = (event: Event): void => {
        const e = event as PointerEvent;
        if (!this.claim(event)) return;
        const session = this.session;
        if (!session || session.source !== 'mouse' || session.pointerId !== e.pointerId) return;
        this.cancelActive();
    };
    private readonly onMouseMove = (event: Event): void => {
        const e = event as MouseEvent;
        if (!this.claim(event)) return;
        const session = this.session;
        if (!session || session.source !== 'mouse') return;
        this.handleMove(e, e.clientX, e.clientY);
    };
    private readonly onMouseUp = (event: Event): void => {
        if (!this.claim(event)) return;
        const session = this.session;
        if (!session || session.source !== 'mouse') return;
        this.handleUp();
    };
    private readonly onTouchMove = (event: Event): void => {
        const e = event as TouchEvent;
        if (!this.claim(event)) return;
        const session = this.session;
        if (!session || session.source !== 'touch') return;
        const touch = this.findTouch(e.touches, session.touchId) ?? this.findTouch(e.changedTouches, session.touchId);
        if (!touch) return;
        this.handleMove(e, touch.clientX, touch.clientY);
    };
    private readonly onTouchEnd = (event: Event): void => {
        const e = event as TouchEvent;
        if (!this.claim(event)) return;
        const session = this.session;
        if (!session || session.source !== 'touch') return;
        if (!this.hasTouch(e.changedTouches, session.touchId)) return;
        this.handleUp();
    };
    private readonly onTouchCancel = (event: Event): void => {
        const e = event as TouchEvent;
        if (!this.claim(event)) return;
        const session = this.session;
        if (!session || session.source !== 'touch') return;
        if (!this.hasTouch(e.changedTouches, session.touchId)) return;
        this.cancelActive();
    };

    // The context menu is a capture-phase listener so it runs before the tab /
    // stack handlers that would open a menu while a drag is being prepared.
    private readonly onContextMenuCapture = (e: Event): void => {
        const session = this.session;
        if (!session) return;
        if (session.dragging || session.suppressMenu) {
            // Suppress the browser/Obsidian menu. A suppressed long press is
            // replayed as a contextmenu event on release when it never became
            // a drag (see handleUp).
            session.menuRequested = true;
            e.preventDefault();
            e.stopImmediatePropagation();
            return;
        }
        // Immediate-drag targets (e.g. the reorder handle) can still open their
        // normal context menu; abandon the pending gesture instead.
        this.cancelActive();
    };
    private readonly onClickCapture = (event: Event): void => {
        const e = event as MouseEvent;
        if (this.session?.dragging || Date.now() < this.suppressClickUntil) {
            e.preventDefault();
            e.stopImmediatePropagation();
        }
    };
    private readonly onWindowBlur = (): void => {
        this.cancelActive();
    };
    private readonly onVisibilityChange = (): void => {
        if (this.doc.hidden) this.cancelActive();
    };
    private readonly onDragStart = (e: Event): void => {
        if (this.session) e.preventDefault();
    };

    constructor(el: HTMLElement, options: CrossDocSortableOptions) {
        this.el = el;
        this.options = options;
        this.doc = el.doc;
        this.win = el.win;

        if (!Platform.isMobile && el.ownerDocument === document) {
            this.native = new SortableJS(el, options as Options);
            this.usesPointer = false;
            this.startOnWindow = false;
            return;
        }

        this.usesPointer = 'PointerEvent' in this.win;
        this.startOnWindow = options.windowStart === true;
        if (this.startOnWindow) {
            const hosts: EventTarget[] = [this.win, this.doc, this.el];
            for (const host of hosts) {
                if (this.usesPointer) host.addEventListener('pointerdown', this.onPointerDown, true);
                else host.addEventListener('mousedown', this.onMouseDown, true);
                host.addEventListener('touchstart', this.onTouchStart, { passive: true, capture: true });
            }
        } else {
            if (this.usesPointer) this.el.addEventListener('pointerdown', this.onPointerDown);
            else this.el.addEventListener('mousedown', this.onMouseDown);
            this.el.addEventListener('touchstart', this.onTouchStart, { passive: true });
        }
        this.el.addEventListener('dragstart', this.onDragStart);

        // Window capture runs before Obsidian's own document/element handlers,
        // so a sidebar/panel swipe handler cannot swallow a drag.
        this.win.addEventListener('contextmenu', this.onContextMenuCapture, true);
        this.doc.addEventListener('contextmenu', this.onContextMenuCapture, true);
        this.win.addEventListener('click', this.onClickCapture, true);
        this.doc.addEventListener('click', this.onClickCapture, true);
        this.doc.addEventListener('visibilitychange', this.onVisibilityChange);
        this.win.addEventListener('blur', this.onWindowBlur);
    }

    public isDragging(): boolean {
        return this.session?.dragging === true;
    }

    private claim(e: Event): boolean {
        if (this.claimedEvents.has(e)) return false;
        this.claimedEvents.add(e);
        return true;
    }

    public destroy(): void {
        if (this.native) {
            this.native.destroy();
            return;
        }
        if (this.destroyed) return;
        this.destroyed = true;

        const session = this.session;
        if (session) {
            if (session.dragging) this.finishDrag(session, true);
            else this.cleanupPending(session);
        }
        if (activeInstance === this) setActiveInstance(null);

        if (this.startOnWindow) {
            const hosts: EventTarget[] = [this.win, this.doc, this.el];
            for (const host of hosts) {
                host.removeEventListener('pointerdown', this.onPointerDown, true);
                host.removeEventListener('mousedown', this.onMouseDown, true);
                host.removeEventListener('touchstart', this.onTouchStart, true);
            }
        } else {
            this.el.removeEventListener('pointerdown', this.onPointerDown);
            this.el.removeEventListener('mousedown', this.onMouseDown);
            this.el.removeEventListener('touchstart', this.onTouchStart);
        }
        this.el.removeEventListener('dragstart', this.onDragStart);

        this.win.removeEventListener('contextmenu', this.onContextMenuCapture, true);
        this.doc.removeEventListener('contextmenu', this.onContextMenuCapture, true);
        this.win.removeEventListener('click', this.onClickCapture, true);
        this.doc.removeEventListener('click', this.onClickCapture, true);
        this.doc.removeEventListener('visibilitychange', this.onVisibilityChange);
        this.win.removeEventListener('blur', this.onWindowBlur);
    }

    private handleDown(
        downEvent: Event,
        target: EventTarget | null,
        source: DragSource,
        clientX: number,
        clientY: number,
        pointerId: number | null,
        touchId: number | null,
    ): void {
        if (this.destroyed) return;
        // Only one mouse button can be down at a time. A new mouse press while
        // an old mouse session is still open means its pointerup was lost.
        if (source === 'mouse'
            && activeInstance?.session?.source === 'mouse'
            && activeInstance.session.downEvent !== downEvent) {
            activeInstance.cancelActive();
        }
        if (this.session) return;
        if (activeInstance && activeInstance !== this) {
            if (activeInstance.session) return;
            setActiveInstance(null);
        }

        // Do not rely on `instanceof Element`: before Obsidian 1.16.2 that
        // failed for events from a Native-interface sidebar document.
        let targetEl: Element | null = null;
        if (target && typeof (target as Element).closest === 'function') {
            targetEl = target as Element;
        } else if (target && 'parentElement' in target) {
            targetEl = (target as Node).parentElement;
        }
        if (!targetEl || !this.el.contains(targetEl)) return;

        const item = this.findDraggable(targetEl);
        if (!item) return;
        if (this.options.handle && !targetEl.closest(this.options.handle)) return;
        if (!this.options.handle && targetEl.closest('input, textarea, select, button, a, [contenteditable="true"], [contenteditable=""]')) {
            return;
        }

        const rawDelay = source === 'touch'
            ? (this.options.delay ?? 0)
            : (this.options.delayOnTouchOnly ? 0 : (this.options.delay ?? 0));
        const delay = Math.max(0, rawDelay);
        const suppressMenu = source === 'touch' && delay > 0;

        const session: DragSession = {
            item,
            target: targetEl,
            source,
            downEvent,
            startX: clientX,
            startY: clientY,
            lastX: clientX,
            lastY: clientY,
            timer: null,
            menuTimer: null,
            watchdog: null,
            armed: delay <= 0,
            dragging: false,
            originalOpacity: item.style.opacity,
            horizontal: false,
            ghostStartLeft: 0,
            ghostStartTop: 0,
            originWidth: 0,
            originHeight: 0,
            originalOrder: null,
            scrollParent: null,
            raf: null,
            pointerId,
            touchId,
            suppressMenu,
            menuRequested: false,
        };
        this.session = session;
        setActiveInstance(this);
        item.classList.add('portals-sortable-pending');

        this.bindSessionListeners(session);

        session.watchdog = this.win.setTimeout(() => {
            if (this.session === session) this.cancelActive();
        }, 30000);

        if (delay > 0) {
            session.timer = this.win.setTimeout(() => {
                session.timer = null;
                if (this.session !== session || session.dragging) return;
                session.armed = true;
                item.classList.add('portals-sortable-grabbed');
                item.setCssProps({ opacity: '0.75' });
            }, delay);
        }
        if (suppressMenu) {
            // Context menu opens on release after a longer hold (or as soon as
            // the platform actually asks for it), not merely because the
            // short drag delay elapsed.
            session.menuTimer = this.win.setTimeout(() => {
                session.menuTimer = null;
                if (this.session !== session) return;
                session.menuRequested = true;
            }, Math.max(500, delay + 150));
        }
    }

    private handleMove(evt: Event, x: number, y: number): void {
        const session = this.session;
        if (!session) return;

        session.lastX = x;
        session.lastY = y;
        const dx = x - session.startX;
        const dy = y - session.startY;
        const distance = Math.hypot(dx, dy);
        const configuredThreshold = this.options.touchStartThreshold ?? 5;
        // Fingers jitter during a press. Cancel only after a clearly larger
        // movement before the hold completes, then start the drag promptly
        // (2px) once the hold has completed.
        const cancelThreshold = session.source === 'touch'
            ? Math.max(configuredThreshold, 10)
            : configuredThreshold;
        const dragThreshold = session.source === 'touch'
            ? Math.max(2, configuredThreshold / 2)
            : configuredThreshold;

        if (!session.dragging) {
            if (session.timer !== null) {
                // A move before the long-press delay is a scroll tap or scroll
                // start, not a drag.
                if (distance >= cancelThreshold) this.cancelPending();
                return;
            }
            if (!session.armed) return;
            // A long press has elapsed. Never let the page scroll while the
            // user is starting the drag; otherwise the row scrolls away.
            if (session.source === 'touch' && session.suppressMenu && evt.cancelable) {
                evt.preventDefault();
            }
            if (distance < dragThreshold) return;
            this.beginDrag(session);
        }

        if (evt.cancelable) evt.preventDefault();
        this.updateOrder(session);
        this.startAutoScroll(session);
    }

    private handleUp(): void {
        const session = this.session;
        if (!session) return;
        this.clearSessionTimer(session);

        if (session.dragging) {
            this.finishDrag(session, false);
            return;
        }

        const shouldOpenMenu = session.suppressMenu && session.menuRequested;
        const target = session.target;
        const x = session.lastX;
        const y = session.lastY;
        this.cleanupPending(session);

        if (shouldOpenMenu) {
            this.suppressClickUntil = Date.now() + 450;
            this.dispatchContextMenu(target, x, y);
        }
    }

    private cancelActive(): void {
        const session = this.session;
        if (!session) return;
        this.clearSessionTimer(session);
        if (session.dragging) this.finishDrag(session, true);
        else this.cleanupPending(session);
    }

    /** Cancel without finishing: used when a move crosses the slop before the
     * long-press delay, so the native scroll can take over. */
    private cancelPending(): void {
        const session = this.session;
        if (!session) return;
        this.clearSessionTimer(session);
        this.cleanupPending(session);
    }

    private beginDrag(session: DragSession): void {
        if (session.dragging) return;
        const item = session.item;
        const rect = item.getBoundingClientRect();

        session.ghostStartLeft = rect.left;
        session.ghostStartTop = rect.top;
        session.originWidth = rect.width;
        session.originHeight = rect.height;
        session.horizontal = this.detectHorizontal(item);
        session.originalOrder = Array.from(this.el.children) as HTMLElement[];
        session.scrollParent = this.findScrollParent(session.horizontal);
        session.dragging = true;
        if (session.menuTimer !== null) {
            this.win.clearTimeout(session.menuTimer);
            session.menuTimer = null;
        }

        if (session.pointerId !== null && typeof this.el.setPointerCapture === 'function') {
            try {
                this.el.setPointerCapture(session.pointerId);
            } catch {
                // Capture is an enhancement; document listeners still work.
            }
        }

        item.classList.remove('portals-sortable-pending', 'portals-sortable-grabbed');
        item.classList.add('portals-sortable-dragging');
        item.setCssProps({ opacity: '0.5' });

        try {
            this.options.onStart?.();
        } catch (err) {
            console.error('[Portals] sortable onStart failed', err);
        }
    }

    private finishDrag(session: DragSession, cancelled: boolean): void {
        if (!session.dragging) {
            this.cleanupPending(session);
            return;
        }
        this.clearSessionTimer(session);
        this.stopAutoScroll(session);

        if (cancelled && session.originalOrder) {
            const current = new Set(Array.from(this.el.children));
            for (const child of session.originalOrder) {
                if (current.has(child)) this.el.appendChild(child);
            }
        }

        session.dragging = false;
        session.item.classList.remove('portals-sortable-dragging', 'portals-sortable-pending', 'portals-sortable-grabbed');
        session.item.setCssProps({ opacity: session.originalOpacity });
        this.suppressClickUntil = Date.now() + 350;

        this.releasePointerCapture(session);
        this.unbindSessionListeners();
        if (this.session === session) this.session = null;
        if (activeInstance === this) setActiveInstance(null);

        try {
            this.options.onEnd?.();
        } catch (err) {
            console.error('[Portals] sortable onEnd failed', err);
        }
    }

    private cleanupPending(session: DragSession): void {
        this.clearSessionTimer(session);
        this.stopAutoScroll(session);
        session.item.classList.remove('portals-sortable-pending', 'portals-sortable-dragging', 'portals-sortable-grabbed');
        session.item.setCssProps({ opacity: session.originalOpacity });
        this.releasePointerCapture(session);
        this.unbindSessionListeners();
        if (this.session === session) this.session = null;
        if (activeInstance === this) setActiveInstance(null);
    }

    private clearSessionTimer(session: DragSession): void {
        if (session.timer !== null) {
            this.win.clearTimeout(session.timer);
            session.timer = null;
        }
        if (session.menuTimer !== null) {
            this.win.clearTimeout(session.menuTimer);
            session.menuTimer = null;
        }
        if (session.watchdog !== null) {
            this.win.clearTimeout(session.watchdog);
            session.watchdog = null;
        }
    }

    private bindSessionListeners(session: DragSession): void {
        const hosts: EventTarget[] = [this.win, this.doc, this.el];
        for (const host of hosts) {
            if (session.source === 'touch') {
                host.addEventListener('touchmove', this.onTouchMove, { passive: false, capture: true });
                host.addEventListener('touchend', this.onTouchEnd, true);
                host.addEventListener('touchcancel', this.onTouchCancel, true);
            } else if (this.usesPointer) {
                host.addEventListener('pointermove', this.onPointerMove, true);
                host.addEventListener('pointerup', this.onPointerUp, true);
                host.addEventListener('pointercancel', this.onPointerCancel, true);
            } else {
                host.addEventListener('mousemove', this.onMouseMove, true);
                host.addEventListener('mouseup', this.onMouseUp, true);
            }
        }
    }

    private unbindSessionListeners(): void {
        const hosts: EventTarget[] = [this.win, this.doc, this.el];
        for (const host of hosts) {
            host.removeEventListener('touchmove', this.onTouchMove, true);
            host.removeEventListener('touchend', this.onTouchEnd, true);
            host.removeEventListener('touchcancel', this.onTouchCancel, true);
            host.removeEventListener('pointermove', this.onPointerMove, true);
            host.removeEventListener('pointerup', this.onPointerUp, true);
            host.removeEventListener('pointercancel', this.onPointerCancel, true);
            host.removeEventListener('mousemove', this.onMouseMove, true);
            host.removeEventListener('mouseup', this.onMouseUp, true);
        }
    }

    private releasePointerCapture(session: DragSession): void {
        if (session.pointerId === null || typeof this.el.hasPointerCapture !== 'function') return;
        try {
            if (this.el.hasPointerCapture(session.pointerId)) {
                this.el.releasePointerCapture(session.pointerId);
            }
        } catch {
            // Pointer capture may already be gone after cancellation.
        }
    }

    private updateOrder(session: DragSession): void {
        const item = session.item;
        const siblings = (Array.from(this.el.children) as HTMLElement[]).filter(child =>
            child !== item && this.matchesDraggable(child)
        );
        if (siblings.length === 0) return;

        const centerX = session.ghostStartLeft + (session.lastX - session.startX) + session.originWidth / 2;
        const centerY = session.ghostStartTop + (session.lastY - session.startY) + session.originHeight / 2;

        let inserted = false;
        for (const sibling of siblings) {
            const rect = sibling.getBoundingClientRect();
            const midpoint = session.horizontal
                ? rect.left + rect.width / 2
                : rect.top + rect.height / 2;
            const beforeMidpoint = session.horizontal ? centerX < midpoint : centerY < midpoint;
            if (beforeMidpoint) {
                if (item.nextElementSibling !== sibling) this.el.insertBefore(item, sibling);
                inserted = true;
                break;
            }
        }
        if (!inserted) {
            const last = siblings[siblings.length - 1];
            if (last && item.previousElementSibling !== last) {
                this.el.insertBefore(item, last.nextElementSibling);
            }
        }
    }

    private startAutoScroll(session: DragSession): void {
        if (session.raf !== null || !session.scrollParent) return;
        const tick = (): void => {
            if (this.session !== session || !session.dragging) {
                session.raf = null;
                return;
            }
            this.autoScroll(session);
            this.updateOrder(session);
            session.raf = this.win.requestAnimationFrame(tick);
        };
        session.raf = this.win.requestAnimationFrame(tick);
    }

    private stopAutoScroll(session: DragSession): void {
        if (session.raf === null) return;
        this.win.cancelAnimationFrame(session.raf);
        session.raf = null;
    }

    private autoScroll(session: DragSession): void {
        const parent = session.scrollParent;
        if (!parent) return;
        const rect = parent.getBoundingClientRect();
        const edge = Math.max(8, this.options.scrollSensitivity ?? 30);
        const centerX = session.ghostStartLeft + (session.lastX - session.startX) + session.originWidth / 2;
        const centerY = session.ghostStartTop + (session.lastY - session.startY) + session.originHeight / 2;
        const speed = 10;
        if (session.horizontal) {
            if (centerX < rect.left + edge) parent.scrollLeft -= speed;
            else if (centerX > rect.right - edge) parent.scrollLeft += speed;
        } else {
            if (centerY < rect.top + edge) parent.scrollTop -= speed;
            else if (centerY > rect.bottom - edge) parent.scrollTop += speed;
        }
    }

    private findScrollParent(horizontal: boolean): HTMLElement | null {
        let current: HTMLElement | null = this.el;
        while (current && current !== this.doc.body) {
            const style = this.win.getComputedStyle(current);
            const overflow = horizontal ? style.overflowX : style.overflowY;
            const scrollable = horizontal
                ? current.scrollWidth > current.clientWidth + 1
                : current.scrollHeight > current.clientHeight + 1;
            if (scrollable && /(auto|scroll)/.test(overflow)) return current;
            current = current.parentElement;
        }
        return null;
    }

    private dispatchContextMenu(target: Element, x: number, y: number): void {
        if (!target.isConnected) return;
        try {
            const MouseEventCtor = (this.win as typeof window).MouseEvent;
            const evt = new MouseEventCtor('contextmenu', {
                bubbles: true,
                cancelable: true,
                view: this.win,
                clientX: x,
                clientY: y,
                screenX: x,
                screenY: y,
                button: 2,
                buttons: 0,
            });
            // Obsidian code reads event.doc; synthetic events are not patched
            // by the app's event bridge, so attach the owning document.
            try {
                Object.defineProperty(evt, 'doc', { value: this.doc, configurable: true });
                Object.defineProperty(evt, 'win', { value: this.win, configurable: true });
            } catch {
                // Non-configurable prototype properties are fine; try a plain
                // assignment for the cross-document context menu helpers.
                try {
                    (evt as unknown as { doc: Document }).doc = this.doc;
                    (evt as unknown as { win: Window }).win = this.win;
                } catch {
                    // Handlers fall back to activeDocument.
                }
            }
            target.dispatchEvent(evt);
        } catch (err) {
            console.error('[Portals] failed to replay context menu', err);
        }
    }

    private findDraggable(target: Element): HTMLElement | null {
        const selector = this.options.draggable;
        if (!selector) return null;
        const matched = target.closest<HTMLElement>(selector);
        if (!matched || matched.parentElement !== this.el || !('offsetHeight' in matched)) return null;
        return matched;
    }

    private matchesDraggable(el: Element): boolean {
        const selector = this.options.draggable;
        return Boolean(selector && el.matches(selector));
    }

    private detectHorizontal(item: HTMLElement): boolean {
        if (this.options.direction === 'horizontal') return true;
        if (this.options.direction === 'vertical') return false;
        const others = (Array.from(this.el.children) as HTMLElement[]).filter(child =>
            child !== item && this.matchesDraggable(child)
        );
        if (others.length === 0) return false;
        const a = item.getBoundingClientRect();
        const b = others[0]!.getBoundingClientRect();
        return Math.abs(b.left - a.left) > Math.abs(b.top - a.top);
    }

    private findTouch(list: TouchList, id: number | null): Touch | null {
        for (let i = 0; i < list.length; i++) {
            const touch = list.item(i);
            if (touch && (id === null || touch.identifier === id)) return touch;
        }
        return null;
    }

    private hasTouch(list: TouchList, id: number | null): boolean {
        if (id === null) return true;
        return this.findTouch(list, id) !== null;
    }
}
