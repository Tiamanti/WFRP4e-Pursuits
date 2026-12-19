# E2E Test Setup

Foundry, the wfrp4e system, all modules and the test world are installed automatically. You need:

- Node.js 24.15+
- A local Foundry installation, or its API key (see `.env.example`)
- A Foundry licence whose account owns the WFRP4e Core Rulebook and Up in Arms

```bash
cp .env.example .env    # then fill it in
npm run test:e2e
```

The first run downloads everything and builds the world, which takes a few minutes. Later runs reuse it.

A licence covers one running Foundry at a time, so close your own while tests run.

## The test world

`test-config.mjs` describes the world: package versions, users, settings and actors. Each actor gets a token of the same name on the active scene, which is what `selectTokensByName` matches.

To add an actor or change a setting, edit that file; the world is rebuilt on the next run. Every run starts from a fresh copy of it.

Versions are pinned. If newer ones exist, a notice is printed when the tests start.

`Player` must own **Guard 1** and `Player2` must own **Scout**, so that the WFRP4e Reroll option is available in their sessions.

## Running the Tests

```bash
npm run test:e2e                                       # run all tests, headless
npm run test:e2e -- simple-catch                       # single file
npm run test:e2e -- -t "catches Thief"                 # filter by test title
npm run test:e2e:watch                                 # rerun when a test changes

npm run test:e2e:browser                               # run all tests in Chromium
npm run test:e2e:ui                                    # interactive UI mode
npm run test:e2e:debug                                 # step through with Playwright inspector
```

The module is built from the current sources at the start of each run. In watch mode, restart after changing the module.

Browser mode needs Chromium once: `npx playwright install chromium`.

Tests run sequentially in a single Foundry instance (`workers: 1, fullyParallel: false`).
Each worker starts and stops Foundry once for the whole run.

## Running on GitHub

The `Tests` workflow runs unit tests on every pull request and push to `master`. The e2e tests run by hand from the Actions tab, and for version tags, where a release is only created if all tests pass. They need the repository secrets `FOUNDRY_LICENSE_KEY`, `FOUNDRY_ACCEPT_EULA` and `FOUNDRY_API_KEY`. Close your own Foundry while they run.

## Debugging a failed test

Headless: the page HTML at the moment of failure is saved to `test-results/<test-name>.html`, and Foundry's console output to `.foundry-test/Logs/headless-*.log`.

Browser: on any failed test, Playwright drops a `trace.zip` (full DOM/console/network timeline) and a final screenshot into `test-results/<test-name>/`. The HTML report (`npm run test:e2e:report`) links to both.

```bash
npm run test:e2e:report                          # open the HTML report
npm run test:e2e:show-trace test-results/.../trace.zip   # scrub through a specific trace
```

The trace viewer shows DOM snapshots before and after every action — hover/click to inspect the page exactly as it was when the assertion ran.
