export function getCanvasElement(canvas) {
    if (!canvas) return null;
    if (canvas.jquery && typeof canvas.get === "function") {
        return canvas.get(0);
    }
    if (canvas[0] instanceof HTMLElement) {
        return canvas[0];
    }
    if (canvas instanceof HTMLElement) {
        return canvas;
    }
    return canvas;
}

export function getThrowEngine(engine) {
    if (!engine) return game.dice3d?.box?.throwEngine || game.dice3d?.box || null;
    return engine.throwEngine || game.dice3d?.box?.throwEngine || engine;
}

export function setEngineRolling(engine, value) {
    if (!engine) return;
    try { engine.rolling = value; } catch (e) {}
    if (engine.throwEngine) {
        try { engine.throwEngine.rolling = value; } catch (e) {}
    }
}

export function setEngineRunning(engine, value) {
    if (!engine) return;
    try { engine.running = value; } catch (e) {}
    if (engine.throwEngine) {
        try { engine.throwEngine.running = value; } catch (e) {}
    }
}

// Dice So Nice 7 changed getVectors(notation, vector, boost, dist) to getVectors(notation, launch), where launch is
// { from, direction, strength }. This argument satisfies both: older versions read x/y, 7+ reads from/direction/strength.
// The vectors it yields are overwritten before the dice are held, so only their validity matters.
const NEUTRAL_THROW_ARG = Object.freeze({
    x: 0,
    y: 0,
    from: null,
    direction: Object.freeze({ x: 0, y: 1 }),
    strength: 1
});

export function computeThrowVectors(throwEngine, notation) {
    throwEngine.getVectors(notation, NEUTRAL_THROW_ARG, 0, 1);
}

// Collision data from the physics worker's simulateThrow, in whichever format this Dice So Nice speaks:
// 7+ returns `hits`, a list of { step, kind, strength, position, sound: { source, sounds, strength } };
// older versions return `detectedCollides`, an array indexed by step of [source, type, material, strength].
export function getCollisionData(simResult) {
    return simResult?.hits ?? simResult?.detectedCollides;
}

function isHitEventList(collisions) {
    return Array.isArray(collisions) && collisions.some(c => c && typeof c === "object" && !Array.isArray(c) && "step" in c);
}

// Converts collision data from either format to Dice So Nice 7's hit events. A replay drops each hit's
// contact point and dice ids, which name the thrower's bodies and meshes, so the hits only make sound here.
export function toHitEvents(collisions) {
    if (!collisions) return [];
    if (isHitEventList(collisions)) {
        return collisions
            .filter(hit => hit?.sound)
            .map(hit => ({ step: hit.step, kind: hit.kind, strength: hit.strength, position: null, sound: { ...hit.sound, position: null } }));
    }
    const hits = [];
    collisions.forEach((entry, step) => {
        if (!Array.isArray(entry)) return;
        const [source, , material, strength] = entry;
        const kind = source === "dice" ? "dice" : "table";
        hits.push({ step, kind, strength, position: null, sound: { source: kind, sounds: kind === "dice" ? material : null, strength } });
    });
    return hits;
}

// Turns the worker's collision data into the engine's per-step sound table, as Dice So Nice's own play() does.
export function generateCollisionSounds(throwEngine, simResult) {
    const collisions = getCollisionData(simResult);
    const soundManager = throwEngine?.soundManager;
    if (!soundManager?.generateCollisionSounds) return collisions;
    return soundManager.generateCollisionSounds(collisions ?? []);
}

// Dice So Nice 7's play() resets per-throw playback state that its loop reads; a Natural Roll throw skips play(),
// so reset it here, or a previous throw's hits and deadline would carry over. Older versions have none of it.
export function resetThrowPlaybackState(throwEngine) {
    if (!throwEngine) return;
    if ("replayHits" in throwEngine) throwEngine.replayHits = [];
    if ("hitCursor" in throwEngine) throwEngine.hitCursor = 0;
    if ("meshById" in throwEngine) throwEngine.meshById = null;
    if ("playbackStaleAt" in throwEngine) throwEngine.playbackStaleAt = Infinity;
    if ("throwDice" in throwEngine) {
        throwEngine.throwDice = new Set(throwEngine.diceList || []);
        const peersOf = throwEngine.constructor?.peersOf;
        if ("peers" in throwEngine && typeof peersOf === "function") {
            try { throwEngine.peers = peersOf.call(throwEngine.constructor, throwEngine.throwDice); } catch (e) {}
        }
    }
}

