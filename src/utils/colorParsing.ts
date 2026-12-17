export interface ParsedColor {
    /** Normalized 6-digit hex used by the native color input. */
    hex: string;
    opacity: number;
    /** True when the input explicitly carried an alpha value. */
    hasExplicitOpacity: boolean;
}

const HEX_COLOR_RE = /^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const RGB_COLOR_RE = /^rgba?\(\s*([0-9]+(?:\.[0-9]+)?)\s*,\s*([0-9]+(?:\.[0-9]+)?)\s*,\s*([0-9]+(?:\.[0-9]+)?)(?:\s*,\s*([0-9]*\.?[0-9]+%?))?\s*\)$/i;

function clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value));
}

function roundOpacity(value: number): number {
    return Number(clamp(value, 0, 1).toFixed(3));
}

function parseAlpha(raw: string): number {
    const trimmed = raw.trim();
    if (trimmed.endsWith('%')) {
        const percent = parseFloat(trimmed.slice(0, -1));
        return Number.isFinite(percent) ? roundOpacity(percent / 100) : 1;
    }
    const numeric = parseFloat(trimmed);
    return Number.isFinite(numeric) ? roundOpacity(numeric) : 1;
}

function channelHex(value: string): string {
    const n = clamp(Math.round(parseFloat(value)), 0, 255);
    return n.toString(16).padStart(2, '0');
}

export function parseColorValue(value: string | null | undefined): ParsedColor | null {
    if (!value) return null;
    const trimmed = value.trim();
    if (!trimmed) return null;

    if (trimmed.toLowerCase() === 'transparent') {
        return { hex: '#000000', opacity: 0, hasExplicitOpacity: true };
    }

    const hexMatch = HEX_COLOR_RE.exec(trimmed);
    if (hexMatch?.[1]) {
        let digits = hexMatch[1].toLowerCase();
        if (digits.length === 3 || digits.length === 4) {
            digits = digits.split('').map(ch => ch + ch).join('');
        }
        const hex = '#' + digits.slice(0, 6);
        if (digits.length === 8) {
            const alpha = parseInt(digits.slice(6, 8), 16) / 255;
            return { hex, opacity: roundOpacity(alpha), hasExplicitOpacity: true };
        }
        return { hex, opacity: 1, hasExplicitOpacity: false };
    }

    const rgbMatch = RGB_COLOR_RE.exec(trimmed);
    if (rgbMatch?.[1] && rgbMatch[2] && rgbMatch[3]) {
        const hex = '#' + channelHex(rgbMatch[1]) + channelHex(rgbMatch[2]) + channelHex(rgbMatch[3]);
        const hasExplicitOpacity = rgbMatch[4] !== undefined;
        return {
            hex,
            opacity: hasExplicitOpacity ? parseAlpha(rgbMatch[4]!) : 1,
            hasExplicitOpacity,
        };
    }

    return null;
}

export function formatHexForDisplay(hex: string, opacity: number): string {
    const parsed = parseColorValue(hex);
    const normalized = parsed?.hex ?? '#328cec';
    const alpha = Number.isFinite(opacity) ? clamp(opacity, 0, 1) : 1;
    if (alpha >= 1) return normalized;
    const byte = Math.round(alpha * 255).toString(16).padStart(2, '0');
    return normalized + byte;
}

export function formatRgba(hex: string, opacity: number): string {
    const parsed = parseColorValue(hex);
    const normalizedHex = parsed?.hex ?? '#328cec';
    const r = parseInt(normalizedHex.slice(1, 3), 16);
    const g = parseInt(normalizedHex.slice(3, 5), 16);
    const b = parseInt(normalizedHex.slice(5, 7), 16);
    const alpha = Number.isFinite(opacity) ? clamp(opacity, 0, 1) : 1;
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
