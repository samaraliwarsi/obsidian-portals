import { test } from 'node:test';
import assert from 'node:assert/strict';

test('device overrides read, write and clear', async () => {
    const store = new Map<string, string>();
    (globalThis as unknown as { window: unknown }).window = {
        localStorage: {
            getItem: (key: string) => store.get(key) ?? null,
            setItem: (key: string, value: string) => { store.set(key, value); },
            removeItem: (key: string) => { store.delete(key); },
        },
    };

    // Imported after the fake window exists: localFlags captures it at load.
    const mod = await import('../src/utils/deviceDensity');
    assert.equal(mod.readDeviceOverride('compactTabs'), null);
    mod.writeDeviceOverride('compactTabs', true);
    assert.equal(mod.readDeviceOverride('compactTabs'), true);
    mod.writeDeviceOverride('compactTree', false);
    assert.equal(mod.readDeviceOverride('compactTree'), false);
    mod.clearDeviceOverride('compactTabs');
    assert.equal(mod.readDeviceOverride('compactTabs'), null);
});