const DEFAULT_ITERATIONS = 150;

export const LANDING_GRACE_MS = 1500;

export function getPlaybackDurationMs(engine, iterations) {
    const throwEngine = getThrowEngine(engine);
    let stepInterval = 1000 / 60;
    const fr = throwEngine?.framerate;
    if (fr) {
        if (fr > 50) {
            stepInterval = 1000 / fr;
        } else if (fr < 0.1) {
            stepInterval = fr * 1000;
        } else {
            stepInterval = fr;
        }
    }
    const speed = Number(throwEngine?.speed || game.dice3d?.box?.speed) || 1;
    return ((iterations || DEFAULT_ITERATIONS) * stepInterval) / speed;
}

export function getDiceCanvasRect() {
    const dsnCanvas = getCanvasElement(game.dice3d?.canvas);
    const rect = dsnCanvas?.getBoundingClientRect?.();
    return {
        left: rect?.left || 0,
        top: rect?.top || 0,
        width: rect?.width || window.innerWidth,
        height: rect?.height || window.innerHeight
    };
}

export function getDieScreenFraction(dicemesh) {
    const camera = (game.dice3d?.box?.diceScene || game.dice3d?.box)?.camera;
    if (!dicemesh || !camera) return null;

    const parent = dicemesh.parent;
    const holder = parent && !parent.isScene && parent.type !== "Scene" ? parent : dicemesh;
    if (!holder.position?.clone) return null;

    const worldPos = holder.position.clone();
    if (typeof holder.getWorldPosition === "function") {
        holder.getWorldPosition(worldPos);
    }
    worldPos.project(camera);

    const x = (worldPos.x + 1) / 2;
    const y = (-worldPos.y + 1) / 2;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    return { x, y };
}

export function screenFractionToClient(fraction) {
    const rect = getDiceCanvasRect();
    return {
        x: rect.left + fraction.x * rect.width,
        y: rect.top + fraction.y * rect.height
    };
}

export function renderDSNScene(engine) {
    const throwEngine = getThrowEngine(engine);

    const diceScene = throwEngine?.diceScene || game.dice3d?.box?.diceScene;
    const scene3D = diceScene?.scene || throwEngine?.scene || game.dice3d?.box?.scene;
    if (scene3D) {
        try { scene3D.updateMatrixWorld(true); } catch (e) {}
    }
    (game.dice3d?.box?.renderScene || throwEngine?.diceScene?.renderScene)?.call(game.dice3d?.box || throwEngine?.diceScene);
}

export function disposeObject3D(obj) {
    if (!obj) return;
    try {
        if (typeof obj.traverse === "function") {
            obj.traverse(child => {
                if (child.geometry && typeof child.geometry.dispose === "function") {
                    try { child.geometry.dispose(); } catch (e) {}
                }
                if (child.material) {
                    const materials = Array.isArray(child.material) ? child.material : [child.material];
                    for (const mat of materials) {
                        if (!mat) continue;
                        if (typeof mat.dispose === "function") {
                            try { mat.dispose(); } catch (e) {}
                        }
                    }
                }
            });
        }
    } catch (e) {}
}

export function stopDSNTicker() {
    if (game.dice3d?.box) {
        const box = game.dice3d.box;
        if (typeof box.removeTicker === "function") {
            try { box.removeTicker(box.animateThrow); } catch(e) {}
            if (box._originalAnimateThrow) {
                try { box.removeTicker(box._originalAnimateThrow); } catch(e) {}
            }
        } else {
            try { canvas.app?.ticker?.remove(box.animateThrow, box); } catch(e) {}
            if (box._originalAnimateThrow) {
                try { canvas.app?.ticker?.remove(box._originalAnimateThrow, box); } catch(e) {}
            }
        }
    }
}
