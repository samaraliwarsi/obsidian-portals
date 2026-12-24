// Fails unless src/pipeline/probe.ts is byte-for-byte the committed stub.
// Run in `npm run verify` and before packaging a release.
import { readFileSync } from 'node:fs';

const source = readFileSync('src/pipeline/probe.ts', 'utf8');
const expected = readFileSync('dev/probe-stub.ts', 'utf8');

if (source !== expected) {
    console.error('src/pipeline/probe.ts is not the committed probe stub.');
    const markers = ['console.table(rows)', '__portalsRender = renderStats', 'class RenderStats'];
    for (const marker of markers) {
        if (source.includes(marker)) console.error(`  - contains dev recorder marker: ${marker}`);
    }
    console.error('Fix: npm run probe:off   (then rebuild)');
    process.exit(1);
}

console.log('probe stub matches dev/probe-stub.ts');
