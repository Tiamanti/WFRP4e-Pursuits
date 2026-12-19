import { onRenderHTML as simpleOnRenderHTML } from "./chat/pursuit-message-simple.mjs";
import { onRenderHTML as complexOnRenderHTML, onTestRolled, dispatchReroll, REROLL_SOCKET } from "./chat/pursuit-message-complex.mjs";
import { CONDITION_QUERY, onConditionQuery } from "./chat/pursuit-shared.mjs";
import { handlePursuitCommand } from "./commands/pursuit-command.mjs";

Hooks.once("setup", () => {
    game.wfrp4e.commands.add({
        pursuit: {
            description: game.i18n.localize("PURSUITS.CommandDescription"),
            args: ["type"],
            defaultArg: "type",
            callback: (type) => handlePursuitCommand(type),
        }
    });

    // For macros: game.modules.get("wfrp4e-pursuits").api.startPursuit("simple")
    game.modules.get("wfrp4e-pursuits").api = { startPursuit: handlePursuitCommand };
});

// The system only recognizes commands typed into chat, which arrive as HTML. Chat macros send plain text.
Hooks.on("chatMessage", (log, text) => {
    const command = /^\/pursuit(?:\s+(?<type>\S+))?\s*$/.exec(text);
    if (!command || game.wfrp4e.commands.match(text)) return;
    handlePursuitCommand(command.groups.type);
    return false;
});

Hooks.on("getSceneControlButtons", (controls) => {
    if (!controls.tokens) return;
    controls.tokens.tools.pursuit = {
        name: "pursuit",
        title: "PURSUITS.StartPursuit",
        icon: "fa-solid fa-person-running",
        order: Object.keys(controls.tokens.tools).length,
        button: true,
        visible: game.user.isGM,
        onChange: () => handlePursuitCommand(),
    };
});

CONFIG.queries[CONDITION_QUERY] = onConditionQuery;

Hooks.once("ready", () => {
    if (!game.user.isGM) return;
    game.socket.on(REROLL_SOCKET, async (msg) => {
        // With several GMs online, only one may apply it.
        if (game.users.activeGM !== game.user) return;
        if (msg?.action === "reroll") {
            await dispatchReroll(msg);
        } else if (msg?.action === "deleteMessages") {
            for (const id of msg.ids ?? []) game.messages.get(id)?.delete();
        }
    });
});

Hooks.on("renderChatMessageHTML", (message, html) => {
    if (!message.flags?.["wfrp4e-pursuits"]) return;
    if (!game.user.isGM) {
        html.querySelectorAll(".gm-only").forEach(el => el.remove());
    }
    const flags = message.flags["wfrp4e-pursuits"];
    const pursuitType = flags.pursuitType ?? (["catch", "fall"].includes(flags.type) ? "complex" : null);
    if (pursuitType === "simple")       simpleOnRenderHTML(message, html);
    else if (pursuitType === "complex") complexOnRenderHTML(message, html);
});

Hooks.on("wfrp4e:rollTest", (test) => onTestRolled(test));
