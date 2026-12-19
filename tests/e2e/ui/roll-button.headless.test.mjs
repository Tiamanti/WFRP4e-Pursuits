import { vi } from "vitest"
import { test, expect } from "../fw.mjs"
import { getTokenData, joinPursuit, rollForSL } from "../helpers.mjs"

// Example of a headless-only UI test. It runs in the same process as Foundry, so it can use
// `game` and `document` directly and spy on live documents, in the style of Testing Library:
//
//   user clicks X  →  method Z is called  →  Y is visible
//
// Prefer asserting on Y. Spy on Z only when the call itself is the point of the test.

test.describe("round card: Roll button", () => {
    test.afterEach(() => vi.restoreAllMocks())

    test("clicking Roll sets up an Athletics test, and submitting it shows the SL", async ({ fw }) => {
        const thief      = await startPursuit(fw)
        const setupSkill = vi.spyOn(game.actors.getName("Thief"), "setupSkill")

        await fw.user.click(rollButton("Thief"))
        expect(setupSkill).toHaveBeenCalledExactlyOnceWith("Athletics", expect.objectContaining({ skipTargets: true }))

        await fw.queueDiceOverride(100, 1, rollForSL(thief.skill, 2))
        await fw.user.click(await dialogButton('button[type="submit"]'))

        await expect.poll(() => row("Thief").querySelector(".sl-result")?.textContent.trim()).toBe("SL 2")
        expect(row("Knight").querySelector(".sl-result")).toBeNull()
    })

    test("closing the dialog without rolling records nothing", async ({ fw }) => {
        await startPursuit(fw)
        const messagesBefore = game.messages.size

        await fw.user.click(rollButton("Thief"))
        await fw.user.click(await dialogButton('[data-action="close"]'))
        await fw.settle()

        expect(openDialog()).toBeNull()
        expect(game.messages.size).toBe(messagesBefore)
        expect(row("Thief").querySelector(".sl-result")).toBeNull()
        expect(rollButton("Thief")).not.toBeNull()
    })
})

async function startPursuit(fw) {
    await fw.sendChatCommand("/pursuit simple")
    await fw.waitForTextInLastChatMessage("Simple Pursuit")
    await joinPursuit(fw, ["Thief"], "Quarry")
    await joinPursuit(fw, ["Knight"], "Pursuers")
    await fw.clickInLastChatMessage('[data-action="start"]')
    await fw.waitForTextInLastChatMessage("Resolve Round")
    return getTokenData(fw, "Thief")
}

const row = name => [...document.querySelectorAll(".pursuit-card.pursuit-round .pursuit-sl-row")]
    .find(r => r.querySelector(".participant-name").textContent.trim() === name)

const rollButton = name => row(name).querySelector('[data-action="rollSkill"]')

const openDialog = () => document.querySelector("footer.form-footer")?.closest(".application") ?? null

const dialogButton = selector => vi.waitUntil(() => openDialog()?.querySelector(selector))
