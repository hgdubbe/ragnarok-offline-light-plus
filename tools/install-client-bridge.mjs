import { readFile, writeFile, mkdir, copyFile, rename } from 'node:fs/promises';
import { join } from 'node:path';
import { brotliCompressSync, gzipSync } from 'node:zlib';

const marker = '/* Living Light client bridge 0.2 */';

function replaceOnce(source, anchor, replacement) {
    const index = source.indexOf(anchor);
    if (index < 0 || source.indexOf(anchor, index + 1) >= 0) {
        throw new Error('Unsupported client bundle: missing or duplicate anchor ' + anchor);
    }
    return source.slice(0, index) + replacement + source.slice(index + anchor.length);
}

export function patchSkillAndMap(source) {
    const beforeSkill = 'static spamSkill(a,Ge,tl,el,ll){';
    const beforeHit = 'static spamSkillHit(a,Ge,tl,el){';
    const beforeMap = 'MapHooks_default.mapReady(Ge,{name:stripMapExtension(this.currentMap),';
    const deliver = (condition, position, tick) => `
        if (globalThis.roLivingLightSkillActive && (${condition})) {
            const position = ${position};
            if (position) dispatchEvent(new CustomEvent("ragnarok-living-light:skill-effect", {
                detail: {skill: a, target: Ge, position: Array.from(position), tick: ${tick}}
            }));
        }
    `;

    source = replaceOnce(source, beforeSkill, beforeSkill +
        deliver('SkillEffect[a]?.effectId || SkillEffect[a]?.effectIdOnCaster',
            'tl || EntityManager.get(Ge)?.position', 'el ?? Renderer.tick'));
    source = replaceOnce(source, beforeHit, beforeHit +
        deliver('SkillEffect[a]?.hitEffectId', 'EntityManager.get(Ge)?.position', 'tl ?? Renderer.tick'));
    source = replaceOnce(source, beforeMap, beforeMap + `
        indoors: DB.isIndoor(this.currentMap),
        flameEffects: this.effects.filter(effect => [47, 690, 691, 696].includes(effect.id)).map(effect => ({
            id: effect.id, world: [effect.pos[0] + a.width, effect.pos[1] - 1, effect.pos[2] + a.height]
        })),
    `);
    return source;
}

function editShader(source, start, change) {
    const begin = source.indexOf(start);
    const end = source.indexOf('"});', begin);
    if (begin < 0 || end < 0) throw new Error('Unsupported shader: ' + start);
    return source.slice(0, begin) + change(source.slice(begin, end)) + source.slice(end);
}

const spriteLighting = `
uniform highp sampler2D uLLDepth;
uniform mat4 uLLMatrix;
uniform float uLLStrength, uLLTexel;
float llSpriteShade(vec3 position, float baked) {
    if (baked >= 0.0) return baked;
    if (uLLStrength <= 0.0) return 1.0;
    vec3 world = vec3(position.x + .5, -position.z - .45, position.y + .5);
    vec3 p = (uLLMatrix * vec4(world, 1.0)).xyz * .5 + .5;
    if (any(lessThan(p, vec3(0.0))) || any(greaterThan(p, vec3(1.0)))) return 1.0;
    float visibility = 0.0;
    for (int x = -1; x <= 1; x += 2) {
        for (int y = -1; y <= 1; y += 2) {
            float scene = textureLod(uLLDepth, p.xy + vec2(float(x), float(y)) * uLLTexel, 0.0).r;
            visibility += step(p.z - .0001, scene) * .25;
        }
    }
    float edge = max(abs(p.x - .5), abs(p.y - .5));
    return 1.0 - uLLStrength * (1.0 - visibility) * (1.0 - smoothstep(.40, .49, edge));
}
`;
const escapeShader = code => JSON.stringify(code).slice(1, -1);

function patchLighting(source) {
    source = replaceOnce(source, 'a.uniform1i(nl.uLightMapUse,Map_default.lightmap)',
        'a.uniform1i(nl.uLightMapUse,Map_default.lightmap && !globalThis.roLivingLightTerrain)');
    source = replaceOnce(source, 'function getShadowFactor(a,Ge){if(!_shadowMap)return 1;',
        'function getShadowFactor(a,Ge){if(globalThis.roLivingLightTerrain)return -1;if(!_shadowMap)return 1;');
    source = replaceOnce(source, '_litView=Object.assign(Object.create(a),_lit)}return _litView}',
        '_litView=Object.assign(Object.create(a),_lit)}if(rgb(Ge.direction))_litView.direction=Ge.direction;else delete _litView.direction;return _litView}');

    source = editShader(source, 'var init_SpriteBatch$2=', shader =>
        replaceOnce(replaceOnce(shader, 'void main(void) {', escapeShader(spriteLighting) + 'void main(void) {'),
            'vShadow = aAngleDepthShadowCap.z;', 'vShadow = llSpriteShade(aPositionZIndex.xyz, aAngleDepthShadowCap.z);'));
    source = editShader(source, 'var init_SpriteRenderer$2=', shader =>
        replaceOnce(replaceOnce(shader, 'void main(void) {',
            escapeShader(spriteLighting + '\nuniform float uShadow;\nflat out float vLLShadow;\n') + 'void main(void) {'),
            'vTextureCoord = aTextureCoord;', 'vTextureCoord = aTextureCoord; vLLShadow = llSpriteShade(uSpriteRendererPosition, uShadow);'));
    source = editShader(source, 'var init_SpriteRenderer$1=', shader =>
        replaceOnce(replaceOnce(shader, 'uniform float uShadow;', 'flat in float vLLShadow;'),
            'textureSample.rgb   *= uShadow;', 'textureSample.rgb   *= vLLShadow;'));
    source = replaceOnce(source, 'll.useProgram(_program$28);ll.bindVertexArray(_vao);',
        'll.useProgram(_program$28);ll.uniform1f(il.uLLStrength,0);ll.uniform1i(il.uLLDepth,0);globalThis.roLivingLightTerrain?.sprite(ll,il);ll.bindVertexArray(_vao);');
    source = replaceOnce(source, 'a.useProgram(_program$27);a.uniformMatrix4fv(il.uProjectionMat,false,tl);',
        'a.useProgram(_program$27);a.uniform1f(il.uLLStrength,0);a.uniform1i(il.uLLDepth,0);globalThis.roLivingLightTerrain?.sprite(a,il);a.uniformMatrix4fv(il.uProjectionMat,false,tl);');
    return source;
}

export function patchClient(source) {
    if (source.includes(marker)) return source;
    source = patchLighting(patchSkillAndMap(source));
    return marker + '\nglobalThis.roLivingLightSkillBridge = true;\n' + source;
}

async function install(web, backup) {
    const file = join(web, 'Online.js');
    const source = await readFile(file, 'utf8');
    const patched = patchClient(source);
    if (patched === source) {
        console.log('Living Light bridge already installed.');
        return;
    }
    await mkdir(backup, { recursive: false });
    const outputs = [
        ['Online.js', patched],
        ['Online.js.br', brotliCompressSync(patched, { params: { 1: 5 } })],
        ['Online.js.gz', gzipSync(patched)],
    ];
    for (const [name] of outputs) await copyFile(join(web, name), join(backup, name));
    for (const [name, bytes] of outputs) await writeFile(join(web, name + '.living-light'), bytes);
    for (const [name] of outputs) await rename(join(web, name + '.living-light'), join(web, name));
    console.log('Living Light bridge installed in ' + web);
    console.log('Unmodified client files backed up in ' + backup);
}

if (process.argv[2] && process.argv[3]) await install(process.argv[2], process.argv[3]);
