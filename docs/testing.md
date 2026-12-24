# Testing layers

Three kinds of test, each answering a different question. They are complementary:
none replaces another.

| | Unit tests | Render harness | Manual matrix |
|---|---|---|---|
| Question | is this function correct? | did this action render the right surfaces? | does it feel right? |
| Runs in | Node (`npm test`) | Obsidian, fixture vault | Obsidian, your vault |
| Speed | ~0.2 s | seconds for 11 scenarios | minutes |
| Asserts on | return values | recorder counts (`view:tree`, `view:all`, jumps) | eyes, scroll, flicker |
| Catches | logic regressions | render-scope regressions | gestures, layout, feel |
| Misses | DOM, rendering, timing | clicks, hover, drag, visual jank | everything, unless someone runs it |

## 1. Unit tests — `npm test`

Pure logic only, with `obsidian` aliased to a stub. See `unit-tests.md` for the
test-by-test table. Add one here when a pure function gains a rule: sorting,
parsing, counting, queue behaviour.

## 2. Render harness — in Obsidian, fixture vault

Drives entry points the UI uses, then asserts on the recorder. See
`render-harness.md` for the design and the current scenario list.

```bash
npm run harness:prepare        # recorder build + install into fixture + restore stub
# open dev/harness/fixtures/vault, set localStorage flag (once), reload plugin,
# run command "Run render harness"
```

It refuses to run unless `PORTALS-HARNESS-VAULT` is in the open vault. Add a
scenario there when an action's *render scope* matters (what it rebuilds, how
many times).

## 3. Manual matrix — `render-regression-matrix.md`

The behaviour contract. Run it before a release and after any change to the
render bus, chrome, tree scope or panels. Use the recorder captures described
there when a number needs verifying; use the harness when the number is already
encoded.

## Choosing

| You changed… | Test with |
|---|---|
| a pure function (sort, parse, count, queue) | unit test |
| what an action renders, or how many times | harness scenario |
| layout, drag, hover, popover placement, scroll feel | manual matrix |
| the render bus or intent routing | all three |
