// Per-device overrides for density settings.
//
// Cloud on (default): the value lives in data.json and syncs with the vault.
// Cloud off: this device reads a value from localStorage instead. The synced
// entry is left untouched in data.json — other devices may still use it, and
// deleting a key from a whole-file-synced settings blob is how sync conflicts
// start. The override only changes what this device reads.

import { getLocalItem, removeLocalItem, setLocalItem } from './Proxies/localFlags';

export type DeviceDensityKey = 'compactTabs' | 'compactTree';

export const DEVICE_DENSITY_KEYS: DeviceDensityKey[] = ['compactTabs', 'compactTree'];

const PREFIX = 'portals-local:';

export function readDeviceOverride(key: DeviceDensityKey): boolean | null {
    const raw = getLocalItem(PREFIX + key);
    if (raw === 'true') return true;
    if (raw === 'false') return false;
    return null;
}

export function writeDeviceOverride(key: DeviceDensityKey, value: boolean): void {
    setLocalItem(PREFIX + key, String(value));
}

export function clearDeviceOverride(key: DeviceDensityKey): void {
    removeLocalItem(PREFIX + key);
}
