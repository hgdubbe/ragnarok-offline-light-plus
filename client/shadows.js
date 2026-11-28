import SceneCopy from './scene-copy.js';
import { invert } from './matrix.js';
import { mapSources, roomCeiling, roomReaches, indoorFloor } from './emitters.js';
import { createFixtureRenderer, fixtureAtmosphere, visibleFixture } from './fixtures.js';

const SUN_SIZE = 4096;
const SUN_EXTENT = 48;
const POINT_SIZE = 256;
const POINT_NEAR = .12;
const SHADOWED_LAMPS = 8;
const MAX_FLASHES = 6;
const MAX_VISIBLE_FIXTURES = 112;
const SHADOW_SLOT_MARGIN = 2;
const MAX_LIGHTS = SHADOWED_LAMPS + MAX_FLASHES;
const POINT_SAMPLERS = Array.from({ length: SHADOWED_LAMPS }, (_, i) => `uPoint${i}`);

const FACES = [
    [[1, 0, 0], [0, -1, 0]], [[-1, 0, 0], [0, -1, 0]],
    [[0, 1, 0], [0, 0, 1]], [[0, -1, 0], [0, 0, -1]],
    [[0, 0, 1], [0, -1, 0]], [[0, 0, -1], [0, -1, 0]],
];

const CASTER_VERTEX = `#version 300 es
precision highp float;
in vec3 aPosition;
in vec2 aTextureCoord;
uniform mat4 uLightMatrix;
out vec2 vUv;
out vec3 vCaster;
void main() {
    vUv = aTextureCoord;
    vCaster = aPosition;
    gl_Position = uLightMatrix * vec4(aPosition, 1.0);
}`;

