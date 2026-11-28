// Fails if the dev recorder was left in src/. Run in `npm run verify` and before
// packaging a release.
import { readFileSync } from 'node:fs';

const source = readFileSync('src/pipeline/probe.ts', 'utf8');
const markers = ['console.table(rows)', '__portalsRender = renderStats', 'class RenderStats'];
const found = markers.filter(marker => source.includes(marker));

if (found.length > 0) {
    console.error('src/pipeline/probe.ts contains the dev recorder:');
    for (const marker of found) console.error(`  - ${marker}`);
    console.error('Fix: npm run probe:off   (then rebuild)');
    process.exit(1);
}

console.log('probe stub is clean');
