import { readFile, writeFile, mkdir, copyFile, rename } from 'node:fs/promises';
import { join } from 'node:path';
import { brotliCompressSync, gzipSync } from 'node:zlib';
import { fixtureModels, fixtureAnchors, fixturePanel, fixtureSurfaces, windowPanes, groundWindowAnchors, mapEmitterIds } from '../client/emitters.js';

const marker = '/* Living Light client bridge 0.7.1 */';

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
            'tl || EntityManager.get(SkillEffect[a].effectId ? Ge : ll)?.position', 'el ?? Renderer.tick'));
    source = replaceOnce(source, beforeHit, beforeHit +
        deliver('SkillEffect[a]?.hitEffectId', 'EntityManager.get(Ge)?.position', 'tl ?? Renderer.tick'));
    const before = 'static spamSkillBeforeHit(a,Ge,tl,el){';
    source = replaceOnce(source, before, before +
        deliver('a === 84 && SkillEffect[a]?.beforeHitEffectId', 'EntityManager.get(Ge)?.position', 'tl ?? Renderer.tick'));
    const success = 'static spamSkillSuccess(a,Ge,tl,el){';
    source = replaceOnce(source, success, success +
        deliver('SkillEffect[a]?.successEffectId || SkillEffect[a]?.successEffectIdOnCaster',
            'EntityManager.get(SkillEffect[a].successEffectId ? Ge : el)?.position', 'tl ?? Renderer.tick'));
    const release = 'static spamSkillRelease(a,Ge,tl,el){';
    source = replaceOnce(source, release, release +
        `if (globalThis.roLivingLightSkillActive) dispatchEvent(new CustomEvent("ragnarok-living-light:skill-effect", {
            detail: {phase:"cast-release", skill:a, target:el, tick:tl ?? Renderer.tick}
        }));` +
        deliver('a === 15 && SkillEffect[a]?.releaseEffectId',
            'EntityManager.get(el)?.position', 'tl ?? Renderer.tick'));
    const cast = 'function onEntityCastSkill(a){const Ge=EntityManager.get(a.AID);const tl=EntityManager.get(a.targetID);if(!Ge)return;';
    source = replaceOnce(source, cast, cast + `
        if (globalThis.roLivingLightSkillActive && a.delayTime > 0) dispatchEvent(new CustomEvent("ragnarok-living-light:skill-effect", {
            detail: {phase:"cast", skill:a.SKID, target:a.AID, position:Array.from(Ge.position), tick:Renderer.tick, duration:a.delayTime}
        }));
    `);
    const cancel = 'function onEntityCastCancel(a){const Ge=EntityManager.get(a.AID);if(Ge){';
    source = replaceOnce(source, cancel, cancel + `
        if (globalThis.roLivingLightSkillActive) dispatchEvent(new CustomEvent("ragnarok-living-light:skill-effect", {
            detail: {phase:"cast-cancel", target:a.AID}
        }));
    `);
    source = replaceOnce(source, beforeMap, beforeMap + `
        indoors: DB.isIndoor(this.currentMap),
        terrainFixtures: a.livingLightWindows,
        flameEffects: this.effects.filter(effect => ${JSON.stringify(mapEmitterIds)}.includes(effect.id)).map(effect => ({
            id: effect.id, world: [effect.pos[0] + a.width, effect.pos[1] - 1, effect.pos[2] + a.height]
        })),
    `);
    return source;
}

function patchNativeEmitters(source) {
    const wake = 'EffectManager.spam(sl)}static spamSkill(a,Ge,tl,el,ll){';
    source = replaceOnce(source, wake, `EffectManager.spam(sl);
        if (globalThis.roLivingLightSkillActive) dispatchEvent(new CustomEvent("ragnarok-living-light:skill-effect", {
            detail: {phase:"zone-on", effect:il, target:el, position:sl.position}
        }));
    }static spamSkill(a,Ge,tl,el,ll){`);
    source = replaceOnce(source, 'function onSkillDisapear(a){EffectManager.remove(null,a.AID);',
        `function onSkillDisapear(a){
            if (globalThis.roLivingLightSkillActive) dispatchEvent(new CustomEvent("ragnarok-living-light:skill-effect", {
                detail: {phase:"zone-off", target:a.AID}
            }));
            EffectManager.remove(null,a.AID);`);
    return replaceOnce(source, 'function onModelsComplete(a){Models_default.init(Renderer.getContext(),a)}',
        'function onModelsComplete(a){Models_default.init(Renderer.getContext(),a);globalThis.roLivingLightFixtures?.(a.livingLightFixtures)}');
}