const CASTER_FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D uDiffuse;
uniform vec4 uEmitter;
in vec2 vUv;
in vec3 vCaster;
void main() {
    if (texture(uDiffuse, vUv).a < .5 || distance(vCaster, uEmitter.xyz) < uEmitter.w) discard;
}`;

const SCREEN_VERTEX = `#version 300 es
precision highp float;
in vec2 aPosition;
out vec2 vUv;
void main() {
    vUv = .5 * aPosition + .5;
    gl_Position = vec4(aPosition, 0.0, 1.0);
}`;

const SCREEN_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vUv;
uniform highp sampler2D uDepth, uColor, uCells, uBaked;
uniform highp sampler2D uSunRaw;
uniform highp sampler2DShadow uSun;
uniform highp samplerCubeShadow ${POINT_SAMPLERS.join(', ')};
uniform mat4 uInverse, uSunMatrix;
uniform float uSunStrength, uSunTexel, uShadowSoftness, uContactStrength;
uniform bool uHasBake;
uniform ivec2 uMapSize;
uniform int uCount;
uniform vec4 uSources[${MAX_LIGHTS}];  // xyz: emitter position, w: radius
uniform vec4 uEmission[${MAX_LIGHTS}]; // rgb: intensity, w: cube slot or -1
out vec4 fragColor;

float terrainHeight(vec2 tile, ivec2 cell) {
    vec4 h = texelFetch(uCells, cell + ivec2(uMapSize.x, 0), 0);
    vec2 f = fract(tile);
    // The GND mesh uses the diagonal from its first to its fourth corner.
    return f.x >= f.y
        ? h.x + f.x * (h.y - h.x) + f.y * (h.w - h.y)
        : h.x + f.y * (h.z - h.x) + f.x * (h.w - h.z);
}

bool isTerrainSurface(vec3 world) {
    vec2 tile = world.xz * .5;
    ivec2 cell = ivec2(floor(tile));
    if (any(lessThan(cell, ivec2(0))) || any(greaterThanEqual(cell, uMapSize))) return false;
    return abs(terrainHeight(tile, cell) - world.y) <= .06;
}

float bakedVisibility(vec3 world) {
    if (!uHasBake || !isTerrainSurface(world)) return 1.0;
    vec2 tile = world.xz * .5;
    vec4 rect = texelFetch(uCells, ivec2(floor(tile)), 0);
    if (rect.z <= rect.x) return 1.0;
    return texture(uBaked, mix(rect.xy, rect.zw, fract(tile))).a;
}

float sunVisibility(vec3 world, vec3 normal) {
    vec3 p = (uSunMatrix * vec4(world + normal * .035, 1.0)).xyz * .5 + .5;
    if (any(lessThan(p, vec3(0.0))) || any(greaterThan(p, vec3(1.0)))) return 1.0;
    float reference = p.z - .00009;
    float visible = texture(uSun, vec3(p.xy,reference));
    if (uShadowSoftness > 0.0) {
        float gap = 0.0, blockers = 0.0;
        // The projection is orthographic. A blocker close to the receiver
        // must keep its hard contact even when distant shadows are soft.
        for (int i=0;i<4;i++) {
            vec2 axis = i < 2 ? vec2(i==0 ? -1.0 : 1.0,0.0) : vec2(0.0,i==2 ? -1.0 : 1.0);
            float depth = texture(uSunRaw,p.xy+axis*uSunTexel*2.5).r;
            if (depth < reference) { gap += reference-depth; blockers += 1.0; }
        }
        float spread = uSunTexel * uShadowSoftness * clamp(.8 + gap*440.0/max(1.0,blockers),.8,7.0);
        for (int y=-1;y<=1;y++) {
            for (int x=-1;x<=1;x++) {
                if (x==0 && y==0) continue;
                visible += texture(uSun,vec3(p.xy+vec2(float(x),float(y))*spread,reference));
            }
        }
        visible /= 9.0;
    }
    float edge = max(abs(p.x - .5), abs(p.y - .5));
    return mix(visible, 1.0, smoothstep(.40, .49, edge));
}

float pointCompare(int slot, vec3 ray, float range) {
    float z = max(abs(ray.x), max(abs(ray.y), abs(ray.z)));
    if (z <= ${POINT_NEAR}) return 1.0;
    float reference = range / (range - ${POINT_NEAR}) * (1.0 - ${POINT_NEAR} / z);
    vec4 samplePoint = vec4(ray, reference);
    ${POINT_SAMPLERS.map((sampler, i) => `if (slot == ${i}) return texture(${sampler}, samplePoint);`).join(' ')}
    return 1.0;
}

float pointVisibility(int slot, vec3 ray, float range) {
    float center = pointCompare(slot, ray, range);
    float distance = length(ray);
    if (uShadowSoftness <= 0.0 || distance <= ${POINT_NEAR}) return center;
    vec3 direction = ray / distance;
    vec3 axis = abs(direction.y) > .90 ? vec3(1,0,0) : vec3(0,1,0);
    vec3 side = normalize(cross(direction,axis));
    float spread = distance * .024 * uShadowSoftness;
    vec3 x = side * spread, y = cross(direction,side) * spread;
    return .36 * center + .16 * (pointCompare(slot,ray+x,range) + pointCompare(slot,ray-x,range) +
        pointCompare(slot,ray+y,range) + pointCompare(slot,ray-y,range));
}

vec3 worldAt(vec2 uv,float depth) {
    vec4 position = uInverse * vec4(vec3(uv,depth)*2.0-1.0,1.0);
    return position.xyz/position.w;
}

float contactShadow(vec3 world, vec3 normal, vec3 dx, vec3 dy) {
    const vec2 taps[8] = vec2[8](vec2(.45,0),vec2(-.45,0),vec2(0,.45),vec2(0,-.45),
        vec2(.71,.71),vec2(-.71,.71),vec2(.71,-.71),vec2(-.71,-.71));
    float footprint = max(length(dx),length(dy));
    if (footprint > .3) return 0.0;
    ivec2 size = textureSize(uDepth,0);
    float radius = clamp(.95/max(.001,footprint),2.0,26.0);
    bool terrainReceiver = isTerrainSurface(world);
    float blocked = 0.0;
    for (int i=0;i<8;i++) {
        ivec2 pixel = clamp(ivec2(vUv*vec2(size)+taps[i]*radius),ivec2(0),size-1);
        float depth = texelFetch(uDepth,pixel,0).r;
        if (depth >= 1.0) continue;
        vec3 neighbor = worldAt((vec2(pixel)+.5)/vec2(size),depth);
        vec3 delta = neighbor-world;
        float span = length(delta);
        float height = dot(normal,delta);
        // Adjacent ground triangles can rise above the receiver's plane.
        // Skip that self-occlusion while retaining contacts from props.
        if (span >= 1.20 || height <= 0.0 || (terrainReceiver && isTerrainSurface(neighbor))) continue;
        blocked += smoothstep(.05,.42,height/max(.035,span))*(1.0-smoothstep(.26,1.20,span));
    }
    return clamp(blocked*.24,0.0,.55)*uContactStrength;
}

void main() {
    float depth = texture(uDepth,vUv).r;
    if (depth >= 1.0) discard;
    vec3 world = worldAt(vUv,depth);
    vec3 dx = dFdx(world);
    vec3 dy = dFdy(world);
    vec3 perpendicular = cross(dx, dy);
    vec3 normal = perpendicular / max(length(perpendicular), .000001);
    vec3 scene = texture(uColor, vUv).rgb;

    if (uSunStrength > 0.0) {
        float realtime = 1.0 - (1.0 - sunVisibility(world, normal)) * uSunStrength * .62;
        float baked = bakedVisibility(world);
        // Keep the darker visibility where they overlap. A black baked
        // shadow already absorbs the full contribution from this light.
        scene *= min(1.0, realtime / max(baked, .001));
    }

    vec3 light = vec3(0.0);
    for (int i = 0; i < uCount; ++i) {
        vec3 toLight = uSources[i].xyz - world;
        float distanceToLight = length(toLight);
        float range = uSources[i].w;
        if (distanceToLight >= range) continue;
        float facing = max(0.0, dot(normal, toLight / max(.001, distanceToLight)));
        if (facing <= 0.0) continue;
        float visibility = 1.0;
        if (uEmission[i].w >= 0.0) {
            visibility = pointVisibility(int(uEmission[i].w), -toLight + normal * .09, range);
        }
        float falloff = 1.0 - distanceToLight / range;
        light += uEmission[i].rgb * visibility * facing * falloff * falloff;
    }

    float contact = uContactStrength > 0.0 ? contactShadow(world,normal,dx,dy) : 0.0;
    vec3 exposure = 1.0 - exp(-light);
    vec3 direct = exposure * (.19 + .41*scene) * (1.0-scene) * 2.5;
    fragColor = vec4(scene*(1.0-contact) + direct*(1.0-.42*contact),1.0);
}`;

