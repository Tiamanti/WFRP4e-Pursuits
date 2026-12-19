import { expect, test } from "../fw.mjs"
import { getComplexTokenData, joinPursuit, rollInitiativeOrdered } from "../helpers.mjs"

const CARD = ".pursuit-card.pursuit-round"
const button = (action, uuid) => `${CARD} [data-action="${action}"][data-token-uuid="${uuid}"]`

/** Scout, played by Player2, flees from Guard 1 and acts first. */
async function start(fw) {
    await fw.sendChatCommand("/pursuit complex")
    await fw.waitForTextInLastChatMessage("Complex Pursuit")
    await joinPursuit(fw, ["Scout"], "Quarry")
    await joinPursuit(fw, ["Guard 1"], "Pursuers")
    await fw.writeInLastChatMessageContaining(".pursuit-card", ".start-distance-input", "3")
    const scout = await getComplexTokenData(fw, "Scout")
    const guard = await getComplexTokenData(fw, "Guard 1")
    await rollInitiativeOrdered(fw, [scout, guard])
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

    test("finding nothing uses up the attempt but not the turn", async ({ fw }) => {
        const { scout } = await start(fw)
        await search(fw, scout.tokenUuid, 99)
        await fw.waitForNoSelector(button("dropObstacle", scout.tokenUuid))
        await fw.waitForSelector(button("rollSkill", scout.tokenUuid))
        expect((await getPursuit(fw)).obstacles).toEqual([])
    })

    test("failing to deploy it costs the turn", async ({ fw }) => {
        const { scout, guard } = await start(fw)
        await search(fw, scout.tokenUuid, 1)
        await deploy(fw, 99)
        await fw.waitForSelector(button("rollSkill", guard.tokenUuid))
        expect(await getPursuit(fw)).toEqual({ position: 3, obstacles: [] })
    })
})