export function patchWorker(source) {
    if (source.includes(marker)) return source;
    const start = 'compileModels(e){let t,r,n,a,i;let s,o,c;let f;';
    const ground = 'const a=e.compile(n.water.level,n.water.waveHeight);';
    source = replaceOnce(source, ground, ground +
        `a.livingLightWindows = (${groundWindowAnchors.toString()})(e,${JSON.stringify(windowPanes)},decodeName);`);
    source = replaceOnce(source, start, start + `
        const fixtureKinds = ${JSON.stringify(fixtureModels)};
        const anchors = ${fixtureAnchors.toString()};
        const surfaces = ${JSON.stringify(fixtureSurfaces)};
        const panelGeometry = ${fixturePanel.toString()};
        this._livingLightFixtures = [];
    `);
    source = replaceOnce(source, 'if(p&&p.has(g)){const r=e[t].box;', `
        const fixture = e[t];
        const kind = fixtureKinds[g];
        s = null;
        if (kind) {
            const animated = fixture.hasAnimation?.();
            const compiled = animated ? fixture.compileAtFrame(0) : fixture.compile();
            this._livingLightFixtures.push(...anchors(g,kind,fixture.instances.length,compiled.meshes,compiled.textures,decodeName,surfaces,panelGeometry));
            if (!animated) s = compiled;
        }
        if(p&&p.has(g)){const r=e[t].box;
    `);
    source = replaceOnce(source, 's=e[t].compile();o=s.meshes;', 's??=e[t].compile();o=s.meshes;');
    source = replaceOnce(source, 'this.ondata("MAP_MODELS",{buffer:d,infos:l})',
        'this.ondata("MAP_MODELS",{buffer:d,infos:l,livingLightFixtures:this._livingLightFixtures})');
    return marker + '\n' + source;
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
    const ground = 'function render$14(a,Ge,tl,el,ll,il){';
    source = replaceOnce(source, ground, `
        function llDrawGroundDepth(gl, program) {
            if (!_buffer$21 || !_textureAtlas) return;
            const {aPosition,aTextureCoord}=program.attribute;
            gl.bindBuffer(gl.ARRAY_BUFFER,_buffer$21);
            gl.enableVertexAttribArray(aPosition);
            gl.enableVertexAttribArray(aTextureCoord);
            gl.vertexAttribPointer(aPosition,3,gl.FLOAT,false,48,0);
            gl.vertexAttribPointer(aTextureCoord,2,gl.FLOAT,false,48,24);
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D,_textureAtlas);
            gl.drawArrays(gl.TRIANGLES,0,_vertCount$1);
            gl.disableVertexAttribArray(aPosition);
            gl.disableVertexAttribArray(aTextureCoord);
        }
    ` + ground);
    source = replaceOnce(source, 'sl.drawModelsDepth=Ge=>Models_default.renderDepth(a,Ge);',
        'sl.drawModelsDepth=Ge=>Models_default.renderDepth(a,Ge);sl.drawGroundDepth=Ge=>llDrawGroundDepth(a,Ge);');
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
    source = patchLighting(patchNativeEmitters(patchSkillAndMap(source)));
    return marker + '\nglobalThis.roLivingLightSkillBridge = true;\n' + source;
}

async function install(web, backup, clean) {
    const changes = [];
    for (const [name, patch] of [['Online.js', patchClient], ['ThreadEventHandler.js', patchWorker]]) {
        const installed = await readFile(join(web,name),'utf8');
        if (installed.startsWith(marker)) continue;
        const source = installed.startsWith('/* Living Light client bridge') && clean
            ? await readFile(join(clean,name),'utf8') : installed;
        if (source.startsWith('/* Living Light client bridge')) throw new Error('Pass the unmodified 1.8.5 client directory when upgrading the bridge.');
        const patched = patch(source);
        changes.push([name,patched], [name+'.br',brotliCompressSync(patched,{params:{1:5}})], [name+'.gz',gzipSync(patched)]);
    }
    if (!changes.length) {
        console.log('Living Light bridge already installed.');
        return;
    }
    await mkdir(backup, { recursive: false });
    for (const [name] of changes) await copyFile(join(web,name),join(backup,name));
    for (const [name,bytes] of changes) await writeFile(join(web,name+'.living-light'),bytes);
    const installed = [];
    try {
        for (const [name] of changes) {
            await rename(join(web,name+'.living-light'),join(web,name));
            installed.push(name);
        }
    } catch (error) {
        for (const name of installed) await copyFile(join(backup,name),join(web,name));
        throw error;
    }
    console.log('Living Light bridge installed in ' + web);
    console.log('Previous client files backed up in ' + backup);
}

if (process.argv[2] && process.argv[3]) await install(process.argv[2], process.argv[3], process.argv[4]);
