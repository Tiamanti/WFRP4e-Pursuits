/** @returns {Promise<number>} total of the rolled formula */
export async function rollDice(formula) {
    return (await new Roll(formula).evaluate()).total;
}

export async function applyFallDamage(uuid, yards, name) {
    const actor = await fromUuid(uuid);
    if (!actor) return;
    const d10 = await rollDice("1d10");
    const rawDamage = d10 + yards * 3;
    const tb = actor.system?.characteristics?.t?.bonus ?? 0;
    const finalDamage = Math.max(0, rawDamage - tb);
    await actor.applyBasicDamage(rawDamage, {
        damageType: game.wfrp4e.config.DAMAGE_TYPE.IGNORE_AP,
        minimumOne: false,
        suppressMsg: true,
    });
    if (finalDamage > tb) await actor.addCondition("prone");
    await ChatMessage.create({
        content: `<div class="pursuit-card pursuit-notification"><p><strong>${name}</strong> falls ${yards} yard(s)! Suffers ${finalDamage} Wounds (d10 ${d10} + ${yards * 3} − TB ${tb}).</p></div>`,
    });
}

const MOUNT_FALL_YARDS = 2;

/**
 * Tell the GM that a rider fell off. The damage waits for a click, as the rider may still reroll.
 * @returns {Promise<string|null>} id of the message
 */
export async function postMountFall(actorUuid, name) {
    const text    = game.i18n.format("PURSUITS.FallsFromMount", { name: `<strong>${name}</strong>`, yards: MOUNT_FALL_YARDS });
    const button  = `<button type="button" class="gm-only" data-action="applyFall">${game.i18n.localize("PURSUITS.ApplyFallDamage")}</button>`;
    const message = await ChatMessage.create({
        content: `<div class="pursuit-card pursuit-notification"><p>${text}</p>${button}</div>`,
        flags:   { "wfrp4e-pursuits": { type: "fall", actorUuid, name } },
    });
    return message?.id ?? null;
}

export async function onApplyFall(message) {
    if (!game.user.isGM) return;
    const { actorUuid, name } = message.flags["wfrp4e-pursuits"];
    await message.delete();
    await applyFallDamage(actorUuid, MOUNT_FALL_YARDS, name);
}
