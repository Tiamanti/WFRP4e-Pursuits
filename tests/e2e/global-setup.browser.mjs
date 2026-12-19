import { startHeadlessServer } from "foundryvtt-test-framework/headless"
import { prepareWorld } from "foundryvtt-test-framework/world"
import world from "./test-config.mjs"

/**
 * Playwright globalSetup. Runs once for the entire test run, before any
 * worker spawns. We spawn the Foundry node server here so it survives
 * Playwright's worker recycling (workers are torn down and recreated after
 * a test failure, and after each test file in some configurations — keeping
 * the server inside the worker fixture would mean a full Foundry restart
 * between files).
 *
 * Only the server is shared with headless mode; the client runs in Chromium.
 * Workers inherit the environment, which is how they learn where it listens.
 *
 * The returned function is treated as a globalTeardown: it kills the server
 * when the run finishes.
 */
export default async () => {
    const config = await prepareWorld(world)
    const server = await startHeadlessServer(config)
    process.env.FOUNDRY_TEST_CONFIG = JSON.stringify({
        ...config,
        foundryServerPort: Number(new URL(server.baseUrl).port),
        serverAlreadyRunning: true,
        headless: Boolean(process.env.CI),
    })
    return server.stop
}
