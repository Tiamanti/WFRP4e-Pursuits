import { startHeadlessServer } from "foundryvtt-test-framework/headless"
import config from "./config.mjs"

/** Vitest globalSetup: one Foundry server for the whole run. The returned function stops it. */
export default async ({ provide }) => {
    const server = await startHeadlessServer(config)
    provide("foundry", { baseUrl: server.baseUrl })
    return server.stop
}
