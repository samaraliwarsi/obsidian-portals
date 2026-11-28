# Incident: recorder committed to `src/`

`src/pipeline/probe.ts` is the shipped stub. The recorder lives in
`dev/instrument.ts` and is copied over the stub by `npm run probe:on`. If that
copy is committed, the plugin ships with development instrumentation.

## How it happens

`npm run probe:on` leaves the recorder in `src/` until `npm run probe:off`. Any
commit made in between captures it. This has happened twice, both times after
running the harness preparation steps by hand.

## Detect

```bash
npm run check:probe        # fails if recorder markers are present
grep -n 'console' src/pipeline/probe.ts   # one comment hit is fine; console.table is not
```

## Fix

1. Restore the stub and verify:

```bash
npm run probe:off
npm run check:probe
npm test
```

2. If the bad state is already committed:

- **not pushed** — amend the commit, or add the fix as a normal commit (either is fine).
- **pushed** — fix forward with a normal commit. Do not rewrite shared history; the
  recorder is inert without `localStorage`/dev console use, and the next release
  build from clean sources is what matters.

3. Rebuild before packaging: `npm run verify`.

## Prevent

- Prefer `npm run harness:prepare`, which installs the recorder build into the
  fixture vault and restores the stub in the same command.
- Run `npm run verify` before committing anything under `src/pipeline/`.
- Do not commit while the dev console recorder (`__portalsRender`) is in use.

## Why it is recoverable

The recorder is measurement code: it records into a bounded buffer and only
logs when enabled by hand. It does not change render behaviour. Shipping it is a
hygiene and size problem, not a data-risk one — which is why fix-forward is
acceptable and history rewriting is not.
