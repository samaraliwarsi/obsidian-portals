export interface TaskStats {
    total: number;
    completed: number;
    isComplete: boolean;
}

interface FenceState {
    char: '`' | '~';
    length: number;
}

/**
 * Counts Markdown task-list items while ignoring anything inside fenced code
 * blocks. A line inside a code fence is never a task even if it looks like one.
 */
export function parseTasks(content: string): TaskStats {
    let total = 0;
    let completed = 0;
    let fence: FenceState | null = null;

    for (const line of content.split(/\r?\n/)) {
        const closing = line.match(/^\s{0,3}(`{3,}|~{3,})\s*$/);
        if (fence) {
            if (closing && closing[1] && closing[1][0] === fence.char && closing[1].length >= fence.length) {
                fence = null;
            }
            continue;
        }

        const opening = line.match(/^\s{0,3}(`{3,}|~{3,})/);
        if (opening && opening[1]) {
            fence = {
                char: opening[1][0] as '`' | '~',
                length: opening[1].length,
            };
            continue;
        }

        // Matches standard markdown tasks (- [ ], * [x]) and optional quote prefixes.
        const taskMatch = line.match(/^\s*(?:>\s*)?[-*+]\s*\[([ xX/>-])\]/);
        if (!taskMatch) continue;
        total++;
        if (taskMatch[1] && taskMatch[1].toLowerCase() === 'x') {
            completed++;
        }
    }

    return {
        total,
        completed,
        isComplete: total > 0 && total === completed,
    };
}
