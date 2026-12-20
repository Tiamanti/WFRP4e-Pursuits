import { expect, test } from "../fw.mjs"
import {
    acceptNavigation, clickRollSkill, clickSkip, createObstacle, getComplexTokenData, joinPursuit,
    rollForSL, rollInitiativeOrdered, rollSkill, waitForCondition, waitForOutcome, waitForTests,
} from "../helpers.mjs"

const CARD        = ".pursuit-card.pursuit-round"
const DIALOG      = ".pursuit-navigation-dialog"
const LARGE_LOG   = 0
const CLOSED_GATE = 4

/** Guard 1, played by Player, runs into an obstacle at 1 and fails with the given die. */
async function failAt(fw, player, obstacle, die, { distance = 5 } = {}) {
    await fw.sendChatCommand("/pursuit complex")
    await fw.waitForTextInLastChatMessage("Complex Pursuit")
    await joinPursuit(fw, ["Quarry 1"], "Quarry")
    await joinPursuit(fw, ["Guard 1"], "Pursuers")
    await fw.writeInLastChatMessageContaining(".pursuit-card", ".start-distance-input", String(distance))
    const quarry = await getComplexTokenData(fw, "Quarry 1")
    const guard  = await getComplexTokenData(fw, "Guard 1")
    await rollInitiativeOrdered(fw, [guard, quarry])
    await fw.clickInLastChatMessage('[data-action="start"]')
    await fw.waitForTextInLastChatMessageContaining(CARD, "Round 1")
    await createObstacle(fw, obstacle, 1 - distance)

    await player.openChat()
    await player.waitForSelector(`${CARD} [data-action="rollSkill"]`)
    await player.queueDiceOverride(100, 1, rollForSL(guard.skill + guard.moveModifier, 4))
    await player.queueDiceOverride(100, 1, die)
    await clickRollSkill(player, guard.tokenUuid)
    await player.submitDialog()
    await player.submitDialog()
    await player.waitForSelector(DIALOG)
    return { quarry, guard }
}

async function choose(session, action, die) {
    if (die) await session.queueDiceOverride(100, 1, die)
    await session.executeInFoundry(sel => { document.querySelector(sel).click(); return true }, `${DIALOG} [data-action="${action}"]`)
}

const dialogShows = (session, sl) => session.waitFor((sel, sl) =>
    document.querySelector(sel)?.textContent.includes(`(SL ${sl})`) ? true : null, 10000, DIALOG, sl)

const getState = fw => fw.executeInFoundry(() => {
    const { pursuers: [guard], obstacles = [] } = game.messages.contents
        .findLast(m => m.flags["wfrp4e-pursuits"]?.pursuitType).flags["wfrp4e-pursuits"]
    return { position: guard.position, actionsTaken: guard.actionsTaken, obstacles: obstacles.map(o => o.name) }
})

const waitForTurnOf = (fw, token) => fw.waitForSelector(`${CARD} [data-action="rollSkill"][data-token-uuid="${token.tokenUuid}"]`)

const isProne = fw => fw.executeInFoundry(() => !!game.actors.getName("Guard 1").hasCondition("prone"))

