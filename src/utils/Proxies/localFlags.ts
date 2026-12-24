export interface LocalStorageHost {
    loadLocalStorage(key: string): unknown;
    saveLocalStorage(key: string, data: unknown | null): void;
}

let storageHost: LocalStorageHost | null = null;

export function bindLocalStorage(host: LocalStorageHost | null): void {
    storageHost = host;
}

export function getLocalItem(key: string): string | null {
    const raw = storageHost?.loadLocalStorage(key);
    if (raw === null || raw === undefined) return null;
    return String(raw);
}

export function setLocalItem(key: string, value: string): void {
    storageHost?.saveLocalStorage(key, value);
}

export function removeLocalItem(key: string): void {
    storageHost?.saveLocalStorage(key, null);
}
