/**
 * `test` and `expect` for e2e tests, bound to whichever runner is executing:
 *   npm run test:e2e          → Vitest, headless: Foundry's client on a simulated DOM
 *   npm run test:e2e:browser  → Playwright: Foundry in a real Chromium
 */
export const { test, expect } = process.env.VITEST
    ? await import("./fw.headless.mjs")
    : await import("./fw.browser.mjs")
