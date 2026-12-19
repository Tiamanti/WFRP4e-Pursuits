export const REROLL_SOCKET = "module.wfrp4e-pursuits";

export async function updateMessage(id, updateData) {
    if (game.user.isGM) {
        await game.messages.get(id)?.update(updateData);
    } else {
        await warhammer.apps.SocketHandlers.call("updateMessage", { id, updateData }, "GM");
    }
}

export function deleteMessages(ids) {
    if (!ids?.length) return;
    if (game.user.isGM) {
        for (const id of ids) game.messages.get(id)?.delete();
    } else {
        game.socket.emit(REROLL_SOCKET, { action: "deleteMessages", ids });
    }
}

/** A failed test can have SL "-0", and -0 >= 0 is true in JS. */
export function isSuccess(sl) {
    return sl > 0 || Object.is(sl, 0);
}

/**
 * Pursuit skills are plain "Ride" or "Drive", while characters have specialisations such as "Ride (Horse)".
 * @returns {string} name of the actor's best matching skill
 */
export function findSkillName(actor, skill) {
    const matches = (actor.itemTypes?.skill ?? []).filter(i => i.name === skill || i.name.startsWith(`${skill} (`));
    const total   = i => i.system.total.value;
    return matches.reduce((best, i) => !best || total(i) > total(best) ? i : best, null)?.name ?? skill;
}

/** @returns {Actor|null} the actor this one is riding */
export function getMount(actor) {
    if (!actor?.system?.isMounted) return null;
    const mount = actor.system.mount;
    return mount?.hasCondition ? mount : null;
}

/** Who has the condition: the participant's actor and, when they ride, their mount. */
export function conditionHolders(actor, participant, condition) {
    const mount = participant?.skill === "Ride" ? getMount(actor) : null;
    return [actor, mount].filter(a => a?.hasCondition?.(condition));
}

export const CONDITION_QUERY = "wfrp4e-pursuits.setCondition";

/** Add or remove a condition. Players rarely own their mount, so the GM does it for them. */
export async function setCondition(actor, condition, active) {
    if (actor.isOwner) {
        await (active ? actor.addCondition(condition) : actor.removeCondition(condition));
        return;
    }
    await game.users.activeGM?.query(CONDITION_QUERY, { actorUuid: actor.uuid, condition, active });
}

export async function onConditionQuery({ actorUuid, condition, active }) {
    if (!["prone", "entangled"].includes(condition)) return;
    const actor = await fromUuid(actorUuid);
    if (actor) await setCondition(actor, condition, active);
}

export function _getSelectedTokens() {
    const controlled = canvas.tokens.controlled;
    const targeted   = Array.from(game.user.targets).filter(t => !controlled.includes(t));
    return [...controlled, ...targeted];
}

export function _tokensToParticipants(tokens) {
    return tokens.map(t => {
        const actor = t.actor;
        const moveRating = getMount(actor)?.system?.details?.move?.value ?? null;
        return {
            name:                 t.document.name,
            tokenUuid:            t.document.uuid,
            actorUuid:            actor?.uuid ?? "",
            move:                 actor?.system?.details?.move?.value ?? 4,
            skill:                moveRating === null ? "Athletics" : "Ride",
            moveRating,
            actionsTaken:         0,
            lastSl:               null,
            lastActionType:       null,
            lastActionMessageIds: [],
            pronedThisAction:     false,
        };
    });
}

/**
 * Merge incoming tokens onto an existing list, dedup by tokenUuid, and stamp
 * monotonic `joinOrder` on newly-added participants. Existing participants
 * keep their joinOrder so initiative ties are stable across re-renders.
 */
export function _mergeParticipants(existing, incoming) {
    const existingUuids = new Set(existing.map(p => p.tokenUuid));
    let nextJoinOrder = Math.max(0, ...existing.map(p => p.joinOrder ?? 0)) + 1;
    const stampedIncoming = incoming
        .filter(p => !existingUuids.has(p.tokenUuid))
        .map(p => ({ ...p, joinOrder: nextJoinOrder++ }));
    return [...existing, ...stampedIncoming];
}

export function _readParticipantOverrides(card) {
    const overrides = {};
    for (const li of card?.querySelectorAll(".participant[data-uuid]") ?? []) {
        const uuid       = li.dataset.uuid;
        const skill      = li.querySelector(".participant-skill-select")?.value ?? "Athletics";
        const ratingVal  = li.querySelector(".participant-move-rating")?.value;
        const moveRating = ratingVal ? (parseInt(ratingVal) || null) : null;
        overrides[uuid]  = { skill, moveRating };
    }
    return overrides;
}
