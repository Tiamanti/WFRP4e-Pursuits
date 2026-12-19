import { conditionHolders, findSkillName, isSuccess, setCondition, updateMessage, REROLL_SOCKET } from "./pursuit-shared.mjs";
import { canDropObstacle, renderComplexRoundContent } from "./pursuit-complex-render.mjs";
import { onExcludePair, onIgnoreQuarry, onEndPursuit } from "./pursuit-complex-catch.mjs";
import { applyComplexAction, isNavigating, _isActiveComplexTurn } from "./pursuit-round-complex.mjs";
import {
    _onJoinQuarry, _onJoinPursuers, _onRemoveParticipant,
    _onRollInitiative, _onStart,
} from "./pursuit-complex-setup.mjs";
import { _escapesEntanglement, _moveDifficulty, _searchDifficulty } from "./pursuit-complex-math.mjs";
import { checkExhaustion } from "./exhaustion.mjs";
import { onApplyFall } from "./falls.mjs";
import { createObstacleRecord, handlePerceptionReroll, sinkDeeper } from "./obstacles.mjs";
import { applySimpleReroll } from "./pursuit-message-simple.mjs";
import { openObstacleDialog } from "../apps/obstacle-dialog.mjs";

export { REROLL_SOCKET };

// ─────────────────────────────────────────────────────────────────────────────
// HTML render hook
// ─────────────────────────────────────────────────────────────────────────────

export function onRenderHTML(message, html) {
    html.addEventListener("click", async (ev) => {
        const target = ev.target.closest("[data-action]");
        if (!target) return;
        const handler = _actions[target.dataset.action];
        if (handler) {
            ev.preventDefault();
            if (_turnActions.has(target.dataset.action) && isNavigating(message.id)) {
                ui.notifications.warn(game.i18n.localize("PURSUITS.NavigationFirst"));
                return;
            }
            await handler(message, ev, target);
        }
    });
    html.addEventListener("change", (ev) => {
        const select = ev.target.closest(".participant-skill-select");
        if (!select) return;
        const li = select.closest(".participant");
        const moveRatingRow = li?.querySelector(".participant-move-rating-row");
        if (!moveRatingRow) return;
        moveRatingRow.style.display = (select.value === "Ride" || select.value === "Drive") ? "" : "none";
    });
}

const _turnActions = new Set(["rollSkill", "skipRoll", "removeCondition", "rollStrengthEscape", "rollPerception", "dropObstacle"]);

const _actions = {
    joinQuarry:        _onJoinQuarry,
    joinPursuers:      _onJoinPursuers,
    removeParticipant: _onRemoveParticipant,
    rollInitiative:    _onRollInitiative,
    start:             _onStart,
    rollSkill:         _onRollSkill,
    skipRoll:          _onSkipRoll,
    removeCondition:   _onRemoveCondition,
    rollStrengthEscape: _onRollStrengthEscape,
    createObstacle:    _onCreateObstacle,
    dropObstacle:      _onDropObstacle,
    applyFall:         onApplyFall,
    rollPerception:    _onRollPerception,
    excludePair:       onExcludePair,
    ignoreQuarry:      onIgnoreQuarry,
    endPursuit:        onEndPursuit,
};

// ─────────────────────────────────────────────────────────────────────────────
// Active-phase action handlers
// ─────────────────────────────────────────────────────────────────────────────

