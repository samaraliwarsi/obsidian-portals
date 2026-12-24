import { buildSpaceSectionKey, renameFolderKey, renameFolderPath } from './pathHelpers';

/** Settings records whose keys are vault paths or path-scoped composite keys. */
export interface PathPreferenceSettings {
    customIcons: Record<string, string>;
    customColors: Record<string, string>;
    hiddenItems: Record<string, boolean>;
    customTreeOrder: Record<string, number>;
    previewExcludedFiles: Record<string, boolean>;
    sectionOrders: Record<string, string[]>;
    sectionManualFolds: Record<string, Record<string, boolean>>;
    spaceSectionPrefs: Record<string, { criterion?: 'extension' | 'property'; propertyName?: string }>;
    sectionFoldDefaults: Record<string, boolean>;
}

export interface FolderSpacePathLike {
    type: string;
    path: string;
}

export interface PreferenceMigrationResult {
    changed: boolean;
    chromeChanged: boolean;
}

function migrateRecord<T>(record: Record<string, T>, mapKey: (key: string) => string): boolean {
    let changed = false;
    for (const key of Object.keys(record)) {
        const next = mapKey(key);
        if (next === key) continue;
        record[next] = record[key] as T;
        delete record[key];
        changed = true;
    }
    return changed;
}

function removeMatching<T>(record: Record<string, T>, matches: (key: string) => boolean): boolean {
    let changed = false;
    for (const key of Object.keys(record)) {
        if (!matches(key)) continue;
        delete record[key];
        changed = true;
    }
    return changed;
}

function pathMatches(candidate: string, path: string, isFolder: boolean): boolean {
    return candidate === path || (isFolder && candidate.startsWith(path + '/'));
}

/**
 * Section order keys are `folder:<space>/<full parent path>` (or
 * `folder:/<parent>` for the root space). Both the space path and the parent
 * path may need rewriting when a folder is renamed, so this parses the key
 * against the known folder portals instead of applying a blind prefix replace.
 */
function parseFolderSectionKey(
    key: string,
    folderSpaces: readonly string[],
): { spacePath: string; parentPath: string } | null {
    if (!key.startsWith('folder:')) return null;
    const rest = key.slice('folder:'.length);
    if (rest.startsWith('/')) {
        return { spacePath: '/', parentPath: rest.slice(1) };
    }
    const candidates = folderSpaces
        .filter(spacePath => spacePath && spacePath !== '/'
            && (rest === spacePath || rest.startsWith(spacePath + '/')))
        .sort((a, b) => b.length - a.length);
    for (const spacePath of candidates) {
        const parentPath = rest === spacePath ? '' : rest.slice(spacePath.length + 1);
        // A real folder-tree section parent is the portal itself or a folder
        // inside it. Reject ambiguous parses where a shorter portal prefix
        // produced a parent that is not actually inside that portal.
        if (!parentPath || parentPath === spacePath || parentPath.startsWith(spacePath + '/')) {
            return { spacePath, parentPath };
        }
    }
    return null;
}

function renameSectionKey(
    key: string,
    oldPath: string,
    newPath: string,
    folderSpaces: readonly string[],
): string {
    if (key.startsWith('folder:')) {
        const parsed = parseFolderSectionKey(key, folderSpaces);
        if (!parsed) return key;
        const nextSpace = renameFolderPath(parsed.spacePath, oldPath, newPath);
        const nextParent = renameFolderPath(parsed.parentPath, oldPath, newPath);
        if (nextSpace === parsed.spacePath && nextParent === parsed.parentPath) return key;
        return buildSpaceSectionKey('folder', nextSpace, nextParent);
    }
    if (key.startsWith('tag:')) return key;
    return renameFolderPath(key, oldPath, newPath);
}

function sectionKeyReferencesPath(
    key: string,
    path: string,
    folderSpaces: readonly string[],
    isFolder: boolean,
): boolean {
    if (key.startsWith('folder:')) {
        const parsed = parseFolderSectionKey(key, folderSpaces);
        if (!parsed) return false;
        return pathMatches(parsed.spacePath, path, isFolder)
            || pathMatches(parsed.parentPath, path, isFolder);
    }
    if (key.startsWith('tag:')) return false;
    return pathMatches(key, path, isFolder);
}

