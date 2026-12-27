import { DSNPatcher } from "./src/DSNPatcher.js";
import { DiceInteractionManager } from "./src/DiceInteractionManager.js";
import { RECORDING_OPTION } from "./src/RecordedThrows.js";
import { ReplayManager } from "./src/ReplayManager.js";
import { checkDsnConflicts } from "./src/DsnConflictCheck.js";

console.log("%cNatural Roll %c| Script file parsed and running!", "color: #00ffaa; font-weight: bold; background: #222; padding: 2px 4px; border-radius: 3px;", "color: inherit;");

Hooks.once('init', () => {
    console.log("Natural Roll | Hooks.once('init') callback running.");
    game.settings.register("natural-roll", "enableTimeout", {
        name: "NATURAL_ROLL.Settings.EnableTimeout.Name",
        hint: "NATURAL_ROLL.Settings.EnableTimeout.Hint",
        scope: "world",
        config: true,
        restricted: true,
        requiresReload: false,
        type: Boolean,
        default: true
    });

    game.settings.register("natural-roll", "timeoutDuration", {
        name: "NATURAL_ROLL.Settings.TimeoutDuration.Name",
        hint: "NATURAL_ROLL.Settings.TimeoutDuration.Hint",
        scope: "world",
        config: true,
        restricted: true,
        requiresReload: false,
        type: Number,
        default: 15,
        range: {
            min: 3,
            max: 60,
            step: 1
        }
    });

    game.settings.register("natural-roll", "grabRadius", {
        name: "NATURAL_ROLL.Settings.GrabRadius.Name",
        hint: "NATURAL_ROLL.Settings.GrabRadius.Hint",
        scope: "world",
        config: true,
        restricted: true,
        requiresReload: false,
        type: Number,
        default: 80,
        range: {
            min: 20,
            max: 200,
            step: 5
        }
    });

    game.settings.register("natural-roll", "enabled", {
        name: "NATURAL_ROLL.Settings.Enabled.Name",
        hint: "NATURAL_ROLL.Settings.Enabled.Hint",
        scope: "client",
        config: true,
        requiresReload: false,
        type: Boolean,
        default: true
    });

    game.settings.register("natural-roll", "flickMultiplier", {
        name: "NATURAL_ROLL.Settings.FlickMultiplier.Name",
        hint: "NATURAL_ROLL.Settings.FlickMultiplier.Hint",
        scope: "client",
        config: true,
        requiresReload: false,
        type: Number,
        default: 1.0,
        range: {
            min: 0.1,
            max: 5.0,
            step: 0.1
        }
    });

    game.settings.register("natural-roll", "spawnAtCursor", {
        name: "NATURAL_ROLL.Settings.SpawnAtCursor.Name",
        hint: "NATURAL_ROLL.Settings.SpawnAtCursor.Hint",
        scope: "client",
        config: true,
        requiresReload: false,
        type: Boolean,
        default: false
    });

    game.settings.register("natural-roll", "enableRattleSfx", {
        name: "NATURAL_ROLL.Settings.EnableRattleSfx.Name",
        hint: "NATURAL_ROLL.Settings.EnableRattleSfx.Hint",
        scope: "client",
        config: true,
        requiresReload: false,
        type: Boolean,
        default: true
    });

    game.settings.register("natural-roll", "diceSpread", {
        name: "NATURAL_ROLL.Settings.DiceSpread.Name",
        hint: "NATURAL_ROLL.Settings.DiceSpread.Hint",
        scope: "client",
        config: true,
        requiresReload: false,
        type: Number,
        default: 0.06,
        range: {
            min: 0.04,
            max: 0.12,
            step: 0.01
        }
    });

    game.settings.register("natural-roll", "enableReplay", {
        name: "NATURAL_ROLL.Settings.EnableReplay.Name",
        hint: "NATURAL_ROLL.Settings.EnableReplay.Hint",
        scope: "client",
        config: true,
        requiresReload: false,
        type: Boolean,
        default: true
    });

    game.settings.register("natural-roll", "enableMagicalEffects", {
        name: "NATURAL_ROLL.Settings.EnableMagicalEffects.Name",
        hint: "NATURAL_ROLL.Settings.EnableMagicalEffects.Hint",
        scope: "client",
        config: true,
        requiresReload: false,
        type: Boolean,
        default: true
    });

    game.settings.register("natural-roll", "magicalEffectStyle", {
        name: "NATURAL_ROLL.Settings.MagicalEffectStyle.Name",
        hint: "NATURAL_ROLL.Settings.MagicalEffectStyle.Hint",
        scope: "client",
        config: true,
        requiresReload: false,
        type: String,
        choices: {
            "smoke": "NATURAL_ROLL.Settings.MagicalEffectStyle.Choices.Smoke",
            "lightning": "NATURAL_ROLL.Settings.MagicalEffectStyle.Choices.Lightning",
            "portal": "NATURAL_ROLL.Settings.MagicalEffectStyle.Choices.Portal"
        },
        default: "smoke"
    });

    DSNPatcher.init();

    game.modules.get("natural-roll").api = {
        /**
         * Mark a roll as already thrown elsewhere (e.g. on a companion device), so Natural Roll
         * evaluates it without holding the dice on the canvas or playing its own 3D throw.
         * Call this before the roll is evaluated. The mark is kept in the roll's options, so it survives
         * copies of the roll (e.g. midi-qol showing Dice So Nice for its own copy).
         */
        skipManualRoll(roll) {
            roll._naturalRollIntercepted = true;
            roll.options = roll.options || {};
            roll.options.naturalRollSkip = true;
        },

        /**
         * Attach a throw recorded elsewhere to a dice term, so every client plays exactly that throw when
         * Dice So Nice shows the roll (see src/RecordedThrows.js for the recording format). The recording
         * is kept in the term's options, so it travels with the roll into its chat message.
         */
        recordThrow(term, recording) {
            term.options = term.options || {};
            term.options[RECORDING_OPTION] = recording;
        },

        /**
         * Stop (or resume) playing other players' throws on this screen, whatever Enable Replay says, e.g. while a
         * companion page covers it and plays them itself. Not saved: it lasts until the page reloads.
         */
        suppressReplays(suppressed) {
            ReplayManager.suppressed = !!suppressed;
        }
    };
});