async function _onRollSkill(message, ev, target) {
    const { actorUuid, tokenUuid } = target.dataset;
    const actor = actorUuid ? await fromUuid(actorUuid) : null;
    if (!actor) {
        ui.notifications.warn("No actor found for this participant.");
        return;
    }
    if (!game.user.isGM && !actor.isOwner) {
        ui.notifications.warn(game.i18n.localize("PURSUITS.NotYourTurn"));
        return;
    }
    const flags          = message.flags?.["wfrp4e-pursuits"] ?? {};
    const allParticipants = [...(flags.quarry ?? []), ...(flags.pursuers ?? [])];
    const participant    = allParticipants.find(p => p.tokenUuid === tokenUuid);
    const skillName      = participant?.skill ?? "Athletics";
    const move           = participant?.move ?? 4;

    const difficulty     = _moveDifficulty(move, skillName);

    const test = await actor.setupSkill(findSkillName(actor, skillName), { appendTitle: "  - Pursuit", skipTargets: true, fields: { difficulty } });
    if (!test) return;
    await test.roll();
    const sl = Number(test.result?.SL ?? 0);

    const liveData        = game.messages.get(message.id)?.flags?.["wfrp4e-pursuits"] ?? {};
    const messageId       = test.context?.messageId;
    const newActionsTaken = (participant.actionsTaken ?? 0) + 1;
    const applied = await applyComplexAction(message, liveData, tokenUuid, { sl, messageId, isReroll: false, isSkip: false });
    if (applied !== false) await checkExhaustion(actor, participant, newActionsTaken);
}

/** Spend the turn without moving. It still counts towards exhaustion. */
async function _skipTurn(message, actor, tokenUuid, extraParticipantFields = {}) {
    const liveData    = game.messages.get(message.id)?.flags?.["wfrp4e-pursuits"] ?? {};
    const participant = [...(liveData.quarry ?? []), ...(liveData.pursuers ?? [])].find(p => p.tokenUuid === tokenUuid);
    const applied     = await applyComplexAction(message, liveData, tokenUuid, { isSkip: true, extraParticipantFields });
    if (applied !== false) await checkExhaustion(actor, participant, (participant.actionsTaken ?? 0) + 1);
}

async function _onSkipRoll(message, ev, target) {
    const { actorUuid, tokenUuid } = target.dataset;
    const actor = actorUuid ? await fromUuid(actorUuid) : null;
    if (!game.user.isGM && !actor?.isOwner) {
        ui.notifications.warn(game.i18n.localize("PURSUITS.NotYourTurn"));
        return;
    }
    await _skipTurn(message, actor, tokenUuid);
}

async function _onRemoveCondition(message, ev, target) {
    const { actorUuid, tokenUuid, condition } = target.dataset;
    const actor = actorUuid ? await fromUuid(actorUuid) : null;
    if (!actor) return;
    if (!game.user.isGM && !actor.isOwner) {
        ui.notifications.warn(game.i18n.localize("PURSUITS.NotYourTurn"));
        return;
    }
    const liveData    = game.messages.get(message.id)?.flags?.["wfrp4e-pursuits"] ?? {};
    const participant = [...(liveData.quarry ?? []), ...(liveData.pursuers ?? [])].find(p => p.tokenUuid === tokenUuid);
    for (const holder of conditionHolders(actor, participant, condition)) await setCondition(holder, condition, false);
    await _skipTurn(message, actor, tokenUuid);
}

async function _onRollStrengthEscape(message, ev, target) {
    const { actorUuid, tokenUuid } = target.dataset;
    const threshold = Number(target.dataset.entangledThreshold ?? 30);
    const actor = actorUuid ? await fromUuid(actorUuid) : null;
    if (!actor) return;
    if (!game.user.isGM && !actor.isOwner) {
        ui.notifications.warn(game.i18n.localize("PURSUITS.NotYourTurn"));
        return;
    }
    const flags = message.flags?.["wfrp4e-pursuits"] ?? {};
    const participant = [...(flags.quarry ?? []), ...(flags.pursuers ?? [])]
        .find(p => p.tokenUuid === tokenUuid);

    const holder = conditionHolders(actor, participant, "entangled")[0] ?? actor;

    const test = await holder.setupCharacteristic("s", {
        appendTitle: " - Escape Entanglement",
        skipTargets: true,
    });
    if (!test) return;
    await test.roll();
    const actorSl = Number(test.result?.SL ?? 0);

    const thresholdRoll = Math.floor(Math.random() * 100) + 1;
    const strength      = holder.system.characteristics.s.value;

    const freed = _escapesEntanglement(actorSl, strength, threshold, thresholdRoll);
    if (freed) await setCondition(holder, "entangled", false);

    const pName = holder === actor ? (participant?.name ?? actor.name) : holder.name;
    const resultMsg = freed
        ? `<strong>${pName}</strong> breaks free from entanglement!`
        : `<strong>${pName}</strong> fails to break free (SL ${actorSl}, opposed by Strength ${threshold} rolling ${thresholdRoll}) and remains entangled.`;
    await ChatMessage.create({
        content: `<div class="pursuit-card pursuit-notification"><p>${resultMsg}</p></div>`,
    });

    const fields = freed ? { entangledThreshold: null, quicksandRounds: null } : await sinkDeeper(holder, participant);
    await _skipTurn(message, actor, tokenUuid, { ...fields, turnMessageIds: [test.context?.messageId].filter(Boolean) });
}

