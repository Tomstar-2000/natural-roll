import { log } from "./utils.js";

// Dice So Nice 7 features that also take over how a roll is thrown, which double up with Natural Roll:
// - Interactive dice throws: the chat message waits for the player to throw table dice, after Natural Roll has
//   already taken the result from their throw.
// - Physics results: dice set to the "Dice So Nice" fulfillment method get their result from a hidden physics roll,
//   which Natural Roll then replaces with the player's throw.
// Older Dice So Nice versions register none of these settings, so the check finds nothing there.

const DSN_ID = "dice-so-nice";
const DSN_FULFILLMENT_METHOD = "dice-so-nice";

function dsnSetting(key) {
    if (!game.settings?.settings?.has(`${DSN_ID}.${key}`)) return undefined;
    try {
        return game.settings.get(DSN_ID, key);
    } catch (e) {
        return undefined;
    }
}

// Dice So Nice only runs interactive throws when grabbing, persistent dice and waiting chat messages are all on.
function interactiveThrowsAvailable() {
    return !!dsnSetting("allowInteractivity")
        && !!dsnSetting("persistentDice")
        && !dsnSetting("immediatelyDisplayChatMessages");
}

/**
 * How Dice So Nice's interactive throws stand in this world, or null when they cannot happen:
 * "on" when they are on by default, "allowed" when users or game systems can turn them on.
 */
export function interactiveThrowsWorldState() {
    const mode = dsnSetting("interactiveThrows");
    if (mode === undefined || String(mode) === "0") return null;
    if (!interactiveThrowsAvailable()) return null;
    return String(mode) === "2" ? "on" : "allowed";
}

/** Whether this user's own Dice So Nice settings make every roll wait for an interactive throw. */
export function interactiveThrowsOnForUser(user = game.user) {
    const worldState = interactiveThrowsWorldState();
    if (!worldState) return false;
    const userChoice = user?.getFlag?.(DSN_ID, "settings")?.interactiveThrowsUser ?? "default";
    return userChoice === "on" || (userChoice === "default" && worldState === "on");
}

/** The dice this user's Foundry dice configuration hands to Dice So Nice's physics results, e.g. ["d20"]. */
export function physicsResultsDice() {
    if (!dsnSetting("physicsResults")) return [];
    const key = foundry.dice?.Roll?.DICE_CONFIGURATION_SETTING ?? "diceConfiguration";
    let config;
    try {
        config = game.settings.get("core", key);
    } catch (e) {
        return [];
    }
    return Object.entries(config || {})
        .filter(([, method]) => method === DSN_FULFILLMENT_METHOD)
        .map(([denomination]) => denomination);
}

function warn(key, data) {
    const message = data ? game.i18n.format(key, data) : game.i18n.localize(key);
    log(message);
    ui.notifications?.warn(message, { permanent: true });
}

export function checkDsnConflicts() {
    if (!game.modules.get(DSN_ID)?.active) return;

    if (game.user?.isGM) {
        const worldState = interactiveThrowsWorldState();
        if (worldState) {
            warn(worldState === "on"
                ? "NATURAL_ROLL.Warnings.DsnInteractiveThrowsOn"
                : "NATURAL_ROLL.Warnings.DsnInteractiveThrowsAllowed");
        }
    } else if (interactiveThrowsOnForUser()) {
        warn("NATURAL_ROLL.Warnings.DsnInteractiveThrowsUser");
    }

    const physicsDice = physicsResultsDice();
    if (physicsDice.length > 0) {
        // Foundry's "default" entry covers every die without a method of its own; name it last.
        const named = physicsDice.filter(d => d !== "default");
        if (physicsDice.includes("default")) named.push(game.i18n.localize("NATURAL_ROLL.Warnings.DsnPhysicsResultsOtherDice"));
        warn("NATURAL_ROLL.Warnings.DsnPhysicsResults", { dice: named.join(", ") });
    }
}
