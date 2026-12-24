// Fails unless src/dev/harness.ts is the committed shipped stub.
import { readFileSync } from 'node:fs';

const source = readFileSync('src/dev/harness.ts', 'utf8');
const expected = readFileSync('dev/harness-stub.ts', 'utf8');
if (source !== expected) {
    console.error('src/dev/harness.ts is not the committed harness stub.');
    console.error('Fix: npm run harness:off');
    process.exit(1);
}
console.log('harness stub matches dev/harness-stub.ts');
