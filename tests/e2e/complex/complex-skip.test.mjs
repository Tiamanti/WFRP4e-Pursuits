import { expect, test } from "../fw.mjs"
import { clickSkip, getComplexTokenData, joinPursuit, rollInitiativeOrdered, rollSkill } from "../helpers.mjs"

const CARD = ".pursuit-card.pursuit-round"

test.describe("complex pursuit: skip", () => {
    test("skipping ends the turn without moving the participant", async ({ fw }) => {
        await fw.sendChatCommand("/pursuit complex")
        await fw.waitForTextInLastChatMessage("Complex Pursuit")
        await joinPursuit(fw, ["Quarry 1"], "Quarry")
        await joinPursuit(fw, ["Guard 1"], "Pursuers")
        await fw.writeInLastChatMessageContaining(".pursuit-card", ".start-distance-input", "4")
        const quarry = await getComplexTokenData(fw, "Quarry 1")
        const guard  = await getComplexTokenData(fw, "Guard 1")
        await rollInitiativeOrdered(fw, [guard, quarry])
        await fw.clickInLastChatMessage('[data-action="start"]')
        await fw.waitForTextInLastChatMessageContaining(CARD, "Round 1")

        await clickSkip(fw, guard.tokenUuid)
        await fw.waitForSelector(`${CARD} [data-action="rollSkill"][data-token-uuid="${quarry.tokenUuid}"]`)
        await rollSkill(fw, quarry, 1)
        await fw.waitForTextInLastChatMessageContaining(CARD, "Round 2")

        const positions = await fw.executeInFoundry(() => {
            const { quarry, pursuers } = game.messages.contents
                .findLast(m => m.flags["wfrp4e-pursuits"]?.state === "active").flags["wfrp4e-pursuits"]
            return { quarry: quarry[0].position, guard: pursuers[0].position }
        })
        expect(positions).toEqual({ quarry: 5, guard: 0 })
    })
})
