import { expect, test } from "./fw.mjs"
import {
    clickRollPerception, createObstacle, getComplexTokenData, getTokenData, joinPursuit, rollForSL,
    rollInitiativeOrdered, rollSkill, waitForCondition, waitForRowSL,
} from "./helpers.mjs"

const CARD      = ".pursuit-card.pursuit-round"
const DARK_DEAL = "Take a Dark Deal to reroll (+1 Corruption)"
const FORTUNE   = "Use a Fortune point to reroll"
const ADD_SL    = "Use a Fortune point to add +1 SL"

/** Guard 1, played by Player, pursues Quarry 1. In complex pursuits Guard 1 acts first. */
async function start(fw, type, distance = "5") {
    await fw.sendChatCommand(`/pursuit ${type}`)
    await fw.waitForTextInLastChatMessage(type === "simple" ? "Simple Pursuit" : "Complex Pursuit")
    await joinPursuit(fw, ["Quarry 1"], "Quarry")
    await joinPursuit(fw, ["Guard 1"], "Pursuers")
    await fw.writeInLastChatMessageContaining(".pursuit-card", ".start-distance-input", distance)
    const get    = type === "simple" ? getTokenData : getComplexTokenData
    const quarry = { moveModifier: 0, ...await get(fw, "Quarry 1") }
    const guard  = { moveModifier: 0, ...await get(fw, "Guard 1") }
    if (type === "complex") await rollInitiativeOrdered(fw, [guard, quarry])
    await fw.clickInLastChatMessage('[data-action="start"]')
    await fw.waitForSelector(`${CARD} [data-action="rollSkill"]`)
    return { quarry, guard, die: sl => rollForSL(guard.skill + guard.moveModifier, sl) }
}

async function asPlayer(fw, play) {
    const player = await fw.openAsUser("Player")
    try {
        await player.openChat()
        await play(player)
    } finally {
        await player.close()
    }
}

/** Pick an entry from the context menu of the newest test, whatever was posted after it. */
async function useOnLastTest(session, label, die) {
    if (die) await session.queueDiceOverride(100, 1, die)
    await session.executeInFoundry(label => {
        const id = game.messages.contents.findLast(m => m.type === "test" && m.system.test.actor.name === "Guard 1").id
        const li = document.querySelector(`.chat-message[data-message-id="${id}"]`)
        const options = []
        Hooks.callAll("getChatMessageContextOptions", document, options)
        const option = options.find(o => o.name === label)
        if (!option?.condition(li)) throw new Error(`"${label}" is not available`)
        option.callback(li)
        return true
    }, label)
}

const getState = fw => fw.executeInFoundry(() => {
    const { pursuers, obstacles = [], slResults } = game.messages.contents
        .findLast(m => m.flags["wfrp4e-pursuits"]?.pursuitType).flags["wfrp4e-pursuits"]
    const [guard] = pursuers
    const ids = slResults?.[0]?.messageIds ?? guard.lastActionMessageIds
    return {
        position:  guard.position,
        rolls:     ids.map(id => game.messages.get(id)?.system.test?.skill?.name ?? null),
        perceived: obstacles.map(o => o.perceivedBy.includes(guard.tokenUuid)),
    }
})

const getCorruption = fw => fw.executeInFoundry(() => game.actors.getName("Guard 1").system.status.corruption.value)

const setCorruption = (fw, value) => fw.executeInFoundry(
    value => game.actors.getName("Guard 1").update({ "system.status.corruption.value": value }, { skipCorruption: true }).then(() => true), value)

