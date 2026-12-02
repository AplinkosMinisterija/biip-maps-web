# Hunting browser checks

Run from the repository root with Node 20 and the project's Yarn dependencies.

```sh
node scripts/hunting-browser/check.mjs --unit
node scripts/hunting-browser/check.mjs
```

The browser checks use a local Playwright installation if available, then look for the
Playwright bundled with the global Playwright MCP package. Set `PLAYWRIGHT_MODULE` to
the absolute path of a different Playwright package directory. If Playwright's Chromium
is unavailable, set `CHROME_EXECUTABLE` to an installed Chromium or Google Chrome binary.

The harness starts Vite on loopback with environment-file loading disabled. Chromium only
uses loopback. Interception supplies API responses, synthetic snapshot tables, synthetic
vector tiles and a local iframe parent. An intercepted production hostname runs the same
local app to check the hostname gate.

The first command runs the existing hunting and hub unit self-checks and checks the public
footprint parser and aggregations. The second runs the browser interactions at 1440 and 390
pixels and writes six screenshots to `artifacts/hunting-browser/`. Set
`HUNTING_BROWSER_ARTIFACTS` to choose another output directory.
