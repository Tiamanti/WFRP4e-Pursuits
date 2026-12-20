import { beforeEach, describe, expect, it, vi } from "vitest"
import { _enduranceDifficultyFields, checkExhaustion } from "../src/chat/exhaustion.mjs"
import { handlePerceptionReroll, sinkDeeper } from "../src/chat/obstacles.mjs"
import { _escapesEntanglement, _getMovePenalty, _moveDifficulty, _searchDifficulty } from "../src/chat/pursuit-complex-math.mjs"
import { canDropObstacle } from "../src/chat/pursuit-complex-render.mjs"
import { _simpleResolutionDelta } from "../src/chat/pursuit-round-simple.mjs"
import { findSkillName, isSuccess } from "../src/chat/pursuit-shared.mjs"
import { OBSTACLE_TABLE } from "../src/static/obstacles.mjs"

// Keys of game.wfrp4e.config.difficultyModifiers. The system silently rolls at +0 for any other name.
const DIFFICULTIES = { veasy: 60, easy: 40, average: 20, challenging: 0, difficult: -10, hard: -20, vhard: -30 }

describe("difficulties", () => {
    it("every obstacle uses names the system knows", () => {
        for (const o of OBSTACLE_TABLE) {
            for (const key of [o.perceptionDifficulty, o.navigateDifficulty, o.navigateDifficultyUnperceived]) {
                if (key !== null) expect(DIFFICULTIES, o.name).toHaveProperty(key)
            }
        }
    })

    it.each([60, 40, 20, 0, -10, -20, -30, -40, -50, -60])("an exhaustion test at %i is rolled at that modifier", modifier => {
        const fields = _enduranceDifficultyFields(modifier)
        expect(DIFFICULTIES[fields.difficulty] + (fields.modifier ?? 0)).toBe(modifier)
    })

    it.each([[1, -30], [2, -20], [3, 0], [4, 20], [7, 20]])("Athletics with Move %i is rolled at %i", (move, modifier) => {
        expect(DIFFICULTIES[_moveDifficulty(move, "Athletics")]).toBe(modifier)
    })

    it.each(["Ride", "Drive"])("%s has no penalty for a slow mount or vehicle", skill => {
        expect(_moveDifficulty(2, skill)).toBe("average")
        expect(_getMovePenalty(2, skill)).toBeNull()
        expect(_getMovePenalty(2, "Athletics")).toBe("(-20)")
    })
})

describe("quarry dropping obstacles", () => {
    it.each([[3, "easy"], [5, "average"], [7, "challenging"], [10, "hard"], [13, "vhard"]])(
        "searching with escape distance %i is %s", (distance, key) => {
            expect(_searchDifficulty(distance)).toBe(key)
            expect(DIFFICULTIES).toHaveProperty(key)
        })

    it("is possible once per turn", () => {
        expect(canDropObstacle({ actionsTaken: 2 })).toBe(true)
        expect(canDropObstacle({ actionsTaken: 2, obstacleTurn: 2 })).toBe(false)
        expect(canDropObstacle({ actionsTaken: 3, obstacleTurn: 2 })).toBe(true)
        expect(canDropObstacle(undefined)).toBe(false)
    })
})

describe("sinkDeeper", () => {
    const cool = SL => ({ setupSkill: vi.fn().mockResolvedValue({ roll: vi.fn(), result: { SL } }) })
    beforeEach(() => ChatMessage.create.mockClear())

    it("does nothing outside quicksand", async () => {
        expect(await sinkDeeper(cool("1"), { entangledThreshold: 30, quicksandRounds: null })).toEqual({})
    })
    it("adds d10 Strength for each of the first five rounds", async () => {
        expect(await sinkDeeper(cool("1"), { entangledThreshold: 25, quicksandRounds: 0 })).toEqual({ entangledThreshold: 30, quicksandRounds: 1 })
        expect(await sinkDeeper(cool("1"), { entangledThreshold: 45, quicksandRounds: 4 })).toEqual({ entangledThreshold: 50, quicksandRounds: 5 })
    })
    it.each([["-0", 1], ["+1", 0]])("asks for a Cool Test after the sixth: SL %s gives %i drowning warnings", async (SL, warnings) => {
        const actor = cool(SL)
        expect(await sinkDeeper(actor, { name: "Hero", entangledThreshold: 50, quicksandRounds: 5 })).toEqual({ quicksandRounds: 6 })
        expect(actor.setupSkill).toHaveBeenCalledWith("Cool", expect.objectContaining({ fields: { difficulty: "challenging" } }))
        expect(ChatMessage.create).toHaveBeenCalledTimes(warnings)
    })
    it("stops after that", async () => {
        const actor = cool("1")
        expect(await sinkDeeper(actor, { entangledThreshold: 50, quicksandRounds: 6 })).toEqual({})
        expect(actor.setupSkill).not.toHaveBeenCalled()
    })
})

