// Test double for src/pipeline/probe.ts. The real file is swapped between a
// stub and the dev recorder, and the recorder touches `window` at import time;
// the bundler redirects every '/probe' import here so tests never depend on
// which version happens to be installed.

export function beginRender(): null { return null; }
export function endRender(): void { /* no-op */ }
export function recordRender(): void { /* no-op */ }
