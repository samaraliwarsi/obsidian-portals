/**
 * Builds a canonical vault-relative path. Obsidian's root folder path is "/",
 * but vault paths must not begin with a slash; both "" and "/" mean root here.
 */
export function joinVaultPath(folderPath: string | null | undefined, name: string): string {
    const base = (folderPath ?? '').replace(/^\/+|\/+$/g, '');
    const child = name.replace(/^\/+/, '');
    return base ? `${base}/${child}` : child;
}

/**
 * Returns a user-facing error message for an invalid single vault path
 * component, or null when it is valid. Vault paths are built from components,
 * so separators and dot segments must never enter a rename/new-folder name.
 */
export function validateVaultPathComponent(name: string): string | null {
    if (!name) return 'Name cannot be empty.';
    if (name.trim().length === 0) return 'Name cannot be blank.';
    if (name === '.' || name === '..') return 'Name cannot be "." or "..".';
    if (name.includes('/') || name.includes('\\')) return 'Name cannot contain "/" or "\\".';
    for (const char of name) {
        const code = char.charCodeAt(0);
        if (code < 32 || code === 127) return 'Name cannot contain control characters.';
    }
    return null;
}

/** True when `path` is a non-empty path strictly inside `folderPath`. */
export function isPathUnderFolder(path: string, folderPath: string): boolean {
    if (!path || path.startsWith('/')) return false;
    if (path.split('/').some(part => part === '' || part === '.' || part === '..')) return false;
    const base = (folderPath ?? '').replace(/^\/+|\/+$/g, '');
    return base ? path.startsWith(base + '/') : true;
}

/**
 * Builds the key used for section orders/manual folds. The space path and
 * parent folder path are both included for normal spaces; for the root space,
 * keep the conventional "folder:/..." form instead of producing "folder:///".
 */
export function buildSpaceSectionKey(type: string, spacePath: string, parentPath: string): string {
    if (!spacePath || spacePath === '/') {
        const parent = parentPath === '/' ? '' : parentPath.replace(/^\/+/, '');
        return `${type}:/${parent}`;
    }
    return `${type}:${spacePath}/${parentPath}`;
}

/** Converts legacy root-space section keys such as folder:/// to folder:/. */
export function normalizeLegacySectionKey(key: string): string {
    return key.replace(/^(folder|tag):\/\/+/, '$1:/');
}

export interface FolderPortalSpaceLike {
    type: string;
    path: string;
}

/** Rewrites a vault path (or a folder-scoped key) when a folder is renamed. */
export function renameFolderPath(path: string, oldPath: string, newPath: string): string {
    if (!oldPath || oldPath === '/') return path;
    if (path === oldPath) return newPath;
    if (path.startsWith(oldPath + '/')) return newPath + path.slice(oldPath.length);
    return path;
}

/** Rewrites both plain path keys and tab-scoped `folder:<path>` keys. */
export function renameFolderKey(key: string, oldPath: string, newPath: string): string {
    if (key.startsWith('folder:')) {
        const rest = key.slice('folder:'.length);
        const renamed = renameFolderPath(rest, oldPath, newPath);
        return renamed === rest ? key : `folder:${renamed}`;
    }
    return renameFolderPath(key, oldPath, newPath);
}

/**
 * True when this folder is protected from deletion/hiding because it is a
 * folder portal or contains a configured portal folder. The vault root "/" is
 * always protected. Renaming and moving are migrated automatically.
 */
export function isProtectedPortalFolderPath(
    folderPath: string,
    spaces: readonly FolderPortalSpaceLike[]
): boolean {
    if (folderPath === '/') return true;
    return spaces.some(space =>
        space.type === 'folder' &&
        (space.path === folderPath || space.path.startsWith(folderPath + '/'))
    );
}

export interface LegacySectionKeySettings {
    sectionOrders?: Record<string, string[]>;
    sectionManualFolds?: Record<string, Record<string, boolean>>;
}

/**
 * One-time, idempotent migration for section keys created by the old root-space
 * join (folder:/// and folder://Portals). Returns true if anything changed.
 */
export function migrateLegacySectionKeys(settings: LegacySectionKeySettings): boolean {
    let changed = false;

    if (settings.sectionOrders) {
        for (const [key, order] of Object.entries(settings.sectionOrders)) {
            const normalized = normalizeLegacySectionKey(key);
            if (normalized === key) continue;
            changed = true;
            const existing = settings.sectionOrders[normalized];
            if (existing) {
                const merged = [...existing];
                for (const item of order) {
                    if (!merged.includes(item)) merged.push(item);
                }
                settings.sectionOrders[normalized] = merged;
            } else {
                settings.sectionOrders[normalized] = [...order];
            }
            delete settings.sectionOrders[key];
        }
    }

    if (settings.sectionManualFolds) {
        for (const [key, folds] of Object.entries(settings.sectionManualFolds)) {
            const normalized = normalizeLegacySectionKey(key);
            if (normalized === key) continue;
            changed = true;
            settings.sectionManualFolds[normalized] = {
                ...(settings.sectionManualFolds[normalized] ?? {}),
                ...folds,
            };
            delete settings.sectionManualFolds[key];
        }
    }

    return changed;
}
