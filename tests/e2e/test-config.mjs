import { defineWorld } from "foundryvtt-test-framework/world"
import { character } from "foundryvtt-test-framework/wfrp4e"

const runner = (name, options) => character(name, { characteristics: { ag: 40 }, ...options })

/** The world all e2e tests run in. Installed and built automatically; see SETUP.md. */
export default defineWorld(import.meta.url, {
    foundry: "14.371",
    world: "pursuit-test",
    system: "wfrp4e@10.2.1",
    modules: [
        "warhammer-lib@3.5.2",
        "wfrp4e-core@8.0.2",
        "wfrp4e-up-in-arms@7.2.0",
        { id: "wfrp4e-pursuits", path: "../..", build: "npm run release" },
    ],
    settings: {
        // Complex pursuits only show initiative buttons when initiative is rolled.
        "wfrp4e.initiativeRule": "d10InitAgi",
    },
    users: ["Player", "Player2"],
    actors: [
        runner("Guard 1", { owner: "Player", fortune: 20, skills: { Perception: 40 } }),
        runner("Guard 2"),
        runner("Guard"),
        runner("Quarry 1"),
        runner("Scout", { owner: "Player2", fortune: 20 }),
        runner("Thief", { move: 3 }),
        runner("Knight", { move: 5 }),
        runner("Rider", { owner: "Player", skills: { Ride: 40, Perception: 40 } }),
        runner("Horse", { move: 7 }),
        runner("Driver", { skills: { Drive: 40, Perception: 40 } }),
    ],
})
