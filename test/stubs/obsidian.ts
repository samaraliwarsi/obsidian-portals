// Minimal stand-ins for the Obsidian API surface the pure modules touch at
// runtime. Type-only imports are erased by esbuild, so this only needs the few
// values used with `instanceof` or called directly.

export class TAbstractFile {
    path = '';
    name = '';
}

export class TFile extends TAbstractFile {
    extension = 'md';
    stat = { ctime: 0, mtime: 0, size: 0 };
    basename = '';
}

export class TFolder extends TAbstractFile {
    children: TAbstractFile[] = [];
}

export const Platform = { isMobile: false };

export class Component {
    registerEvent(ref: unknown): void { void ref; }
    registerDomEvent(): void { /* no-op */ }
    registerInterval(id: number): void { void id; }
}

export const MarkdownRenderer = {
    render: async (): Promise<void> => { /* no-op */ },
};

export class Notice {
    constructor(message?: string) { void message; }
}

export class Menu {
    addItem(cb: unknown): this { void cb; return this; }
    addSeparator(): this { return this; }
    showAtPosition(pos: unknown): void { void pos; }
}

export class Modal {
    containerEl = {} as HTMLElement;
    contentEl = {} as HTMLElement;
    open(): void { /* no-op */ }
    close(): void { /* no-op */ }
}

export class Setting {
    constructor(containerEl: unknown) { void containerEl; }
}
