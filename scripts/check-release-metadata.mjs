// Guards that the release metadata browsers and the plugin store read agree.
// Run via `npm run check:release` (also part of `npm run verify`).
import { readFileSync } from 'node:fs';

function readJson(path) {
    try {
        return JSON.parse(readFileSync(path, 'utf8'));
    } catch (err) {
        console.error(`Cannot read ${path}: ${err instanceof Error ? err.message : String(err)}`);
        process.exit(1);
    }
}

const pkg = readJson('package.json');
const lock = readJson('package-lock.json');
const manifest = readJson('manifest.json');
const versions = readJson('versions.json');

const problems = [];
if (!pkg.version) problems.push('package.json has no version');
if (pkg.version !== manifest.version) {
    problems.push(`package.json version ${pkg.version} !== manifest.json version ${manifest.version}`);
}
if (lock.version !== pkg.version || lock.packages?.['']?.version !== pkg.version) {
    problems.push(`package-lock.json root version does not match package.json ${pkg.version}`);
}
if (!manifest.minAppVersion) problems.push('manifest.json has no minAppVersion');
const recorded = versions[manifest.version];
if (!recorded) {
    problems.push(`versions.json has no entry for ${manifest.version}`);
} else if (recorded !== manifest.minAppVersion) {
    problems.push(`versions.json[${manifest.version}] is ${recorded}, expected ${manifest.minAppVersion}`);
}

if (problems.length > 0) {
    console.error('Release metadata mismatch:');
    for (const problem of problems) console.error(`  - ${problem}`);
    process.exit(1);
}
console.log(`release metadata OK (${pkg.version}, minAppVersion ${manifest.minAppVersion})`);
