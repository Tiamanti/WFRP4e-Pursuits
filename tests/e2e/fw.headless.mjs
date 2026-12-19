import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, inject, test as vitestTest } from "vitest"
import { HeadlessFoundry } from "foundryvtt-test-framework/headless"
import config from "./config.mjs"
import { resetActorEffects } from "./helpers.mjs"

// Foundry's client boots once per worker process and is shared by every test file.
const fw = await (globalThis.__headlessFoundry ??= new HeadlessFoundry({ ...config, ...inject("foundry") }).start())

/**
 * Mirrors the Playwright API the tests use, passing in the `fw` fixture.
 *
 * State is reset here rather than in a beforeEach: this module is evaluated once and shared by
 * all test files, so a hook registered from it would only apply to the first file.
 */
export const test = Object.assign(
    (name, fn) => vitestTest(name, async ({ task }) => {
        await fw.clearChat()
        await resetActorEffects(fw)
        try {
            await fn({ fw })
        } catch (error) {
            const path = await fw.screenshot(join(import.meta.dirname, "../../test-results", `${task.name.replace(/[^\w-]+/g, "-")}.html`))
            error.message += `\nPage HTML at failure: ${path}`
            throw error
        }
    }),
    {
        describe,
        beforeEach: fn => beforeEach(() => fn({ fw })),
        afterEach: fn => afterEach(() => fn({ fw })),
        // Only raises the limit for slow browser runs; the default is ample here.
        setTimeout: () => {},
    },
)

export { expect }