function multiply(a, b) {
    const result = new Float32Array(16);
    for (let column = 0; column < 4; column++) {
        for (let row = 0; row < 4; row++) {
            for (let k = 0; k < 4; k++) result[column * 4 + row] += a[k * 4 + row] * b[column * 4 + k];
        }
    }
    return result;
}

function viewPlanes(projection, modelView) {
    const matrix = multiply(projection, modelView);
    const planes = [];
    for (let axis=0;axis<3;axis++) {
        for (const sign of [1,-1]) {
            const plane = [0,4,8,12].map(row=>matrix[row+3]+sign*matrix[row+axis]);
            const length = Math.hypot(plane[0],plane[1],plane[2]);
            if (length > 1e-6) planes.push(plane.map(value=>value/length));
        }
    }
    return planes;
}

function outsideView(planes, [x,y,z]) {
    let gap = 0;
    for (const [a,b,c,d] of planes) gap = Math.max(gap,-(a*x+b*y+c*z+d));
    return gap;
}

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => {
    const length = Math.hypot(...a);
    return a.map(value => value / length);
};

function view(eye, backward, up) {
    const right = unit(cross(up, backward));
    const above = cross(backward, right);
    return [
        right[0], above[0], backward[0], 0,
        right[1], above[1], backward[1], 0,
        right[2], above[2], backward[2], 0,
        -dot(right, eye), -dot(above, eye), -dot(backward, eye), 1,
    ];
}

function sunMatrix(direction, center, size) {
    const backward = unit(direction);
    const up = Math.abs(backward[1]) > .95 ? [0, 0, 1] : [0, -1, 0];
    const eye = center.map((value, i) => value + 110 * backward[i]);
    const matrix = view(eye, backward, up);
    const texel = 2 * SUN_EXTENT / size;
    matrix[12] = Math.round(matrix[12] / texel) * texel;
    matrix[13] = Math.round(matrix[13] / texel) * texel;
    return multiply([
        1 / SUN_EXTENT, 0, 0, 0, 0, 1 / SUN_EXTENT, 0, 0,
        0, 0, -2 / 219, 0, 0, 0, -221 / 219, 1,
    ], matrix);
}