/** Change fields of an active pursuit and re-render its card. */
async function _updatePursuit(message, changes) {
    const data    = { ...game.messages.get(message.id)?.flags?.["wfrp4e-pursuits"], ...changes };
    const content = await renderComplexRoundContent({
        pursuitType:    data.pursuitType,
        distance:       data.distance,
        escapeDistance: data.escapeDistance,
        quarry:         data.quarry   ?? [],
        pursuers:       data.pursuers ?? [],
        roundLog:       data.roundLog ?? [],
        ignoredPairs:   data.ignoredPairs  ?? [],
        caughtPending:  data.caughtPending ?? [],
        obstacles:      data.obstacles     ?? [],
    });
    const flags = Object.fromEntries(Object.entries(changes).map(([key, value]) => [`flags.wfrp4e-pursuits.${key}`, value]));
    await updateMessage(message.id, { content, ...flags });
}

async function _onCreateObstacle(message, ev, target) {
    if (!game.user.isGM) return;
    const { quarry = [] }   = game.messages.get(message.id)?.flags?.["wfrp4e-pursuits"] ?? {};
    const maxQuarryPosition = quarry.length > 0 ? Math.max(...quarry.map(q => q.position ?? 0)) : 0;

    const result = await openObstacleDialog();
    if (!result) return;

    const { quarry: freshQuarry = [], pursuers = [], obstacles = [] } = game.messages.get(message.id)?.flags?.["wfrp4e-pursuits"] ?? {};
    const obstacle = createObstacleRecord(result.obstacleEntry, maxQuarryPosition + result.relativeDistance, [...freshQuarry, ...pursuers]);
    await _updatePursuit(message, { obstacles: [...obstacles, obstacle] });
}

/** The quarry finds or brings something to drop behind them, then deploys it with an Athletics Test. */
async function _onDropObstacle(message, ev, target) {
    const { actorUuid, tokenUuid } = target.dataset;
    const actor = actorUuid ? await fromUuid(actorUuid) : null;
    const read  = () => {
        const data = game.messages.get(message.id)?.flags?.["wfrp4e-pursuits"] ?? {};
        return { data, participant: (data.quarry ?? []).find(q => q.tokenUuid === tokenUuid) };
    };
    const mayAct = () => {
        const { data, participant } = read();
        return canDropObstacle(participant) && _isActiveComplexTurn(data, tokenUuid);
    };
    if (!actor || (!game.user.isGM && !actor.isOwner) || !mayAct()) {
        ui.notifications.warn(game.i18n.localize("PURSUITS.NotYourTurn"));
        return;
    }
    const notify = key => ChatMessage.create({
        content: `<div class="pursuit-card pursuit-notification"><p>${game.i18n.format(key, { name: `<strong>${read().participant.name}</strong>` })}</p></div>`,
    });
    const turnMessageIds = [];
    // One attempt per turn, spent as soon as anything has been rolled.
    const spendAttempt = (changes = {}) => _updatePursuit(message, {
        quarry: read().data.quarry.map(q => q.tokenUuid === tokenUuid ? { ...q, obstacleTurn: q.actionsTaken ?? 0, turnMessageIds } : q),
        ...changes,
    });

    const source = await foundry.applications.api.DialogV2.wait({
        classes: ["obstacle-source-dialog"],
        window:  { title: "PURSUITS.DropObstacle" },
        content: `<p>${game.i18n.localize("PURSUITS.DropObstacleHint")}</p>`,
        buttons: [
            { action: "search",   label: "PURSUITS.SearchSurroundings", default: true },
            { action: "trapping", label: "PURSUITS.UseTrapping" },
        ],
        rejectClose: false,
    });
    if (!source) return;

    if (source === "search") {
        const difficulty = _searchDifficulty(read().data.escapeDistance);
        const search = await actor.setupSkill("Perception", { appendTitle: " - Find an obstacle", skipTargets: true, fields: { difficulty } });
        if (!search || !mayAct()) return;
        await search.roll();
        turnMessageIds.push(search.context.messageId);
        if (!isSuccess(Number(search.result?.SL ?? 0))) {
            await spendAttempt();
            await notify("PURSUITS.ObstacleNotFound");
            return;
        }
    }

    const result = await openObstacleDialog({ isDropped: true });
    const deploy = result && await actor.setupSkill("Athletics", { appendTitle: " - Deploy an obstacle", skipTargets: true, fields: { difficulty: "challenging" } });
    if (!mayAct()) return;
    if (!deploy) {
        if (source === "search") await spendAttempt();
        return;
    }
    await deploy.roll();
    turnMessageIds.push(deploy.context.messageId);
    if (!isSuccess(Number(deploy.result?.SL ?? 0))) {
        await notify("PURSUITS.ObstacleDeployFailed");
        await _skipTurn(message, actor, tokenUuid, { turnMessageIds });
        return;
    }
    const { data, participant } = read();
    const obstacle = createObstacleRecord(result.obstacleEntry, participant.position ?? 0, [...data.quarry, ...(data.pursuers ?? [])]);
    await spendAttempt({ obstacles: [...(data.obstacles ?? []), obstacle] });
}