describe("_escapesEntanglement", () => {
    it("opposes the test with a normal SL: a low roll holds better than a high one", () => {
        expect(_escapesEntanglement(1, 40, 31, 5)).toBe(false)
        expect(_escapesEntanglement(1, 40, 31, 95)).toBe(true)
    })
    it("is harder against a higher Strength", () => {
        expect(_escapesEntanglement(0, 40, 31, 50)).toBe(true)
        expect(_escapesEntanglement(0, 40, 80, 50)).toBe(false)
    })
    it("gives a tie to the higher Strength", () => {
        expect(_escapesEntanglement(0, 40, 31, 31)).toBe(true)
        expect(_escapesEntanglement(0, 20, 31, 31)).toBe(false)
    })
})

describe("simple pursuit movement bonus", () => {
    it("matches the Core Rulebook example", () => {
        // Perdita (Move 8) chases bandits with Move 7 and 9: bonuses +1, +0 and +2.
        const { effectiveQuarrySLs, effectivePursuerSLs } = _simpleResolutionDelta({
            quarry:   [{ tokenUuid: "b1", move: 7 }, { tokenUuid: "b2", move: 9 }],
            pursuers: [{ tokenUuid: "p", move: 8 }],
            slResults: [], distance: 5, escapeDistance: 10,
        })
        expect(effectiveQuarrySLs).toEqual([0, 2])
        expect(effectivePursuerSLs).toEqual([1])
    })
})

describe("isSuccess", () => {
    it.each([["+2", true], ["0", true], ["+0", true], ["-0", false], ["-1", false]])("SL %s → %s", (sl, expected) => {
        expect(isSuccess(Number(sl))).toBe(expected)
    })
})

describe("checkExhaustion", () => {
    it.each([["-0", 1], ["-2", 1], ["+0", 0]])("SL %s adds %i Fatigued", async (SL, times) => {
        const actor = {
            setupSkill:   vi.fn().mockResolvedValue({ roll: vi.fn(), result: { SL } }),
            addCondition: vi.fn(),
        }
        await checkExhaustion(actor, { skill: "Athletics" }, 10)
        expect(actor.addCondition).toHaveBeenCalledTimes(times)
    })
})

describe("findSkillName", () => {
    const actor = (...skills) => ({ itemTypes: { skill: skills.map(([name, value]) => ({ name, system: { total: { value } } })) } })

    it("uses the best specialisation", () => {
        expect(findSkillName(actor(["Ride (Wolf)", 30], ["Ride (Horse)", 55], ["Drive", 70]), "Ride")).toBe("Ride (Horse)")
    })
    it("keeps the plain name when the actor has that skill or none at all", () => {
        expect(findSkillName(actor(["Athletics", 40]), "Athletics")).toBe("Athletics")
        expect(findSkillName(actor(), "Ride")).toBe("Ride")
    })
})

describe("handlePerceptionReroll", () => {
    const update = vi.fn()
    beforeEach(() => {
        update.mockReset()
        game.messages.get.mockImplementation(() => ({ update }))
    })

    it("stores the new result", async () => {
        const liveData = { obstacles: [{
            id: "o", position: 1, perceivedBy: [], navigatedBy: [],
            perceptionTests: [{ tokenUuid: "p", messageIds: ["m1"], perceived: false }],
        }] }
        await handlePerceptionReroll({ id: "msg" }, liveData, "p", "o", "m2", true)
        const [obstacle] = update.mock.calls[0][0]["flags.wfrp4e-pursuits.obstacles"]
        expect(obstacle.perceivedBy).toEqual(["p"])
        expect(obstacle.perceptionTests[0].messageIds).toEqual(["m1", "m2"])
    })
})
