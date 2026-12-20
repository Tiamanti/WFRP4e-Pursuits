import { expect, test } from "../fw.mjs"
import { clickRollSkill, clickSkip, joinPursuit, rollAllInitiative } from "../helpers.mjs"

const CARD = ".pursuit-card.pursuit-round"

/** Start a pursuit of Quarry 1, whose turn it never is, by one pursuer. Returns the pursuer's token UUID. */
async function pursueAs(fw, name) {
    await fw.sendChatCommand("/pursuit complex")
    await fw.waitForTextInLastChatMessage("Complex Pursuit")
    await joinPursuit(fw, ["Quarry 1"], "Quarry")
    await joinPursuit(fw, [name], "Pursuers")
    return (await fw.getActorFromTokenByName(name)).tokenUuid
}

async function start(fw, pursuerUuid) {
    await rollAllInitiative(fw)
    await fw.clickInLastChatMessage('[data-action="start"]')
    await fw.waitForTextInLastChatMessageContaining(CARD, "Round 1")
    const first = await fw.waitFor(() => document.querySelector(".pursuit-round [data-action='rollSkill']")?.dataset.tokenUuid)
    if (first !== pursuerUuid) await clickSkip(fw, first)
    await fw.waitForSelector(`${CARD} [data-action="rollSkill"][data-token-uuid="${pursuerUuid}"]`)
}

async function targetOfRoll(fw) {
    await fw.queueDiceOverride(100, 1, 50)
    await fw.submitDialog()
    return fw.waitFor(() => game.messages.contents.findLast(m => m.type === "test")?.system.test.target ?? null)
}

const setMove = (fw, name, move) => fw.executeInFoundry(
    (name, move) => game.actors.getName(name).update({ "system.details.move.value": move }).then(() => true), name, move)

/** Rename a skill and set its advances, so that a trained roll differs from a bare characteristic. */
const changeSkill = (fw, name, from, to, advances) => fw.executeInFoundry(
    (name, from, to, advances) => game.actors.getName(name).itemTypes.skill.find(s => s.name === from)
        .update({ name: to, "system.advances.value": advances }, { skipExperienceChecks: true }).then(() => true),
    name, from, to, advances)

test.describe("complex pursuit: test difficulty", () => {
    test("Move 1 rolls Athletics at Very Hard (-30)", async ({ fw }) => {
        await setMove(fw, "Guard 1", 1)
        try {
            const uuid = await pursueAs(fw, "Guard 1")
            await start(fw, uuid)
            await clickRollSkill(fw, uuid)
            expect(await targetOfRoll(fw)).toBe(10)
        } finally {
            await setMove(fw, "Guard 1", 4)
        }
    })

    test("Ride uses the rider's trained specialisation", async ({ fw }) => {
        await changeSkill(fw, "Rider", "Ride", "Ride (Horse)", 15)
        try {
            const uuid = await pursueAs(fw, "Rider")
            await fw.executeInFoundry(() => {
                const select = document.querySelector(".pursuit-setup [data-uuid] .participant-skill-select")
                    .closest(".pursuit-card").querySelectorAll(".participant-skill-select")
                for (const s of select) { s.value = "Ride"; s.dispatchEvent(new Event("change", { bubbles: true })) }
            })
            await start(fw, uuid)
            await clickRollSkill(fw, uuid)
            expect(await targetOfRoll(fw)).toBe(75)
        } finally {
            await changeSkill(fw, "Rider", "Ride (Horse)", "Ride", 0)
        }
    })
})