async function _onRollPerception(message, ev, target) {
    const { actorUuid, tokenUuid } = target.dataset;
    const actor = actorUuid ? await fromUuid(actorUuid) : null;
    if (!actor) return;
    if (!game.user.isGM && !actor.isOwner) {
        ui.notifications.warn(game.i18n.localize("PURSUITS.NotYourTurn"));
        return;
    }

    const liveData  = game.messages.get(message.id)?.flags?.["wfrp4e-pursuits"] ?? {};
    const obstacles = structuredClone(liveData.obstacles ?? []);
    const obs = obstacles.find(o =>
        !o.perceivedBy.includes(tokenUuid)
        && !o.navigatedBy.includes(tokenUuid)
        && !(o.perceptionTests ?? []).some(t => t.tokenUuid === tokenUuid)
    );
    if (!obs) return;

    const difficulty = obs.perceptionDifficulty ?? "average";
    const test = await actor.setupSkill("Perception", { appendTitle: " - Obstacle detection", skipTargets: true, fields: { difficulty } });
    if (!test) return;
    await test.roll();

    const sl        = Number(test.result?.SL ?? 0);
    const passed    = isSuccess(sl);
    const messageId = test.context?.messageId;

    if (passed) obs.perceivedBy = [...obs.perceivedBy, tokenUuid];
    obs.perceptionTests = [
        ...(obs.perceptionTests ?? []).filter(t => t.tokenUuid !== tokenUuid),
        { tokenUuid, messageIds: [messageId].filter(Boolean), perceived: passed },
    ];

    const freshData      = game.messages.get(message.id)?.flags?.["wfrp4e-pursuits"] ?? {};
    const freshObstacles = (freshData.obstacles ?? []).map(o => o.id === obs.id ? obs : o);
    const content        = await renderComplexRoundContent({
        pursuitType:    freshData.pursuitType,
        distance:       freshData.distance,
        escapeDistance: freshData.escapeDistance,
        quarry:         freshData.quarry   ?? [],
        pursuers:       freshData.pursuers ?? [],
        roundLog:       freshData.roundLog ?? [],
        ignoredPairs:   freshData.ignoredPairs  ?? [],
        caughtPending:  freshData.caughtPending ?? [],
        obstacles:      freshObstacles,
    });
    await updateMessage(message.id, { content, "flags.wfrp4e-pursuits.obstacles": freshObstacles });
}

