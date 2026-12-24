// Copies the full dev harness (or restores its shipped stub). The harness
// imports live under dev/ with ../src/ paths; when copied to src/dev/ they need
// the same relative imports as the rest of src/.
import { readFileSync, writeFileSync } from 'node:fs';

const mode = process.argv[2];
if (mode !== 'on' && mode !== 'off') {
    console.error('Usage: node scripts/harness-copy.mjs on|off');
    process.exit(1);
}

const source = mode === 'on' ? 'dev/harness.ts' : 'dev/harness-stub.ts';
let text = readFileSync(source, 'utf8');
if (mode === 'on') text = text.replaceAll("'../src/", "'../");
writeFileSync('src/dev/harness.ts', text);
console.log(mode === 'on' ? 'harness: full dev runner copied into src/dev/harness.ts' : 'harness: shipped stub restored');
