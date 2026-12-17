const ISO_OR_DMY_DATE_RE = /^(\d{4})-(\d{1,2})-(\d{1,2})$/;
const YEAR_LAST_DATE_RE = /^(\d{1,2})-(\d{1,2})-(\d{4})$/;
const ISO_DATETIME_RE = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?$/;

function makeValidatedLocalDate(year: number, month: number, day: number): Date | null {
    if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    const date = new Date(year, month - 1, day);
    if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
        return null;
    }
    return date;
}

// Parses a date-only string in local time. Accepts YYYY-MM-DD and the legacy
// DD-MM-YYYY form; rejects invalid days/months instead of letting Date roll over.
export function parseLocalDate(dateStr: string): Date | null {
    if (!dateStr) return null;
    const trimmed = dateStr.trim();
    if (!trimmed) return null;

    const isoMatch = ISO_OR_DMY_DATE_RE.exec(trimmed);
    if (isoMatch) {
        return makeValidatedLocalDate(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]));
    }

    const yearLastMatch = YEAR_LAST_DATE_RE.exec(trimmed);
    if (yearLastMatch) {
        return makeValidatedLocalDate(Number(yearLastMatch[3]), Number(yearLastMatch[2]), Number(yearLastMatch[1]));
    }

    // Explicit ISO datetime only; do not fall back to Date's arbitrary string
    // heuristics (new Date("2"), new Date("Phase 3"), etc.).
    if (ISO_DATETIME_RE.test(trimmed)) {
        const d = new Date(trimmed.replace(' ', 'T'));
        if (!isNaN(d.getTime())) return d;
    }

    return null;
}

/**
 * Returns the difference in days between two dates, ignoring time.
 */
export function getDaysDifference(targetDate: Date, baseDate: Date = new Date()): number {
    const t = new Date(targetDate);
    t.setHours(0, 0, 0, 0);
    
    const b = new Date(baseDate);
    b.setHours(0, 0, 0, 0);
    
    const diffTime = t.getTime() - b.getTime();
    return Math.round(diffTime / (1000 * 60 * 60 * 24));
}

/**
 * Formats a Date object into a YYYY-MM-DD string using local time.
 * Avoids the UTC shift bug of toISOString().
 */
export function formatLocalDate(date: Date,): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

export function formatDisplayDate(date: Date, format: 'YYYY-MM-DD' | 'DD-MM-YYYY' | 'MM-DD-YYYY'): string {
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');

    switch (format) {
        case 'DD-MM-YYYY': return `${dd}-${mm}-${yyyy}`;
        case 'MM-DD-YYYY': return `${mm}-${dd}-${yyyy}`;
        default: return `${yyyy}-${mm}-${dd}`;
    }
}