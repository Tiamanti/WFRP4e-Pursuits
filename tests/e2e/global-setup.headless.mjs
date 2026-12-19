import { startHeadlessServer } from "foundryvtt-test-framework/headless"
import { prepareWorld } from "foundryvtt-test-framework/world"
import world from "./test-config.mjs"

/** Vitest globalSetup: one Foundry server for the whole run. The returned function stops it. */
export default async ({ provide }) => {
    const config = await prepareWorld(world)
    const server = await startHeadlessServer(config)
    provide("foundry", { ...config, baseUrl: server.baseUrl })
    return server.stop
}
