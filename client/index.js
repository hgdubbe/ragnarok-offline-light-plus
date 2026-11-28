import { createLighting } from './shadows.js';

const EFFECT_EVENT = 'ragnarok-living-light:skill-effect';
const FIRE = new Set([10, 17, 18, 19, 80, 81, 82, 83]);
const ICE = new Set([14, 15, 86, 87, 88, 89]);
const ELECTRIC = new Set([20, 21, 84, 85]);

const strength = (options, key, fallback) => {
    const value = Number(options?.[key] ?? fallback);
    return Number.isFinite(value) ? Math.min(1, Math.max(0, value / 100)) : fallback / 100;
};

export function worldPosition(position, lift = 0) {
    if (!position || position.length < 3 || !Array.from(position).slice(0, 3).every(Number.isFinite)) return null;
    const [x, z, height] = position;
    return [x + .5, -height - lift, z + .5];
}

export function skillLight(skill, age) {
    if (!Number.isInteger(skill) || skill <= 0 || age < 0) return null;
    if (ELECTRIC.has(skill)) {
        if (age >= 600) return null;
        const primary = Math.exp(-age / 52);
        const echo = .75 * Math.exp(-(((age - 155) / 28) ** 2));
        const afterglow = .42 * Math.exp(-age / 215);
        return { color: [.48, .73, 1], radius: 15, power: 4.2 * primary + echo + afterglow };
    }
    if (age >= 480) return null;
    const color = FIRE.has(skill) ? [1, .43, .13] : ICE.has(skill) ? [.32, .73, 1] : [.93, .79, .57];
    return { color, radius: FIRE.has(skill) || ICE.has(skill) ? 10 : 7, power: 1.5 * (1 - age / 480) ** 2 };
}

export function sunlightAt(direction, hour) {
    if (!direction?.every(Number.isFinite) || Math.hypot(...direction) < .001) return null;
    const phase = (hour - 12) * Math.PI / 12;
    const day = Math.cos(phase) >= 0;
    const sweep = Math.sin(phase) * Math.PI / 2.8 + (day ? 0 : Math.PI);
    const azimuth = Math.atan2(direction[2], direction[0]) + sweep;
    const noon = Math.max(.18, Math.min(1.28, Math.atan2(-direction[1], Math.hypot(direction[0], direction[2]))));
    const altitude = .24 + Math.abs(Math.cos(phase)) * ((day ? noon : .68) - .24);
    return [
        Math.cos(azimuth) * Math.cos(altitude),
        -Math.sin(altitude),
        Math.sin(azimuth) * Math.cos(altitude),
    ];
}

export default function init(options, api) {
    const sky = strength(options, 'sun_moon', 60);
    const sun = strength(options, 'shadows', 68);
    const lamps = strength(options, 'lamps', 65);
    const skills = strength(options, 'skills', 75);
    const hour = Number(options?.hour ?? -1);
    const lighting = createLighting();
    const realtime = options?.realtime_only !== false && Boolean(globalThis.roLivingLightSkillBridge);
    let originalDirection;
    let animatedDirection;
    let lastMinute;
    const clockHour = () => {
        if (hour >= 0) return hour;
        const now = new Date();
        return now.getHours() + now.getMinutes() / 60;
    };
    api.cleanup(() => { delete globalThis.roLivingLightTerrain; });
    const pulses = [];
    let outdoors = false;
    let pendingSelf;

    const enqueue = (skill, position, tick, target) => {
        const world = worldPosition(position, ELECTRIC.has(skill) ? 2.5 : 1.1);
        if (!world || !skillLight(skill, 0)) return;
        // Main and hit effects can start on the same frame for one impact.
        const duplicate = pulses.some(pulse => pulse.skill === skill && pulse.target === target &&
            Math.abs(pulse.tick - tick) < 60 && Math.hypot(pulse.world[0] - world[0], pulse.world[2] - world[2]) < .5);
        if (duplicate) return;
        if (pulses.length >= 48) pulses.shift();
        pulses.push({ skill, world, tick, target });
    };

    const onEffect = ({ detail }) => {
        if (!lighting.ready) return;
        const { skill, position, tick, target } = detail ?? {};
        if (!Number.isFinite(tick)) return;
        enqueue(skill, position, tick, target);
    };
    if (skills) {
        globalThis.addEventListener(EFFECT_EVENT, onEffect);
        globalThis.roLivingLightSkillActive = true;
        api.on('combat:damage', ({ own, skill }) => {
            if (own && skill > 0 && !globalThis.roLivingLightSkillBridge) pendingSelf = skill;
        });
        api.on('map:leave', () => { pulses.length = 0; pendingSelf = undefined; });
        api.cleanup(() => {
            globalThis.removeEventListener(EFFECT_EVENT, onEffect);
            delete globalThis.roLivingLightSkillActive;
        });
    }

    api.graphics.hook({
        name: 'Living Light',
        init(gl, map) {
            outdoors = !(map.indoors ?? /(?:dun|cave|sewer|prison|abbey|^in_|_in\d*$)/i.test(map.name ?? ''));
            pulses.length = 0;
            pendingSelf = undefined;
            originalDirection = animatedDirection = lastMinute = undefined;
            lighting.init(gl, map, lamps, !realtime);
            if (realtime && lighting.ready) {
                globalThis.roLivingLightTerrain = { sprite: (gl, uniforms) => lighting.bindSprite(gl, uniforms) };
            }
        },
        light(original) {
            if (!outdoors || !sky || !original?.ambient || !original?.diffuse) return null;
            const time = clockHour();
            if (realtime && (originalDirection !== original.direction || time !== lastMinute)) {
                originalDirection = original.direction;
                lastMinute = time;
                animatedDirection = sunlightAt(originalDirection, time);
            }
            const night = Math.max(0, -Math.sin((time - 6) * Math.PI / 12));
            const amount = night * sky;
            return {
                direction: animatedDirection,
                ambient: Array.from(original.ambient, (value, i) => value * (1 - amount * [.67, .59, .40][i])),
                diffuse: Array.from(original.diffuse, (value, i) => value * (1 - amount * [.86, .77, .53][i])),
            };
        },
        render(stage, ctx) {
            if (stage === 'begin') {
                if (pendingSelf) enqueue(pendingSelf, ctx.player, ctx.tick);
                pendingSelf = undefined;
                const active = [];
                for (let i = pulses.length - 1; i >= 0; i--) {
                    const pulse = pulses[i];
                    const age = ctx.tick - pulse.tick;
                    if (age < 0) continue;
                    const flash = skillLight(pulse.skill, age);
                    if (!flash) pulses.splice(i, 1);
                    else active.push({ ...flash, power: flash.power * skills, world: pulse.world });
                }
                const shadowLight = animatedDirection && ctx.light
                    ? { ...ctx, light: { direction: animatedDirection } } : ctx;
                lighting.begin(shadowLight, outdoors ? sun : 0, active);
            } else if (stage === 'models') {
                lighting.apply(ctx);
            }
        },
        free(gl) {
            delete globalThis.roLivingLightTerrain;
            lighting.free(gl);
            outdoors = false;
            pulses.length = 0;
            pendingSelf = undefined;
        },
    });

    // A map hook needs the client's texture-backed scene even when every other
    // post-process effect is disabled.
    api.graphics.registerPass({
        name: 'Living Light scene target',
        fragment: 'void main() { fragColor = texture(uTexture, vUv); }',
        enabled: () => Boolean(sun || lamps || skills),
    });
}
