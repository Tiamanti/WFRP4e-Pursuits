import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
    _tokensToParticipants, conditionHolders, CONDITION_QUERY, getMount, onConditionQuery, setCondition,
} from "../src/chat/pursuit-shared.mjs"

function actor({ conditions = [], mount = null, isMounted = !!mount, isOwner = true, move = 4 } = {}) {
    return {
        uuid: "Actor.x",
        isOwner,
        hasCondition:    c => conditions.includes(c),
        addCondition:    vi.fn(),
        removeCondition: vi.fn(),
        system: { isMounted, mount, details: { move: { value: move } } },
    }
}
const token = a => ({ actor: a, document: { name: "T", uuid: "Token.t" } })

describe("getMount", () => {
    it("returns the mount of a mounted actor", () => {
        const horse = actor()
        expect(getMount(actor({ mount: horse }))).toBe(horse)
    })
    it("returns null when the actor has dismounted", () => {
        expect(getMount(actor({ mount: actor(), isMounted: false }))).toBeNull()
    })
    it("returns null when the mount cannot be found", () => {
        expect(getMount(actor({ isMounted: true, mount: undefined }))).toBeNull()
        expect(getMount(null)).toBeNull()
    })
})

describe("_tokensToParticipants", () => {
    it("joins a mounted actor with Ride and the mount's Move", () => {
        const [p] = _tokensToParticipants([token(actor({ mount: actor({ move: 7 }) }))])
        expect(p).toMatchObject({ skill: "Ride", moveRating: 7, move: 4 })
    })
    it("joins an actor on foot with Athletics", () => {
        const [p] = _tokensToParticipants([token(actor())])
        expect(p).toMatchObject({ skill: "Athletics", moveRating: null, move: 4 })
    })
})

describe("conditionHolders", () => {
    const horse = actor({ conditions: ["prone"] })
    const rider = actor({ mount: horse })

    it("includes the mount of someone riding", () => {
        expect(conditionHolders(rider, { skill: "Ride" }, "prone")).toEqual([horse])
    })
    it("ignores the mount of someone pursuing on foot", () => {
        expect(conditionHolders(rider, { skill: "Athletics" }, "prone")).toEqual([])
    })
})

describe("setCondition", () => {
    const query = vi.fn()
    beforeEach(() => { game.users = { activeGM: { query } } })
    afterEach(() => { delete game.users; query.mockReset() })

    it("changes an owned actor directly", async () => {
        const a = actor()
        await setCondition(a, "prone", true)
        expect(a.addCondition).toHaveBeenCalledWith("prone")
        expect(query).not.toHaveBeenCalled()
    })
    it("asks the GM to change an actor the user does not own", async () => {
        const a = actor({ isOwner: false })
        await setCondition(a, "prone", false)
        expect(a.removeCondition).not.toHaveBeenCalled()
        expect(query).toHaveBeenCalledWith(CONDITION_QUERY, { actorUuid: "Actor.x", condition: "prone", active: false })
    })
    it("only lets players request pursuit conditions", async () => {
        const a = actor()
        fromUuid.mockResolvedValue(a)
        await onConditionQuery({ actorUuid: a.uuid, condition: "dead", active: true })
        expect(a.addCondition).not.toHaveBeenCalled()
        await onConditionQuery({ actorUuid: a.uuid, condition: "prone", active: true })
        expect(a.addCondition).toHaveBeenCalledWith("prone")
        fromUuid.mockResolvedValue(null)
    })
})