test.describe("complex pursuit: accept or reroll a failed obstacle test", () => {
    let player
    test.beforeEach(async ({ fw }) => { player = await fw.openAsUser("Player") })
    test.afterEach(async ({ fw }) => {
        await player.close()
        await fw.executeInFoundry(() => game.actors.getName("Guard 1")
            .update({ "system.status.corruption.value": 0 }, { skipCorruption: true }).then(() => true))
    })

    test("nothing happens until the player accepts", async ({ fw }) => {
        const { quarry } = await failAt(fw, player, LARGE_LOG, 99)
        expect(await isProne(fw)).toBe(false)
        expect(await getState(fw)).toMatchObject({ position: 0, actionsTaken: 0 })

        await acceptNavigation(player)
        await waitForCondition(fw, "Guard 1", "prone")
        await waitForTurnOf(fw, quarry)
        expect(await getState(fw)).toMatchObject({ position: 2, actionsTaken: 1 })
    })

    for (const [action, name] of [["fortune", "Fortune"], ["darkDeal", "a Dark Deal"]]) {
        test(`${name} can turn it into a success`, async ({ fw }) => {
            const { quarry } = await failAt(fw, player, LARGE_LOG, 99)
            await choose(player, action, 5)
            await waitForTurnOf(fw, quarry)
            expect(await isProne(fw)).toBe(false)
            expect((await getState(fw)).position).toBe(2)
            await player.waitForNoSelector(DIALOG)
        })
    }

    test("Fortune +1 SL can turn it into a success", async ({ fw }) => {
        // 61 against 60 is a marginal failure: SL -0.
        const { quarry } = await failAt(fw, player, LARGE_LOG, 61)
        await dialogShows(player, "-0")
        await choose(player, "addSL")
        await waitForTurnOf(fw, quarry)
        expect(await isProne(fw)).toBe(false)
    })

    test("after a failed Fortune reroll only a Dark Deal remains, and the last result counts", async ({ fw }) => {
        // Hard (-20) Climb from 20: 99 is SL -9 and causes a fall, 25 is SL -2 and does not.
        const { quarry } = await failAt(fw, player, CLOSED_GATE, 99)
        await choose(player, "fortune", 80)
        await dialogShows(player, -8)
        const actions = await player.executeInFoundry(sel =>
            [...document.querySelectorAll(`${sel} footer [data-action]`)].map(b => b.dataset.action), DIALOG)
        expect(actions).toEqual(["accept", "darkDeal"])

        const wounds = () => fw.executeInFoundry(() => game.actors.getName("Guard 1").system.status.wounds.value)
        const before = await wounds()
        await choose(player, "darkDeal", 25)
        await dialogShows(player, -2)
        await acceptNavigation(player)
        await waitForTurnOf(fw, quarry)
        expect(await wounds()).toBe(before)
        expect(await getState(fw)).toMatchObject({ position: 1, obstacles: ["Closed Gate"] })
    })

    test("a reroll from the chat menu counts too", async ({ fw }) => {
        const { quarry } = await failAt(fw, player, LARGE_LOG, 99)
        await player.queueDiceOverride(100, 1, 5)
        await player.rightClickLastChatMessage("Use a Fortune point to reroll")
        await waitForTurnOf(fw, quarry)
        await player.waitForNoSelector(DIALOG)
        expect(await isProne(fw)).toBe(false)
    })

    test("the obstacle test and its rerolls disappear when the next participant acts", async ({ fw }) => {
        const { quarry } = await failAt(fw, player, LARGE_LOG, 99)
        await choose(player, "fortune", 98)
        await player.waitFor(() => game.messages.contents.filter(m => m.type === "test").length === 3 ? true : null)
        await acceptNavigation(player)
        await waitForTurnOf(fw, quarry)
        await waitForTests(fw, ["Athletics", "Athletics", "Athletics"])
        await rollSkill(fw, quarry, 1)
        await waitForTests(fw, ["Athletics"])
    })

    test("falling over an obstacle does not catch the quarry right behind it", async ({ fw }) => {
        // The quarry is at 2 and the log at 1, so the same move crosses both.
        const { quarry, guard } = await failAt(fw, player, LARGE_LOG, 99, { distance: 2 })
        await acceptNavigation(player)
        await waitForCondition(fw, "Guard 1", "prone")
        await waitForTurnOf(fw, quarry)
        expect((await getState(fw)).position).toBe(1)

        // Standing up takes a turn, after which the chase goes on and can still end in a catch.
        await clickSkip(fw, quarry.tokenUuid)
        await fw.waitForSelector(`${CARD} [data-action="removeCondition"]`)
        await fw.clickInLastChatMessageContaining(CARD, '[data-action="removeCondition"]')
        await waitForTurnOf(fw, quarry)
        await clickSkip(fw, quarry.tokenUuid)
        await waitForTurnOf(fw, guard)
        await rollSkill(fw, guard, 1)
        await waitForOutcome(fw, "caught")
    })

    test("closing the dialog does not accept", async ({ fw }) => {
        await failAt(fw, player, LARGE_LOG, 99)
        const first = await player.executeInFoundry(sel => {
            const { id } = document.querySelector(sel)
            foundry.applications.instances.get(id).close()
            return id
        }, DIALOG)
        await player.waitFor((sel, first) => [...document.querySelectorAll(sel)].some(d => d.id !== first) ? true : null, 10000, DIALOG, first)
        expect(await isProne(fw)).toBe(false)
    })

    test("the player cannot roll again while deciding", async ({ fw }) => {
        const { guard } = await failAt(fw, player, LARGE_LOG, 99)
        await clickRollSkill(player, guard.tokenUuid)
        await player.waitFor(() => [...document.querySelectorAll("#notifications .notification")]
            .some(n => n.textContent.includes("Accept or reroll")) ? true : null)
    })

    test("the GM can skip a player who does not decide", async ({ fw }) => {
        const { quarry, guard } = await failAt(fw, player, LARGE_LOG, 99)
        await clickSkip(fw, guard.tokenUuid)
        await waitForTurnOf(fw, quarry)
        await player.waitForNoSelector(DIALOG)
        expect(await isProne(fw)).toBe(false)
        expect(await getState(fw)).toMatchObject({ position: 0, actionsTaken: 1, obstacles: ["Large Log"] })
        await waitForTests(fw, [])
    })

    test("an obstacle the GM adds in the meantime is kept", async ({ fw }) => {
        const { quarry } = await failAt(fw, player, LARGE_LOG, 99)
        await createObstacle(fw, CLOSED_GATE, 0)
        await fw.waitFor(() => game.messages.contents.findLast(m => m.flags["wfrp4e-pursuits"]?.pursuitType)
            .flags["wfrp4e-pursuits"].obstacles.length === 2 ? true : null)
        await acceptNavigation(player)
        await waitForTurnOf(fw, quarry)
        expect((await getState(fw)).obstacles).toEqual(["Closed Gate"])
    })
})
