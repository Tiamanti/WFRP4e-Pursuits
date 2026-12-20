import { renderComplexRoundContent } from "./pursuit-complex-render.mjs";
import { rollDice } from "./falls.mjs";
import { isSuccess, updateMessage } from "./pursuit-shared.mjs";

/**
 * @param {object} entry         - from OBSTACLE_TABLE or the obstacle dialog
 * @param {number} position
 * @param {object[]} participants - everyone in the pursuit
 * @param {string[]} [navigatedBy] - token UUIDs of those who are past it; by default, those at or beyond its position
 */
export function createObstacleRecord(entry, position, participants, navigatedBy) {
    const past = navigatedBy ?? participants.filter(p => (p.position ?? 0) >= position).map(p => p.tokenUuid);
    return {
        id:                            foundry.utils.randomID(),
        name:                          entry.name,
        position,
        perceivedText:                 entry.perceivedText,
        isAutoPerceived:               entry.isAutoPerceived,
        perceptionDifficulty:          entry.perceptionDifficulty,
        testToNavigate:                entry.testToNavigate,
        testToNavigateUnperceived:     entry.testToNavigateUnperceived,
        navigateSkill:                 entry.navigateSkill,
        navigateDifficulty:            entry.navigateDifficulty,
        navigateSkillUnperceived:      entry.navigateSkillUnperceived ?? null,
        navigateDifficultyUnperceived: entry.navigateDifficultyUnperceived,
        consequencesText:              entry.consequencesText,
        blocksProgress:                entry.blocksProgress,
        perceivedBy:                   entry.isAutoPerceived ? participants.map(p => p.tokenUuid).filter(uuid => !past.includes(uuid)) : [],
        navigatedBy:                   past,
        perceptionTests:               [],
    };
}

const QUICKSAND_ROUNDS = 6;

/**
 * Quicksand grows stronger every round someone fails to escape it. After the sixth they need a
 * Cool Test to stop struggling, or risk drowning.
 * @returns {Promise<object>} participant fields to change
 */
export async function sinkDeeper(actor, participant) {
    if (participant?.quicksandRounds == null || participant.quicksandRounds >= QUICKSAND_ROUNDS) return {};
    const quicksandRounds = participant.quicksandRounds + 1;
    if (quicksandRounds < QUICKSAND_ROUNDS) {
        return { quicksandRounds, entangledThreshold: participant.entangledThreshold + await rollDice("1d10") };
    }
    const test = await actor.setupSkill("Cool", { appendTitle: " - Quicksand", skipTargets: true, fields: { difficulty: "challenging" } });
    await test?.roll();
    if (!test || !isSuccess(Number(test.result?.SL ?? 0))) {
        const text = game.i18n.format("PURSUITS.QuicksandDrowning", { name: `<strong>${participant.name}</strong>` });
        await ChatMessage.create({ content: `<div class="pursuit-card pursuit-notification"><p>${text}</p></div>` });
    }
    return { quicksandRounds };
}

// ─────────────────────────────────────────────────────────────────────────────
// Obstacles
// ─────────────────────────────────────────────────────────────────────────────

export async function handlePerceptionReroll(message, liveData, tokenUuid, obstacleId, newMessageId, passed) {
    const obstacles = structuredClone(liveData.obstacles ?? []);
    const obs = obstacles.find(o => o.id === obstacleId);
    if (!obs) return;

    const testData = (obs.perceptionTests ?? []).find(t => t.tokenUuid === tokenUuid);
    if (testData) {
        testData.perceived = passed;
        if (newMessageId) testData.messageIds = [...testData.messageIds, newMessageId];
    }

    if (passed && !obs.perceivedBy.includes(tokenUuid)) {
        obs.perceivedBy = [...obs.perceivedBy, tokenUuid];
    } else if (!passed) {
        obs.perceivedBy = obs.perceivedBy.filter(uuid => uuid !== tokenUuid);
    }

    const content = await renderComplexRoundContent({
        pursuitType:    liveData.pursuitType,
        distance:       liveData.distance ?? 0,
        escapeDistance: liveData.escapeDistance ?? 7,
        quarry:         liveData.quarry ?? [],
        pursuers:       liveData.pursuers ?? [],
        roundLog:       liveData.roundLog ?? [],
        pursuitSkill:   liveData.pursuitSkill ?? "Athletics",
        ignoredPairs:   liveData.ignoredPairs ?? [],
        caughtPending:  liveData.caughtPending ?? [],
        obstacles,
    });
    await updateMessage(message.id, {
        content,
        "flags.wfrp4e-pursuits.obstacles": obstacles,
    });
}
