import { test } from "../fw.mjs"
import { clickSkip, getTokenData, joinPursuit, rollSkill } from "../helpers.mjs"

const CARD = ".pursuit-card.pursuit-round"

async function startSimple(fw) {
    await fw.sendChatCommand("/pursuit simple")
    await fw.waitForTextInLastChatMessage("Simple Pursuit")
    await joinPursuit(fw, ["Quarry 1"], "Quarry")
    await joinPursuit(fw, ["Guard 1"], "Pursuers")
    await fw.writeInLastChatMessageContaining(".pursuit-card", ".start-distance-input", "5")
    await fw.clickInLastChatMessage('[data-action="start"]')
    await fw.waitForTextInLastChatMessage("Resolve Round")
    return { quarry: await getTokenData(fw, "Quarry 1"), guard: await getTokenData(fw, "Guard 1") }
}

test.describe("simple pursuit: skip", () => {
    test("a skipped roll counts as SL 0", async ({ fw }) => {
        const { quarry, guard } = await startSimple(fw)

        await rollSkill(fw, quarry, 2)
        await clickSkip(fw, guard.tokenUuid)
        await fw.waitForSelector(`${CARD} .pursuit-resolve-btn:not([disabled])`)

        await fw.clickInLastChatMessageContaining(CARD, '[data-action="resolveRound"]')
        await fw.waitForTextInLastChatMessageContaining(CARD, "Distance: 7 / 10")
    })

    test("a participant who skipped can still roll", async ({ fw }) => {
        const { quarry, guard } = await startSimple(fw)

        await clickSkip(fw, guard.tokenUuid)
        await fw.waitForNoSelector(`${CARD} [data-action="skipRoll"][data-token-uuid="${guard.tokenUuid}"]`)
        await rollSkill(fw, guard, 3)
        await clickSkip(fw, quarry.tokenUuid)
        await fw.waitForSelector(`${CARD} .pursuit-resolve-btn:not([disabled])`)

        await fw.clickInLastChatMessageContaining(CARD, '[data-action="resolveRound"]')
        await fw.waitForTextInLastChatMessageContaining(CARD, "Distance: 2 / 10")
    })
})