for (const type of ["simple", "complex"]) {
    test.describe(`${type} pursuit: a player changes their roll`, () => {
        test("with a Dark Deal that takes Corruption over the limit", async ({ fw }) => {
            const { guard, die } = await start(fw, type)
            const max = await fw.executeInFoundry(() => game.actors.getName("Guard 1").system.status.corruption.max)
            await setCorruption(fw, max)
            await asPlayer(fw, async player => {
                await rollSkill(player, guard, -1)
                await waitForRowSL(fw, "Guard 1", -1)
                await useOnLastTest(player, DARK_DEAL, die(4))
                await waitForRowSL(fw, "Guard 1", 4)
                // Corruption asks for an Endurance Test, which is not part of the pursuit.
                await player.queueDiceOverride(100, 1, 1)
                await player.submitDialog()
                await fw.waitFor(() => game.messages.contents.findLast(m => m.type === "test")?.system.test.skill?.name === "Endurance" ? true : null)
            })
            expect((await getState(fw)).rolls).toEqual(["Athletics", "Athletics"])
            await waitForRowSL(fw, "Guard 1", 4)
        })

        test.beforeEach(({ fw }) => setCorruption(fw, 0))
        test.afterEach(({ fw }) => setCorruption(fw, 0))

        test("with a Dark Deal", async ({ fw }) => {
            const { guard, die } = await start(fw, type)
            await asPlayer(fw, async player => {
                await rollSkill(player, guard, -1)
                await waitForRowSL(fw, "Guard 1", -1)
                await useOnLastTest(player, DARK_DEAL, die(4))
                await waitForRowSL(fw, "Guard 1", 4)
            })
            expect(await getCorruption(fw)).toBe(1)
            const { position, rolls } = await getState(fw)
            expect(rolls).toEqual(["Athletics", "Athletics"])
            if (type === "complex") expect(position).toBe(2)
        })

        test("with a Dark Deal that makes it worse", async ({ fw }) => {
            const { guard, die } = await start(fw, type)
            await asPlayer(fw, async player => {
                await rollSkill(player, guard, 4)
                await waitForRowSL(fw, "Guard 1", 4)
                await useOnLastTest(player, DARK_DEAL, die(-2))
                await waitForRowSL(fw, "Guard 1", -2)
            })
            if (type === "complex") expect((await getState(fw)).position).toBe(0)
        })

        test("with Fortune and then a Dark Deal", async ({ fw }) => {
            const { guard, die } = await start(fw, type)
            await asPlayer(fw, async player => {
                await rollSkill(player, guard, -2)
                await waitForRowSL(fw, "Guard 1", -2)
                await useOnLastTest(player, FORTUNE, die(-1))
                await waitForRowSL(fw, "Guard 1", -1)
                await useOnLastTest(player, DARK_DEAL, die(4))
                await waitForRowSL(fw, "Guard 1", 4)
            })
            const { position, rolls } = await getState(fw)
            expect(rolls).toEqual(["Athletics", "Athletics", "Athletics"])
            if (type === "complex") expect(position).toBe(2)
        })

        test("with a Dark Deal while someone else is rolling", async ({ fw }) => {
            const { guard, die } = await start(fw, type)
            await asPlayer(fw, async player => {
                await rollSkill(player, guard, -1)
                await waitForRowSL(fw, "Guard 1", -1)
                // Someone else's test reaches chat after the Dark Deal is rolled, but before its message does.
                await player.executeInFoundry(() => {
                    const { system } = game.messages.contents.findLast(m => m.type === "test").toObject()
                    const id = Hooks.on("preCreateChatMessage", message => {
                        if (message.type !== "test") return
                        Hooks.off("preCreateChatMessage", id)
                        Hooks.callAll("createChatMessage", new ChatMessage.implementation({ _id: "decoy00000000000", type: "test", system, content: "decoy" }), {}, game.userId)
                    })
                    return true
                })
                await useOnLastTest(player, DARK_DEAL, die(4))
                await waitForRowSL(fw, "Guard 1", 4)
            })
            expect((await getState(fw)).rolls).toEqual(["Athletics", "Athletics"])
        })

        test("with Fortune for +1 SL", async ({ fw }) => {
            const { guard } = await start(fw, type)
            await asPlayer(fw, async player => {
                await rollSkill(player, guard, 3)
                await waitForRowSL(fw, "Guard 1", 3)
                await useOnLastTest(player, ADD_SL)
                await waitForRowSL(fw, "Guard 1", 4)
            })
            const { position, rolls } = await getState(fw)
            expect(rolls).toEqual(["Athletics"])
            if (type === "complex") expect(position).toBe(2)
        })

        test("with a Dark Deal and then Fortune for +1 SL", async ({ fw }) => {
            const { guard, quarry, die } = await start(fw, type)
            await asPlayer(fw, async player => {
                await rollSkill(player, guard, -1)
                await waitForRowSL(fw, "Guard 1", -1)
                await useOnLastTest(player, DARK_DEAL, die(3))
                await waitForRowSL(fw, "Guard 1", 3)
                await useOnLastTest(player, ADD_SL)
                await waitForRowSL(fw, "Guard 1", 4)
            })
            // The next test belongs to the quarry and must not be taken for another reroll.
            await rollSkill(fw, quarry, 1)
            await waitForRowSL(fw, "Quarry 1", 1)
            if (type === "complex") expect((await getState(fw)).position).toBe(2)
        })
    })
}

test.describe("complex pursuit: what a player's reroll undoes", () => {
    test.afterEach(({ fw }) => setCorruption(fw, 0))

    test("a Dark Deal after tripping removes Prone", async ({ fw }) => {
        const { guard, die } = await start(fw, "complex")
        const makeHarder = modifier => fw.executeInFoundry(m =>
            game.actors.getName("Guard 1").update({ "system.characteristics.ag.modifier": m }).then(() => true), modifier)
        await makeHarder(-30)
        try {
            await asPlayer(fw, async player => {
                await player.queueDiceOverride(100, 1, 95)
                await player.clickInLastChatMessageContaining(CARD, `[data-action="rollSkill"][data-token-uuid="${guard.tokenUuid}"]`)
                await player.submitDialog()
                await waitForCondition(fw, "Guard 1", "prone")
                await useOnLastTest(player, DARK_DEAL, 25)
                await waitForCondition(fw, "Guard 1", "prone", false)
                await waitForRowSL(fw, "Guard 1", 1)
            })
        } finally {
            await makeHarder(0)
        }
        expect(die(1)).toBe(55)
        expect((await getState(fw)).position).toBe(1)
    })

    for (const [label, name] of [[FORTUNE, "Fortune"], [DARK_DEAL, "a Dark Deal"]]) {
        test(`${name} lets them notice an obstacle after all`, async ({ fw }) => {
            const { guard } = await start(fw, "complex")
            await createObstacle(fw, 2, -4)
            await asPlayer(fw, async player => {
                await player.waitForSelector(`${CARD} [data-action="rollPerception"]`)
                await player.queueDiceOverride(100, 1, 80)
                await clickRollPerception(player, guard.tokenUuid)
                await player.submitDialog()
                await fw.waitForSelector(`${CARD} [data-action="rollSkill"]`)
                expect((await getState(fw)).perceived).toEqual([false])
                await useOnLastTest(player, label, 5)
                await fw.waitFor(() => game.messages.contents.findLast(m => m.flags["wfrp4e-pursuits"]?.pursuitType)
                    .flags["wfrp4e-pursuits"].obstacles[0].perceivedBy.length ? true : null)
            })
        })
    }
})
