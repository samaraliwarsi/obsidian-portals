// Test double for src/pipeline/rows.ts.
//
// sectionsRenderer imports Rows for drawing, which drags in the whole row/menu/
// modal graph (and therefore more Obsidian runtime surface than these tests
// need). The grouping and filtering logic under test never calls it.

export class Rows {
    static file(): unknown { return {}; }
    static branch(): unknown { return {}; }
    static applyIconAndColor(): void { /* no-op */ }
}
