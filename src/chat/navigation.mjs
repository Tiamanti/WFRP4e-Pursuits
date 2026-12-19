import { isSuccess } from "./pursuit-shared.mjs";

/** What the player can still do about a failed test, under the same conditions as the system's chat menu. */
function _rerollOptions(test) {
    const { actor, fortuneUsed } = test;
    const fortune = test.e5 ? 0 : actor.system.status.fortune?.value ?? 0;
    const options = [];
    if (fortune > 0 && !fortuneUsed?.reroll) {
        options.push({ action: "fortune", label: game.i18n.format("PURSUITS.NavigationFortune", { fortune }), run: () => test.useFortune("reroll") });
    }
    if (fortune > 0 && !fortuneUsed?.SL) {
        options.push({ action: "addSL", label: game.i18n.format("PURSUITS.NavigationAddSL", { fortune }), run: () => test.useFortune("addSL") });
    }
    if (actor.type === "character" && game.wfrp5e?.darkDeals) {
        options.push({ action: "darkDeal", label: "PURSUITS.NavigationDarkDeal", run: () => test.useDarkDeal() });
    }
    return options;
}

/**
 * Wait for the test to change, whoever changes it and from wherever: the dialog, the chat menu or another client.
 * `changed` resolves with the id of the message that now holds the result, or null when the turn is over.
 */
function _watchTest(messageId, pursuitMessageId, isStale) {
    const resultOf = () => JSON.stringify(game.messages.get(messageId)?.system.test?.result?.SL);
    const before   = resultOf();
    const hooks    = {};
    const changed  = new Promise(resolve => {
        hooks.createChatMessage = Hooks.on("createChatMessage", message => {
            if (message.type === "test" && message.system.test?.context.previousMessage === messageId) resolve(message.id);
        });
        hooks.updateChatMessage = Hooks.on("updateChatMessage", message => {
            if (message.id === messageId && resultOf() !== before) resolve(messageId);
            if (message.id === pursuitMessageId && isStale()) resolve(null);
        });
    });
    return { changed, stop: () => Object.entries(hooks).forEach(([name, id]) => Hooks.off(name, id)) };
}

function _ask(participant, obstacle, sl, options) {
    const content = game.i18n.format("PURSUITS.NavigationFailed", {
        name:         `<strong>${foundry.utils.escapeHTML(participant.name)}</strong>`,
        obstacle:     `<strong>${foundry.utils.escapeHTML(obstacle.name)}</strong>`,
        sl:           Object.is(sl, -0) ? "-0" : sl,
        consequences: foundry.utils.escapeHTML(obstacle.consequencesText ?? ""),
    });
    let dialog;
    const answer = new Promise(resolve => {
        dialog = new foundry.applications.api.DialogV2({
            classes: ["pursuit-navigation-dialog"],
            window:  { title: "PURSUITS.NavigationTitle" },
            position: { width: 640 },
            content: `<p>${content}</p>`,
            buttons: [
                { action: "accept", label: "PURSUITS.NavigationAccept", default: true },
                ...options.map(({ action, label }) => ({ action, label })),
            ],
            submit: async action => resolve({ action }),
        });
        dialog.addEventListener("close", () => resolve({ action: null }));
        dialog.render({ force: true });
    });
    return { answer, close: () => dialog.close() };
}

/**
 * Let the player reroll a failed obstacle test before its consequences apply.
 * @param {object} p
 * @param {string} p.messageId        - chat message of the test
 * @param {string} p.pursuitMessageId
 * @param {object} p.participant
 * @param {object} p.obstacle
 * @param {string[]} p.messageIds     - receives the ids of reroll messages
 * @param {() => boolean} p.isStale   - whether the turn has ended without them
 * @returns {Promise<{passed: boolean, sl: number}|null>} the final result, or null when the turn has ended
 */
export async function settleNavigation({ messageId, pursuitMessageId, participant, obstacle, messageIds, isStale }) {
    for (;;) {
        const test = game.messages.get(messageId)?.system.test;
        const sl   = Number(test?.result?.SL ?? 0);
        if (isStale()) return null;
        if (isSuccess(sl)) return { passed: true, sl };
        const options = _rerollOptions(test);
        if (!options.length) return { passed: false, sl };

        const watch  = _watchTest(messageId, pursuitMessageId, isStale);
        const dialog = _ask(participant, obstacle, sl, options);
        try {
            const result = await Promise.race([dialog.answer, watch.changed.then(id => ({ id }))]);
            if (result.action === "accept") return isStale() ? null : { passed: false, sl };
            if ("id" in result) {
                if (result.id === null) return null;
                if (result.id !== messageId) messageIds.push(result.id);
                messageId = result.id;
                continue;
            }
            const option = options.find(o => o.action === result.action);
            // Closing the dialog decides nothing, so ask again.
            if (!option) continue;
            option.run();
            const id = await watch.changed;
            if (id === null) return null;
            if (id !== messageId) messageIds.push(id);
            messageId = id;
        } finally {
            watch.stop();
            dialog.close();
        }
    }
}
