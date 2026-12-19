import { vi } from "vitest"
import { test, expect } from "../fw.mjs"

test.describe("starting a pursuit without the chat command", () => {
    test.afterEach(async () => {
        vi.restoreAllMocks()
        await Macro.deleteDocuments([], { deleteAll: true })
        document.querySelector('.pursuit-type-dialog [data-action="close"]')?.click()
    })

    test("the token controls button asks for the type, then posts the setup card", async ({ fw }) => {
        await ui.controls.activate({ control: "tokens" })
        const button = await fw.waitForElement('#scene-controls-tools [data-tool="pursuit"]')

        // The toolbar ignores clicks until the canvas is ready, which it never is in headless mode.
        vi.spyOn(canvas, "ready", "get").mockReturnValue(true)
        await fw.user.click(button)
        vi.restoreAllMocks()
        await fw.user.click(await fw.waitForElement('.pursuit-type-dialog [data-action="selectSimple"]'))

        await fw.waitForTextInLastChatMessage("Simple Pursuit")
        expect(document.querySelector(".pursuit-type-dialog")).toBeNull()
    })

    test("players do not get the button", async ({ fw }) => {
        const player = await fw.openAsUser("Player")
        try {
            const visible = await player.executeInFoundry(() => ui.controls.controls.tokens.tools.pursuit?.visible ?? false)
            expect(visible).toBe(false)
        } finally {
            await player.close()
        }
    })

    for (const [type, command] of [
        ["script", 'game.modules.get("wfrp4e-pursuits").api.startPursuit("complex")'],
        ["chat", "/pursuit complex"],
    ]) {
        test(`a ${type} macro starts the given type directly`, async ({ fw }) => {
            const macro = await Macro.create({ name: "Pursuit", type, command })
            await macro.execute()
            await fw.waitForTextInLastChatMessage("Complex Pursuit")
        })
    }

    test("a chat macro without a type asks for it", async ({ fw }) => {
        const macro = await Macro.create({ name: "Pursuit", type: "chat", command: "/pursuit" })
        macro.execute()
        await fw.waitForElement(".pursuit-type-dialog")
    })
})
