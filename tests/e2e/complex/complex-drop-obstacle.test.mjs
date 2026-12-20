import { expect, test } from "../fw.mjs"
import {
    acceptNavigation, clickRollSkill, clickSkip, getComplexTokenData, joinPursuit, rollForSL,
    rollInitiativeOrdered, rollSkill, waitForCondition, waitForTests,
} from "../helpers.mjs"

const CARD = ".pursuit-card.pursuit-round"
const button = (action, uuid) => `${CARD} [data-action="${action}"][data-token-uuid="${uuid}"]`

/** Scout, played by Player2, flees from Guard 1 and acts first. */
async function start(fw, distance = "3", pursuers = ["Guard 1"]) {
    await fw.sendChatCommand("/pursuit complex")
    await fw.waitForTextInLastChatMessage("Complex Pursuit")
    await joinPursuit(fw, ["Scout"], "Quarry")
    await joinPursuit(fw, pursuers, "Pursuers")
    await fw.writeInLastChatMessageContaining(".pursuit-card", ".start-distance-input", distance)
    const scout = await getComplexTokenData(fw, "Scout")
    const guard = await getComplexTokenData(fw, "Guard 1")
    const others = await Promise.all(pursuers.slice(1).map(name => getComplexTokenData(fw, name)))
    await rollInitiativeOrdered(fw, [scout, guard, ...others])
    await fw.clickInLastChatMessage('[data-action="start"]')
    await fw.waitForTextInLastChatMessageContaining(CARD, "Round 1")
    return { scout, guard }
}

const getPursuit = fw => fw.executeInFoundry(() => {
    const { quarry, obstacles = [] } = game.messages.contents
        .findLast(m => m.flags["wfrp4e-pursuits"]?.pursuitType).flags["wfrp4e-pursuits"]
    return { position: quarry[0].position, obstacles: obstacles.map(o => ({ name: o.name, position: o.position })) }
})

async function search(session, uuid, roll) {
    await session.waitForSelector(button("dropObstacle", uuid))
    await session.clickInLastChatMessageContaining(CARD, `[data-action="dropObstacle"][data-token-uuid="${uuid}"]`)
    await session.submitDialog()
    await session.queueDiceOverride(100, 1, roll)
    await session.submitDialog()
}

async function deploy(session, roll) {
    await session.waitForSelector(".obstacle-dialog .obstacle-confirm")
    await session.waitForNoSelector(".obstacle-dialog .obstacle-distance-input")
    await session.queueDiceOverride(100, 1, roll)
    await session.executeInFoundry(() => document.querySelector(".obstacle-dialog .obstacle-confirm").click())
    await session.submitDialog()
}

test.describe("complex pursuit: the quarry drops an obstacle", () => {
    test("a player finds and deploys one behind them, then still rolls", async ({ fw }) => {
        const { scout } = await start(fw)
        const player = await fw.openAsUser("Player2")
        try {
            await player.openChat()
            await search(player, scout.tokenUuid, 1)
            await deploy(player, 1)
            await fw.waitForSelector(`${CARD} .diagram-node.role-obstacle`)
            expect(await getPursuit(fw)).toEqual({ position: 3, obstacles: [{ name: "Large Log", position: 3 }] })
            await fw.waitForSelector(button("rollSkill", scout.tokenUuid))
            await fw.waitForNoSelector(button("dropObstacle", scout.tokenUuid))
        } finally {
            await player.close()
        }
    })

    test("a pursuer who falls over it is drawn between the obstacle and the quarry", async ({ fw }) => {
        const { scout, guard } = await start(fw, "1", ["Guard 1", "Guard 2"])
        // Guard 2 has not passed the obstacle yet, which keeps it on the card.
        await search(fw, scout.tokenUuid, 1)
        await deploy(fw, 1)
        await fw.waitForSelector(`${CARD} .diagram-node.role-obstacle`)
        await clickSkip(fw, scout.tokenUuid)
        await fw.waitForSelector(button("rollSkill", guard.tokenUuid))
        await fw.queueDiceOverride(100, 1, rollForSL(guard.skill + guard.moveModifier, 4))
        await fw.queueDiceOverride(100, 1, 99)
        await clickRollSkill(fw, guard.tokenUuid)
        await fw.submitDialog()
        await fw.submitDialog()
        await acceptNavigation(fw)
        await waitForCondition(fw, "Guard 1", "prone")
        await fw.waitFor(expected => {
            const names = [...document.querySelectorAll(".pursuit-round .diagram-node-name")].map(n => n.textContent.trim())
            return JSON.stringify(names) === expected ? true : null
        }, 10000, JSON.stringify(["Guard 2", "Large Log", "Guard 1", "Scout"]))
    })

    test("finding nothing uses up the attempt but not the turn", async ({ fw }) => {
        const { scout, guard } = await start(fw)
        await search(fw, scout.tokenUuid, 99)
        await fw.waitForNoSelector(button("dropObstacle", scout.tokenUuid))
        await fw.waitForSelector(button("rollSkill", scout.tokenUuid))
        expect((await getPursuit(fw)).obstacles).toEqual([])

        await rollSkill(fw, scout, 1)
        await fw.waitForSelector(button("rollSkill", guard.tokenUuid))
        await waitForTests(fw, ["Perception", "Athletics"])
        await rollSkill(fw, guard, 1)
        await waitForTests(fw, ["Athletics"])
    })

    test("failing to deploy it costs the turn", async ({ fw }) => {
        const { scout, guard } = await start(fw)
        await search(fw, scout.tokenUuid, 1)
        await deploy(fw, 99)
        await fw.waitForSelector(button("rollSkill", guard.tokenUuid))
        expect(await getPursuit(fw)).toEqual({ position: 3, obstacles: [] })
        await waitForTests(fw, ["Perception", "Athletics"])
        await rollSkill(fw, guard, 1)
        await waitForTests(fw, ["Athletics"])
    })
})
