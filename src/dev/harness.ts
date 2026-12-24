// Shipped no-op stub. The render harness lives in dev/harness.ts (outside
// src/) and is copied over this file by `npm run harness:prepare`. This keeps
// the dev-only runner and its console logging out of the shipped plugin and
// out of Obsidian's source scan. `npm run harness:off` restores this file.
export function harnessEnabled(): boolean {
    return false;
}

export function registerHarness(_plugin: unknown): void {
    // no-op in production builds
}
