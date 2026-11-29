import legacyLauncher from './launcher-migration.js';
import inGameDefaults from './ingame-defaults.js';
import { createLighting } from './shadows.js';
import { zoneLight } from './emitters.js';
import { appendSparks } from './electricity.js';
import { ambientFloor, lightingSettings } from './settings.js';

const EFFECT_EVENT = 'ragnarok-living-light:skill-effect';
const FIRE = new Set([
    17,18,19,80,81,82,83,186,280,654,1018,2006,2211,2212,2213,2218,2225,2259,
    2443,2452,2485,2486,2561,2567,5248,5252,5254,5335,5343,5367,5389,5409,5411,8443,8444,
]);
const ICE = new Set([
    14,15,86,87,88,89,121,184,281,664,2203,2204,2219,5457,6538,6539,6540,6561,6562,6592,6593,6594,6595,8446,
]);
const ELECTRIC = new Set([
    20,21,84,85,187,282,341,656,2214,2215,2220,2335,2444,2518,5370,5456,6563,6564,6565,6566,6567,6568,
]);
const HOLY = new Set([
    24,28,29,34,70,77,79,156,189,253,254,2038,2040,2321,5241,5247,5250,5262,5263,5264,
]);
const ARCANE = new Set([11, 13, 190, 400]);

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
    const fade = (1 - age / 480) ** 2;
    if (FIRE.has(skill)) return { color:[1,.43,.13], radius:11, power:2.4*fade };
    if (ICE.has(skill)) return { color:[.32,.73,1], radius:10, power:1.8*fade };
    if (HOLY.has(skill)) return { color:[1,.92,.64], radius:9, power:1.45*fade };
    if (ARCANE.has(skill)) return { color:[.69,.35,1], radius:9, power:1.8*fade };
    return null;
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
    options = { ...inGameDefaults, ...legacyLauncher, ...options };
    const settings = lightingSettings(api,options);
    const lighting = createLighting();
    const realtime = settings.realtime_only !== false && Boolean(globalThis.roLivingLightSkillBridge);
    let originalDirection;
    let animatedDirection;
    let lastMinute;
    const clockHour = () => {
        if (settings.hour >= 0) return settings.hour;
        const now = new Date();
        return now.getHours() + now.getMinutes() / 60;
    };
    api.cleanup(() => { delete globalThis.roLivingLightTerrain; });
    const pulses = [];
    const zones = new Map();
    const charges = new Map();
    let outdoors = false;
    let pendingSelf;
    const clearEffects = () => {
        pulses.length = 0;
        zones.clear();
        charges.clear();
        pendingSelf = undefined;
    };
    globalThis.roLivingLightFixtures = fixtures => lighting.setFixtures(fixtures);
    api.cleanup(() => { delete globalThis.roLivingLightFixtures; });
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
        const { skill, position, tick, target, effect, phase, duration } = detail ?? {};
        if (phase === 'cast-cancel') {
            charges.delete(target);
            return;
        }
        if (phase === 'cast-release') {
            if (ELECTRIC.has(skill) && Number.isFinite(tick)) {
                const charge = charges.get(target);
                if (charge) charge.duration = Math.min(charge.duration,tick-charge.tick);
            }
            return;
        }
        if (phase === 'cast') {
            const world = worldPosition(position);
            if (world && ELECTRIC.has(skill) && Number.isFinite(tick) && Number.isFinite(duration) && duration > 0) {
                if (charges.size >= 24 && !charges.has(target)) charges.delete(charges.keys().next().value);
                charges.set(target, { world, tick, duration });
            }
            return;
        }
        if (phase === 'zone-off') {
            zones.delete(target);
            return;
        }
        if (phase === 'zone-on') {
            const source = zoneLight(effect);
            const world = worldPosition(position, source?.lift);
            if (source && world) {
                if (zones.size >= 192 && !zones.has(target)) zones.delete(zones.keys().next().value);
                zones.set(target, { ...source, world });
            }
            return;
        }
        if (!Number.isFinite(tick)) return;
        enqueue(skill, position, tick, target);
    };
    globalThis.addEventListener(EFFECT_EVENT, onEffect);
    globalThis.roLivingLightSkillActive = true;
    api.on('combat:damage', ({ own, skill }) => {
        if (own && skill > 0 && !globalThis.roLivingLightSkillBridge) pendingSelf = skill;
    });
    api.on('map:leave', clearEffects);
    api.cleanup(() => {
        globalThis.removeEventListener(EFFECT_EVENT, onEffect);
        delete globalThis.roLivingLightSkillActive;
    });

    api.graphics.hook({
        name: 'Light+',
        init(gl, map) {
            const indoors = map.indoors || /(?:dun|cave|sewer|prison|abbey|^in_|_in\d*$|^prt_cas$|^new_\d+-2$)/i.test(map.name ?? '');
            outdoors = !indoors;
            clearEffects();
            originalDirection = animatedDirection = lastMinute = undefined;
            lighting.init(gl, { ...map, indoors }, !realtime);
            if (realtime && lighting.ready) {
                globalThis.roLivingLightTerrain = { sprite: (gl, uniforms) => lighting.bindSprite(gl, uniforms) };
            }
        },
        light(original) {
            if (!original?.ambient || !original?.diffuse) return null;
            const time = clockHour();
            const floor = ambientFloor(settings,outdoors,time);
            const lamps = settings.lamps/100;
            if (!outdoors) {
                const localLighting = realtime ? lamps : 0;
                if (!localLighting && !floor) return null;
                return {
                    ambient: Array.from(original.ambient,value=>Math.max(floor,value*(1-.62*localLighting))),
                    diffuse: Array.from(original.diffuse,value=>value*(1-.84*localLighting)),
                };
            }
            const sky = settings.sun_moon/100;
            if (realtime && (originalDirection !== original.direction || time !== lastMinute)) {
                originalDirection = original.direction;
                lastMinute = time;
                animatedDirection = sunlightAt(originalDirection, time);
            }
            const night = Math.max(0, -Math.sin((time - 6) * Math.PI / 12));
            const amount = night * sky;
            const elevation = Math.sin((time-6)*Math.PI/12);
            const warm = Math.max(0,1-Math.abs(elevation-.13)/.35)*sky;
            return {
                direction: animatedDirection,
                ambient: Array.from(original.ambient, (value, i) => Math.max(floor,value * (1 - amount * [.67, .59, .40][i]))),
                diffuse: Array.from(original.diffuse, (value, i) => value * (1 - amount * [.86, .77, .53][i]) *
                    (1+warm*[.10,-.12,-.31][i])),
            };
        },
        render(stage, ctx) {
            const skills = settings.skills/100;
            if (stage === 'begin') {
                if (pendingSelf) enqueue(pendingSelf, ctx.player, ctx.tick);
                pendingSelf = undefined;
                const active = [];
                for (const [target, charge] of charges) {
                    const age = ctx.tick-charge.tick;
                    if (age >= charge.duration) charges.delete(target);
                    else if (age >= 0 && skills) active.push({
                        world: [charge.world[0], charge.world[1]-1, charge.world[2]],
                        color: [.37,.68,1], radius: 4.5, power: skills*(.24+.64*age/charge.duration),
                    });
                }
                for (let i = pulses.length - 1; i >= 0; i--) {
                    const pulse = pulses[i];
                    const age = ctx.tick - pulse.tick;
                    if (age < 0) continue;
                    const flash = skillLight(pulse.skill, age);
                    if (!flash) pulses.splice(i, 1);
                    else if (skills) active.push({ ...flash, power: flash.power * skills, world: pulse.world });
                }
                if (skills) for (const zone of zones.values()) {
                    active.push({ ...zone, power: zone.power * skills });
                }
                const phase = (clockHour() - 12) * Math.PI / 12;
                const daylight = Math.max(0, Math.cos(phase));
                const shadowLight = animatedDirection && ctx.light
                    ? { ...ctx, light: { direction: animatedDirection } } : ctx;
                lighting.begin(shadowLight, outdoors ? settings.shadows/100 : 0, active, daylight,
                    settings.lamps/100,settings.shadow_softness/100,
                    settings.contact_shadows/100*(realtime ? 1 : .55),settings.fixture_glow/100);
            } else if (stage === 'models') {
                lighting.apply(ctx);
            } else if (stage === 'end') {
                const sparks = [];
                const near = world => ctx.player && Math.hypot(world[0]-ctx.player[0],world[2]-ctx.player[1]) < 28;
                if (skills) for (const [target, charge] of charges) {
                    if (near(charge.world)) appendSparks(sparks,charge.world,ctx.tick-charge.tick,charge.duration,true,skills,target);
                }
                if (skills) for (const {skill, world, tick, target} of pulses) {
                    if (ELECTRIC.has(skill) && near(world)) {
                        appendSparks(sparks,[world[0],world[1]+1.9,world[2]],ctx.tick-tick,510,false,skills,target ?? skill);
                    }
                }
                lighting.drawFixtures(ctx,sparks);
            }
        },
        free(gl) {
            delete globalThis.roLivingLightTerrain;
            lighting.free(gl);
            outdoors = false;
            clearEffects();
        },
    });

    // A map hook needs the client's texture-backed scene even when every other
    // post-process effect is disabled.
    api.graphics.registerPass({
        name: 'Light+ scene target',
        fragment: 'void main() { fragColor = texture(uTexture, vUv); }',
        enabled: () => Boolean(settings.shadows || settings.lamps || settings.skills || settings.contact_shadows),
    });
}