function pointMatrix(light, face) {
    const [direction, up] = FACES[face];
    const far = light.radius;
    const near = POINT_NEAR;
    return multiply([
        1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -(far + near) / (far - near), -1,
        0, 0, -2 * far * near / (far - near), 0,
    ], view(light.world, direction.map(value => -value), up));
}

function depthTexture(gl, target, size) {
    const texture = gl.createTexture();
    gl.bindTexture(target, texture);
    gl.texStorage2D(target, 1, gl.DEPTH_COMPONENT24, size, size);
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(target, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(target, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(target, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    return texture;
}

function terrainCells(gl, map) {
    const { width, height, cellLight, cellHeights } = map;
    const limit = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    if (!width || !height || !cellLight || !cellHeights || width * 2 > limit || height > limit) return null;
    const data = new Float32Array(width * height * 8);
    for (let row = 0; row < height; row++) {
        const start = row * width * 4;
        const end = start + width * 4;
        data.set(cellLight.subarray(start, end), start * 2);
        data.set(cellHeights.subarray(start, end), start * 2 + width * 4);
    }
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, width * 2, height, 0, gl.RGBA, gl.FLOAT, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    return texture;
}

export function createLighting() {
    let map, cells, keepBake, ambientLamps, start, ceiling, ceilingCell, coveredRoom, isIndoorFloor;
    let framebuffer, caster, program, quad, sunDepth, dummyDepth, cubeFallback, rawDepthSampler;
    let sun, sunSize, sunStrength, shadowSoftness, contactStrength, lights = [];
    const cubes = [];
    const fixtureRenderer = createFixtureRenderer();
    let bodyInstances = [], glowInstances = [];
    const noEmitter = [0,0,0,0];

    function depthSampler(gl) {
        if (!rawDepthSampler) {
            rawDepthSampler = gl.createSampler();
            gl.samplerParameteri(rawDepthSampler,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
            gl.samplerParameteri(rawDepthSampler,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
        }
        return rawDepthSampler;
    }

    function drawDepth(ctx, texture, attachment, size, matrix, source) {
        const { gl } = ctx;
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, attachment, texture, 0);
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return false;
        gl.viewport(0, 0, size, size);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.uniformMatrix4fv(caster.uniform.uLightMatrix, false, matrix);
        gl.uniform4fv(caster.uniform.uEmitter, source ? [...source.world, source.clearance ?? 0] : noEmitter);
        if (source) ctx.drawGroundDepth?.(caster);
        ctx.drawModelsDepth(caster);
        return true;
    }

    return {
        get ready() { return Boolean(map); },
        init(gl, data, useBake) {
            map = typeof gl.texStorage2D === 'function'
                ? { ...data, fixtures: [...(data.terrainFixtures ?? []), ...(data.fixtures ?? [])] }
                : null;
            if (!map) return;
            cells = terrainCells(gl, map);
            keepBake = useBake;
            ambientLamps = mapSources(map);
            start = undefined;
            isIndoorFloor = indoorFloor(map);
        },
        setFixtures(fixtures) {
            if (!map || !Array.isArray(fixtures)) return;
            map.fixtures = [...(map.terrainFixtures ?? []), ...fixtures];
            ambientLamps = mapSources(map);
            ceilingCell = null;
        },
        begin(ctx, strength, flashes, daylight, lampStrength, softness, contact, glow) {
            if (!map) return;
            const { gl, tick, light } = ctx;
            start ??= tick;
            sunStrength = strength;
            shadowSoftness = softness;
            contactStrength = cells ? contact : 0;
            const player = ctx.player;
            const center = player && [player[0] + .5, -player[2], player[1] + .5];
            const distance = lamp => center ? Math.hypot(lamp.world[0] - center[0], lamp.world[2] - center[2]) : Infinity;
            const inside = lampStrength && map.indoors && player && isIndoorFloor(Math.floor(player[0]),Math.floor(player[1]));
            if (inside) {
                const cell = Math.floor(player[0]) + ',' + Math.floor(player[1]) + ',' + (daylight > .2);
                if (cell !== ceilingCell) {
                    ceilingCell = cell;
                    coveredRoom = ambientLamps.some(lamp => distance(lamp) < lamp.radius*.86 &&
                        (lamp.kind !== 'window' || daylight > .2) && roomReaches(map.altitude,player,lamp.world));
                    if (!coveredRoom && (!ceiling || distance(ceiling) > 7 || !roomReaches(map.altitude, player, ceiling.world))) {
                        ceiling = roomCeiling(map.altitude,player,isIndoorFloor);
                    }
                }
            }
            const planes = viewPlanes(ctx.projection,ctx.modelView);
            const ranks = new Map();
            const nearby = [];
            const consider = lamp => {
                const gap = outsideView(planes,lamp.world);
                // A source's sphere can light visible geometry even if its centre clips out.
                if (gap >= lamp.radius + 1) return;
                const fixture = lamp.kind ? (map.indoors && lamp.kind !== 'window' ? 11 : 3) : 0;
                ranks.set(lamp,Math.min(distance(lamp),lamp.radius+24)+gap-lamp.radius*.2-fixture);
                nearby.push(lamp);
            };
            if (lampStrength) {
                for (const lamp of ambientLamps) consider(lamp);
                if (inside && !coveredRoom && ceiling) consider(ceiling);
            }
            nearby.sort((a,b)=>ranks.get(a)-ranks.get(b));
            const resident = new Set(cubes.map(cube=>cube.lamp));
            const shadowRank = lamp => ranks.get(lamp)-(resident.has(lamp) ? SHADOW_SLOT_MARGIN : 0);
            const shadowed = nearby.filter(lamp => lamp.shadows !== false && (lamp.kind !== 'window' || daylight > .07))
                .sort((a,b)=>shadowRank(a)-shadowRank(b))
                .slice(0,SHADOWED_LAMPS);
            const direction = light?.direction;
            const canShadow = strength > 0 && center && direction?.every(Number.isFinite) && direction[1] < -.05;
            if (!canShadow) sun = null;
            const refreshSun = canShadow && (!sun || dot(direction, sun.direction) < .99999 ||
                Math.hypot(center[0] - sun.center[0], center[2] - sun.center[2]) > 9 ||
                (!sun.settled && tick - start > 1400));
            for (const cube of cubes) {
                if (!shadowed.includes(cube.lamp)) {
                    cube.lamp = null;
                    cube.face = 0;
                    cube.ready = false;
                } else if (!cube.settled && tick - start > 1400) {
                    cube.face = 0;
                    cube.settled = true;
                }
            }
            for (const lamp of shadowed) {
                if (cubes.some(cube => cube.lamp === lamp)) continue;
                let cube = cubes.find(entry => !entry.lamp);
                if (!cube) {
                    cube = { texture: depthTexture(gl, gl.TEXTURE_CUBE_MAP, POINT_SIZE) };
                    cubes.push(cube);
                }
                Object.assign(cube, { lamp, face: 0, ready: false, settled: tick - start > 1400 });
            }

            const work = cubes.find(cube => cube.lamp && cube.face < 6);
            if (refreshSun || work) {
                caster ??= ctx.createProgram(CASTER_VERTEX, CASTER_FRAGMENT);
                framebuffer ??= gl.createFramebuffer();
                const depthTest = gl.isEnabled(gl.DEPTH_TEST);
                const depthWrite = gl.getParameter(gl.DEPTH_WRITEMASK);
                const culling = gl.isEnabled(gl.CULL_FACE);
                gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
                gl.drawBuffers([gl.NONE]);
                gl.readBuffer(gl.NONE);
                gl.enable(gl.DEPTH_TEST);
                gl.depthMask(true);
                gl.disable(gl.CULL_FACE);
                gl.useProgram(caster);
                gl.uniform1i(caster.uniform.uDiffuse, 0);
                if (refreshSun) {
                    sunSize ??= Math.min(SUN_SIZE, gl.getParameter(gl.MAX_TEXTURE_SIZE));
                    sunDepth ??= depthTexture(gl, gl.TEXTURE_2D, sunSize);
                    const matrix = sunMatrix(direction, center, sunSize);
                    if (drawDepth(ctx, sunDepth, gl.TEXTURE_2D, sunSize, matrix)) {
                        sun = { matrix, center, direction: Array.from(direction), settled: tick - start > 1400 };
                    }
                }
                // Amortize first-time cubemap creation over frames.
                if (work && drawDepth(ctx, work.texture, gl.TEXTURE_CUBE_MAP_POSITIVE_X + work.face,
                    POINT_SIZE, pointMatrix(work.lamp, work.face), work.lamp)) {
                    if (++work.face === 6) work.ready = true;
                }
                if (culling) gl.enable(gl.CULL_FACE);
                if (!depthTest) gl.disable(gl.DEPTH_TEST);
                gl.depthMask(depthWrite);
                ctx.restoreTarget();
            }

            const influence = flash => center ? flash.power / (1 + distance(flash) / flash.radius) : flash.power;
            lights = flashes.filter(flash=>outsideView(planes,flash.world)<flash.radius)
                .sort((a, b) => influence(b) - influence(a)).slice(0, MAX_FLASHES)
                .map(flash => ({ ...flash, slot: -1 }));
            const powerScale = lamp => {
                const phase = lamp.world[0]*4.3+lamp.world[2]*3.1;
                const pulse = 1+lamp.flicker*(.65*Math.sin(tick*.0037+phase)+.35*Math.sin(tick*.0079+phase));
                const daytime = lamp.kind === 'window' ? .07+.93*daylight
                    : !map.indoors && lamp.kind === 'lamp' ? 1-.72*daylight : 1;
                return lampStrength*pulse*daytime;
            };
            const accentBudget = MAX_FLASHES-lights.length;
            if (accentBudget) {
                const accents = nearby.filter(lamp => !shadowed.includes(lamp))
                    .slice(0,accentBudget);
                for (const lamp of accents) lights.push({ ...lamp, power:lamp.power*powerScale(lamp), slot:-1 });
            }
            for (const lamp of shadowed) {
                const slot = cubes.findIndex(cube => cube.lamp === lamp && cube.ready);
                lights.push({ ...lamp, power:lamp.power*powerScale(lamp), slot });
            }
            const atmosphere = [], bodies = [];
            glowInstances = [];
            for (const lamp of nearby.slice(0,MAX_VISIBLE_FIXTURES)) {
                const brightness = Math.min(1,powerScale(lamp)*2.15);
                for (const item of fixtureAtmosphere(lamp,brightness,daylight,glow)) {
                    if (item[5] === 5) glowInstances.push(item);
                    else atmosphere.push(item);
                }
                const body = visibleFixture(lamp,brightness);
                if (body) bodies.push(body);
            }
            bodyInstances = atmosphere.concat(bodies);
        },
        drawFixtures(ctx, sparks = []) {
            const time = (ctx.tick-(start ?? ctx.tick))*.001;
            fixtureRenderer.draw(ctx,bodyInstances.concat(sparks),time);
            fixtureRenderer.draw(ctx,glowInstances,time,true);
        },
        apply(ctx) {
            if (!sun && !lights.length && !contactStrength) return;
            const { gl } = ctx;
            const depth = SceneCopy.depth(gl);
            const color = SceneCopy.color(gl);
            const inverse = invert(multiply(ctx.projection, ctx.modelView));
            if (!depth || !color || !inverse) return;
            program ??= ctx.createProgram(SCREEN_VERTEX, SCREEN_FRAGMENT);
            if (!quad) {
                quad = gl.createBuffer();
                gl.bindBuffer(gl.ARRAY_BUFFER, quad);
                gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
            }
            if (!sunDepth) dummyDepth ??= depthTexture(gl, gl.TEXTURE_2D, 1);
            if (!cubes.length) cubeFallback ??= depthTexture(gl, gl.TEXTURE_CUBE_MAP, 1);
            const baked = ctx.lightmap && map.groundTextures?.()?.lightmap;
            const useBake = Boolean(keepBake && sun && baked && cells);

            const u = program.uniform;
            gl.useProgram(program);
            const bind = (unit, target, texture, location) => {
                gl.activeTexture(gl.TEXTURE0 + unit);
                gl.bindTexture(target, texture);
                gl.uniform1i(location, unit);
            };
            bind(0, gl.TEXTURE_2D, depth, u.uDepth);
            bind(1, gl.TEXTURE_2D, color, u.uColor);
            bind(2, gl.TEXTURE_2D, sunDepth ?? dummyDepth, u.uSun);
            bind(3, gl.TEXTURE_2D, cells ?? color, u.uCells);
            bind(4, gl.TEXTURE_2D, baked || color, u.uBaked);
            for (let i = 0; i < SHADOWED_LAMPS; i++) {
                bind(5 + i, gl.TEXTURE_CUBE_MAP, cubes[i]?.texture ?? cubes[0]?.texture ?? cubeFallback, u[POINT_SAMPLERS[i]]);
            }
            bind(13,gl.TEXTURE_2D,sunDepth ?? dummyDepth,u.uSunRaw);
            const previousSampler = gl.getParameter(gl.SAMPLER_BINDING);
            gl.bindSampler(13,depthSampler(gl));
            gl.activeTexture(gl.TEXTURE0);
            gl.uniformMatrix4fv(u.uInverse, false, inverse);
            if (sun) gl.uniformMatrix4fv(u.uSunMatrix, false, sun.matrix);
            gl.uniform1f(u.uSunStrength, sun ? sunStrength : 0);
            gl.uniform1f(u.uSunTexel, 1 / (sunSize ?? 1));
            gl.uniform1f(u.uShadowSoftness, shadowSoftness);
            gl.uniform1f(u.uContactStrength,contactStrength);
            gl.uniform1i(u.uHasBake, useBake);
            gl.uniform2i(u.uMapSize, map.width ?? 0, map.height ?? 0);
            gl.uniform1i(u.uCount, lights.length);
            if (lights.length) {
                gl.uniform4fv(u['uSources[0]'], lights.flatMap(lamp => [...lamp.world, lamp.radius]));
                gl.uniform4fv(u['uEmission[0]'], lights.flatMap(lamp => [...lamp.color.map(value => value * lamp.power), lamp.slot]));
            }

            const depthTest = gl.isEnabled(gl.DEPTH_TEST);
            const depthWrite = gl.getParameter(gl.DEPTH_WRITEMASK);
            const blend = gl.isEnabled(gl.BLEND);
            gl.disable(gl.DEPTH_TEST);
            gl.depthMask(false);
            gl.disable(gl.BLEND);
            gl.bindBuffer(gl.ARRAY_BUFFER, quad);
            gl.enableVertexAttribArray(program.attribute.aPosition);
            gl.vertexAttribPointer(program.attribute.aPosition, 2, gl.FLOAT, false, 0, 0);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
            gl.bindSampler(13,previousSampler);
            gl.disableVertexAttribArray(program.attribute.aPosition);
            if (depthTest) gl.enable(gl.DEPTH_TEST);
            gl.depthMask(depthWrite);
            if (blend) gl.enable(gl.BLEND);
        },
        bindSprite(gl, uniform) {
            gl.uniform1f(uniform.uLLStrength, sun ? sunStrength * .62 : 0);
            if (!sun) return;
            gl.activeTexture(gl.TEXTURE0 + 14);
            gl.bindTexture(gl.TEXTURE_2D, sunDepth);
            gl.bindSampler(14,depthSampler(gl));
            gl.activeTexture(gl.TEXTURE0);
            gl.uniform1i(uniform.uLLDepth, 14);
            gl.uniform1f(uniform.uLLTexel, shadowSoftness * 2.7 / sunSize);
            gl.uniformMatrix4fv(uniform.uLLMatrix, false, sun.matrix);
        },
        free(gl) {
            fixtureRenderer.free(gl);
            bodyInstances = glowInstances = [];
            if (rawDepthSampler) {
                gl.bindSampler(14, null);
                gl.deleteSampler(rawDepthSampler);
                rawDepthSampler = null;
            }
            for (const texture of [cells, sunDepth, dummyDepth, cubeFallback, ...cubes.map(cube => cube.texture)]) {
                if (texture) gl.deleteTexture(texture);
            }
            if (framebuffer) gl.deleteFramebuffer(framebuffer);
            if (quad) gl.deleteBuffer(quad);
            for (const shader of [caster, program]) if (shader) gl.deleteProgram(shader);
            SceneCopy.free(gl);
            map = cells = framebuffer = caster = program = quad = sunDepth = dummyDepth = cubeFallback = sun = sunSize = null;
            cubes.length = 0;
            ceiling = ceilingCell = null;
            lights = [];
        },
    };
}