const initReady = () => {
    console.log("Natural Roll | Hooks.once('ready') callback running.");
    if (!game.modules.get("dice-so-nice")?.active) {
        ui.notifications.warn(game.i18n.localize("NATURAL_ROLL.Warnings.DsnRequired"));
    }

    try {
        checkDsnConflicts();
    } catch (e) {
        console.error("Natural Roll | Failed to check Dice So Nice settings:", e);
    }

    if (!game.user?.isGM) {
        const gmSettings = ["enableTimeout", "timeoutDuration", "grabRadius"];
        for (const settingName of gmSettings) {
            const setting = game.settings.settings.get(`natural-roll.${settingName}`);
            if (setting) {
                setting.config = false;
            }
        }
    }

    game.socket.on("module.natural-roll", (data) => {
        console.log("Natural Roll | Received socket event module.natural-roll:", data);
        const payload = data?.payload || data;
        const authorizedUsers = data?.authorizedUsers || payload?.authorizedUsers;
        if (authorizedUsers && !authorizedUsers.includes(game.user.id)) {
            console.log("Natural Roll | Bypassing socket event: Current user is not authorized to see this roll.");
            return;
        }
        if (data?.type === "grab" || payload?.type === "grab") {
            DiceInteractionManager.handleGrab(payload);
        } else {
            DiceInteractionManager.handleReplay(payload);
        }
    });
};

if (game.ready) {
    initReady();
} else {
    Hooks.once('ready', initReady);
}

Hooks.once("diceSoNiceReady", (dice3d) => {
    console.log("%cNatural Roll %c| diceSoNiceReady fired globally at top-level!", "color: #00ffaa; font-weight: bold; background: #222; padding: 2px 4px; border-radius: 3px;", "color: inherit;", dice3d);
});

