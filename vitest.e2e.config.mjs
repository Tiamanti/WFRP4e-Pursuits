import { defineConfig } from "vitest/config"
import { TEST_TIMEOUT } from "./tests/e2e/timeouts.mjs"

// Headless e2e: real Foundry server and client, simulated DOM. See tests/e2e/fw.headless.mjs.
export default defineConfig({
    test: {
        include: ["tests/e2e/**/*.test.mjs"],
        globalSetup: ["./tests/e2e/global-setup.headless.mjs"],
        testTimeout: TEST_TIMEOUT,
        hookTimeout: TEST_TIMEOUT,
        silent: "passed-only",

        // Tests share one world and one Foundry client, so they run in a single process, one at a time.
        pool: "forks",
        poolOptions: { forks: { singleFork: true } },
        isolate: false,

        // Node must load the framework natively: it evaluates Foundry's own scripts in the global scope.
        server: { deps: { external: [/foundryvtt-test-framework/] } },
    },
})
