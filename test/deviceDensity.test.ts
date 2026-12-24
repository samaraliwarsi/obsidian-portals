import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bindLocalStorage } from '../src/utils/Proxies/localFlags';
import { clearDeviceOverride, readDeviceOverride, writeDeviceOverride } from '../src/utils/deviceDensity';

test('device overrides read, write and clear via Obsidian localStorage API', () => {
    const store = new Map<string, unknown>();
    bindLocalStorage({
        loadLocalStorage: (key: string) => store.has(key) ? store.get(key) : null,
        saveLocalStorage: (key: string, data: unknown | null) => {
            if (data === null) store.delete(key);
            else store.set(key, data);
        },
    });

    try {
        assert.equal(readDeviceOverride('compactTabs'), null);
        writeDeviceOverride('compactTabs', true);
        assert.equal(readDeviceOverride('compactTabs'), true);
        writeDeviceOverride('compactTree', false);
        assert.equal(readDeviceOverride('compactTree'), false);
        clearDeviceOverride('compactTabs');
        assert.equal(readDeviceOverride('compactTabs'), null);
    } finally {
        bindLocalStorage(null);
    }
});
