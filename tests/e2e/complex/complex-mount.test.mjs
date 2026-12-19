import { expect, test } from "../fw.mjs"
import {
    acceptNavigation, clickRollSkill, createObstacle, getComplexTokenData, joinPursuit, mountActor, rollForSL,
    rollInitiativeOrdered, rollSkill, waitForCondition,
} from "../helpers.mjs"

const CARD = ".pursuit-card.pursuit-round"
const standUp = uuid => `[data-action="removeCondition"][data-condition="prone"][data-token-uuid="${uuid}"]`

/** Rider, on Horse, pursues Quarry 1 and acts first. Nobody but the GM owns Horse. */
async function startMounted(fw) {
    await mountActor(fw, "Rider", "Horse")
    await fw.sendChatCommand("/pursuit complex")
    await fw.waitForTextInLastChatMessage("Complex Pursuit")
    await joinPursuit(fw, ["Quarry 1"], "Quarry")
    await joinPursuit(fw, ["Rider"], "Pursuers")
    await fw.writeInLastChatMessageContaining(".pursuit-card", ".start-distance-input", "5")
    const rider  = await getComplexTokenData(fw, "Rider", "Ride")
    const quarry = await getComplexTokenData(fw, "Quarry 1")
    return { rider, quarry }
}

async function start(fw, order) {
    await rollInitiativeOrdered(fw, order)
    await fw.clickInLastChatMessage('[data-action="start"]')
    await fw.waitForTextInLastChatMessageContaining(CARD, "Round 1")
}

const getRider = fw => fw.executeInFoundry(() => {
    const { pursuers } = game.messages.contents
        .findLast(m => m.flags["wfrp4e-pursuits"]?.pursuitType).flags["wfrp4e-pursuits"]
    const { skill, move, moveRating, position } = pursuers[0]
    return { skill, move, moveRating, position }
})

/** Fail at a Large Log, then get the mount back up. `as` is the session that plays Rider. */
async function fallAndStandUp(fw, as, { rider, quarry }) {
    await createObstacle(fw, 0, -4)

    await as.waitForSelector(`${CARD} [data-action="rollSkill"][data-token-uuid="${rider.tokenUuid}"]`)
    await as.queueDiceOverride(100, 1, rollForSL(rider.skill + rider.moveModifier, 4))
    await as.queueDiceOverride(100, 1, 99)
    await clickRollSkill(as, rider.tokenUuid)
    await as.submitDialog()
    await as.submitDialog()
    await acceptNavigation(as)

    await waitForCondition(fw, "Horse", "prone")
    await waitForCondition(fw, "Rider", "prone", false)

    await fw.waitForSelector(`${CARD} [data-action="rollSkill"][data-token-uuid="${quarry.tokenUuid}"]`)
    await rollSkill(fw, quarry, 1)

    await as.waitForSelector(`${CARD} ${standUp(rider.tokenUuid)}`)
    await as.waitForNoSelector(`${CARD} [data-action="rollSkill"]`)
    const { position } = await getRider(fw)
    await as.clickInLastChatMessageContaining(CARD, standUp(rider.tokenUuid))

    await waitForCondition(fw, "Horse", "prone", false)
    await fw.waitForSelector(`${CARD} [data-action="rollSkill"][data-token-uuid="${quarry.tokenUuid}"]`)
    expect((await getRider(fw)).position).toBe(position)
    // The card was last rendered by the rider's client, which must not cost the GM their button.
    await fw.waitForSelector(`${CARD} [data-action="createObstacle"]`)
}

test.describe("complex pursuit: mounts", () => {
    test("a mounted character joins with Ride and the mount's Move", async ({ fw }) => {
        const { rider, quarry } = await startMounted(fw)
        expect(await getRider(fw)).toMatchObject({ skill: "Ride", moveRating: 7 })

        await start(fw, [rider, quarry])
        expect(await getRider(fw)).toMatchObject({ skill: "Ride", move: 7 })
    })

    test("a Prone mount has to stand up before its rider can roll", async ({ fw }) => {
        const tokens = await startMounted(fw)
        await start(fw, [tokens.rider, tokens.quarry])
        await fallAndStandUp(fw, fw, tokens)
    })

    test("a player can do the same on a mount they do not own", async ({ fw }) => {
        const tokens = await startMounted(fw)
        await start(fw, [tokens.rider, tokens.quarry])
        const playerFw = await fw.openAsUser(fw.config.playerUser ?? "Player")
        try {
            await playerFw.openChat()
            await fallAndStandUp(fw, playerFw, tokens)
        } finally {
            await playerFw.close()
        }
    })
})

test.describe("complex pursuit: falling from a mount", () => {
    test("the GM can apply fall damage after SL -5", async ({ fw }) => {
        const { rider, quarry } = await startMounted(fw)
        await start(fw, [rider, quarry])
        await fw.queueDiceOverride(100, 1, 99)
        // 99 against 60 is only SL -3, so make the test harder.
        await fw.executeInFoundry(() => game.actors.getName("Rider").update({ "system.characteristics.ag.modifier": -30 }).then(() => true))
        try {
            await clickRollSkill(fw, rider.tokenUuid)
            await fw.submitDialog()
            await waitForCondition(fw, "Rider", "prone")
            await fw.waitForSelector('[data-action="applyFall"]')
            const wounds = () => fw.executeInFoundry(() => game.actors.getName("Rider").system.status.wounds.value)
            const before = await wounds()
            await fw.clickInLastChatMessageContaining(".pursuit-notification", '[data-action="applyFall"]')
            await fw.waitForNoSelector('[data-action="applyFall"]')
            await fw.waitFor(b => game.actors.getName("Rider").system.status.wounds.value < b ? true : null, 10000, before)
        } finally {
            await fw.executeInFoundry(() => game.actors.getName("Rider").update({ "system.characteristics.ag.modifier": 0 }).then(() => true))
        }
    })
})

test.describe("simple pursuit: mounts", () => {
    test("a Prone mount has to stand up instead of its rider rolling", async ({ fw }) => {
        await mountActor(fw, "Rider", "Horse")
        await fw.executeInFoundry(() => game.actors.getName("Horse").addCondition("prone"))
        await fw.sendChatCommand("/pursuit simple")
        await fw.waitForTextInLastChatMessage("Simple Pursuit")
        await joinPursuit(fw, ["Quarry 1"], "Quarry")
        await joinPursuit(fw, ["Rider"], "Pursuers")
        const rider = await getComplexTokenData(fw, "Rider", "Ride")
        await fw.clickInLastChatMessage('[data-action="start"]')

        await fw.waitForSelector(`${CARD} ${standUp(rider.tokenUuid)}`)
        await fw.clickInLastChatMessageContaining(CARD, standUp(rider.tokenUuid))
        await waitForCondition(fw, "Horse", "prone", false)
        await fw.waitForNoSelector(`${CARD} ${standUp(rider.tokenUuid)}`)
    })
})