// ─────────────────────────────────────────────────────────────────────────────
// Reroll dispatch
// ─────────────────────────────────────────────────────────────────────────────

export async function dispatchReroll(payload) {
    if (payload.isPerceptionReroll) {
        const message = game.messages.get(payload.pursuitMsgId);
        if (!message) return;
        const liveData = message.flags?.["wfrp4e-pursuits"] ?? {};
        if (liveData.state !== "active" || liveData.pursuitType !== "complex") return;
        await handlePerceptionReroll(
            message, liveData,
            payload.entryTokenUuid, payload.obstacleId,
            payload.newMessageId, payload.passed,
        );
    } else if (payload.pursuitType === "complex") {
        const message = game.messages.get(payload.pursuitMsgId);
        if (!message) return;
        const liveData = message.flags?.["wfrp4e-pursuits"] ?? {};
        if (liveData.state !== "active" || liveData.pursuitType !== "complex") return;
        await applyComplexAction(message, liveData, payload.entryTokenUuid, {
            sl:        payload.newSl,
            messageId: payload.newMessageId,
            isReroll:  true,
            isSkip:    false,
        });
    } else if (payload.pursuitType === "simple") {
        await applySimpleReroll(payload);
    }
}

export async function onTestRolled(test) {
    // Fortune for +1 SL and GM edits change the test's message in place. A reroll, such as with
    // Fortune or a Dark Deal, posts a new one.
    const { messageId: editedMessageId, reroll, previousMessage } = test.context ?? {};
    const previousMessageId = editedMessageId || (reroll ? previousMessage : null);
    if (!previousMessageId) return;

    for (const message of game.messages) {
        const data = message.flags?.["wfrp4e-pursuits"];
        if (data?.state !== "active") continue;
        const pursuitType = data.pursuitType;

        let entryTokenUuid     = null;
        let isPerceptionReroll = false;
        let perceptionObsId    = null;

        if (pursuitType === "complex") {
            const allParticipants = [...(data.quarry ?? []), ...(data.pursuers ?? [])];
            const participant = allParticipants.find(p =>
                (p.lastActionMessageIds ?? []).includes(previousMessageId)
            );
            if (participant) {
                entryTokenUuid = participant.tokenUuid;
            } else {
                outer: for (const obs of (data.obstacles ?? [])) {
                    for (const testData of (obs.perceptionTests ?? [])) {
                        if ((testData.messageIds ?? []).includes(previousMessageId)) {
                            entryTokenUuid     = testData.tokenUuid;
                            isPerceptionReroll = true;
                            perceptionObsId    = obs.id;
                            break outer;
                        }
                    }
                }
            }
            if (!entryTokenUuid) continue;
        } else if (pursuitType === "simple") {
            const slResults = Array.isArray(data.slResults) ? data.slResults : [];
            const entry     = slResults.find(r => (r.messageIds ?? []).includes(previousMessageId));
            if (!entry) continue;
            entryTokenUuid = entry.tokenUuid;
        } else {
            continue;
        }

        const pursuitMsgId = message.id;
        const newSl        = Number(test.result?.SL ?? 0);

        const report = async newMessageId => {
            const payload = isPerceptionReroll
                ? { isPerceptionReroll: true, pursuitMsgId, entryTokenUuid, obstacleId: perceptionObsId, newSl, passed: isSuccess(newSl), newMessageId }
                : { pursuitType, pursuitMsgId, entryTokenUuid, newSl, newMessageId };
            if (game.user.isGM) {
                await dispatchReroll(payload);
            } else {
                game.socket.emit(REROLL_SOCKET, { action: "reroll", ...payload });
            }
        };
        if (editedMessageId) {
            await report(null);
            return;
        }
        const captureId = Hooks.on("createChatMessage", async (newMsg) => {
            // Other tests may be posted in the meantime, by others or for a Dark Deal's Corruption.
            if (newMsg.type !== "test" || newMsg.system.test?.context.previousMessage !== previousMessageId) return;
            Hooks.off("createChatMessage", captureId);
            await report(newMsg.id);
        });
        return;
    }
}