function folderScopedKeyMatches(key: string, path: string, isFolder: boolean): boolean {
    if (pathMatches(key, path, isFolder)) return true;
    if (!key.startsWith('folder:')) return false;
    return pathMatches(key.slice('folder:'.length), path, isFolder);
}

/**
 * Migrates every path-keyed preference record when a file or folder is
 * renamed/moved. `folderSpaces` must be captured before the spaces list itself
 * is changed, so folder-portal section keys can be parsed.
 */
export function migratePathPreferencesOnRename(
    settings: PathPreferenceSettings,
    folderSpaces: readonly string[],
    oldPath: string,
    newPath: string,
    isFolder: boolean,
): PreferenceMigrationResult {
    const renameExactOrFolder = (key: string): string => {
        if (isFolder) return renameFolderKey(key, oldPath, newPath);
        return key === oldPath ? newPath : key;
    };
    const renamePlainPath = (key: string): string =>
        isFolder ? renameFolderPath(key, oldPath, newPath) : (key === oldPath ? newPath : key);

    const customIconsChanged = migrateRecord(settings.customIcons, renameExactOrFolder);
    const customColorsChanged = migrateRecord(settings.customColors, renameExactOrFolder);
    const hiddenChanged = migrateRecord(settings.hiddenItems, renameExactOrFolder);
    const treeOrderChanged = migrateRecord(settings.customTreeOrder, renameExactOrFolder);
    const previewChanged = migrateRecord(settings.previewExcludedFiles, renamePlainPath);
    const sectionOrdersChanged = migrateRecord(
        settings.sectionOrders,
        key => renameSectionKey(key, oldPath, newPath, folderSpaces),
    );
    const sectionFoldsChanged = migrateRecord(
        settings.sectionManualFolds,
        key => renameSectionKey(key, oldPath, newPath, folderSpaces),
    );
    const portalPrefsChanged = migrateRecord(settings.spaceSectionPrefs, renameExactOrFolder);
    const foldDefaultsChanged = migrateRecord(settings.sectionFoldDefaults, renameExactOrFolder);

    const changed = customIconsChanged || customColorsChanged || hiddenChanged
        || treeOrderChanged || previewChanged || sectionOrdersChanged
        || sectionFoldsChanged || portalPrefsChanged || foldDefaultsChanged;
    return {
        changed,
        chromeChanged: isFolder && (customIconsChanged || customColorsChanged),
    };
}

/** Removes all path-keyed preference entries for a deleted file or folder. */
export function removePathPreferences(
    settings: PathPreferenceSettings,
    folderSpaces: readonly string[],
    path: string,
    isFolder: boolean,
): boolean {
    const plainOrFolderKey = (key: string): boolean => folderScopedKeyMatches(key, path, isFolder);
    const plainPathKey = (key: string): boolean => pathMatches(key, path, isFolder);
    const sectionKey = (key: string): boolean => sectionKeyReferencesPath(key, path, folderSpaces, isFolder);

    // Evaluate every record; a short-circuiting || would leave later records
    // uncleaned as soon as the first one changed.
    const results = [
        removeMatching(settings.customIcons, plainOrFolderKey),
        removeMatching(settings.customColors, plainOrFolderKey),
        removeMatching(settings.hiddenItems, plainOrFolderKey),
        removeMatching(settings.customTreeOrder, plainOrFolderKey),
        removeMatching(settings.previewExcludedFiles, plainPathKey),
        removeMatching(settings.sectionOrders, sectionKey),
        removeMatching(settings.sectionManualFolds, sectionKey),
        removeMatching(settings.spaceSectionPrefs, plainOrFolderKey),
        removeMatching(settings.sectionFoldDefaults, plainOrFolderKey),
    ];
    return results.some(Boolean);
}
