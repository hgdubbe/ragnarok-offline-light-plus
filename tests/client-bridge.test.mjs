import assert from 'node:assert/strict';
import { test } from 'node:test';
import { patchClient, patchSkillAndMap } from '../tools/install-client-bridge.mjs';

test('release bridge emits scheduled target and ground positions and is idempotent', () => {
    const fixture = `
        globalThis.roLivingLightSkillActive = true;
        const events = [];
        const dispatchEvent = event => events.push(event.detail);
        const Renderer = { tick: 100 };
        const EntityManager = { get: id => ({ position: [id, 7, 4] }) };
        const SkillEffect = { 20: { effectId: 29, hitEffectId: 52 } };
        class Effects {
            static spamSkill(a,Ge,tl,el,ll){}
            static spamSkillHit(a,Ge,tl,el){}
            static spamSkillBeforeHit(a,Ge,tl,el){}
            static spamSkillSuccess(a,Ge,tl,el){}
            static spamSkillRelease(a,Ge,tl,el){}
        }
        function onEntityCastSkill(a){const Ge=EntityManager.get(a.AID);const tl=EntityManager.get(a.targetID);if(!Ge)return;}
        function onEntityCastCancel(a){const Ge=EntityManager.get(a.AID);if(Ge){}}
        function mapReady() { MapHooks_default.mapReady(Ge,{name:stripMapExtension(this.currentMap),}); }
        onEntityCastSkill({AID:30, SKID:20, targetID:3, delayTime:600});
        Effects.spamSkillRelease(20, 3, 400, 30);
        Effects.spamSkill(20, 3, null, 450, 30);
        Effects.spamSkillHit(20, 3, 580, 30);
        Effects.spamSkill(20, 3, [12, 14, 2], null, 30);
        onEntityCastCancel({AID:30});
        return events;
    `;
    const patched = patchSkillAndMap(fixture);
    assert.equal(patchClient("/* Living Light client bridge 0.7.1 */"), "/* Living Light client bridge 0.7.1 */");
    assert.throws(() => patchClient('unknown bundle'), /Unsupported client bundle/);
    assert.deepEqual(Function(patched)(), [
        { phase:'cast', skill:20, target:30, position:[30,7,4], tick:100, duration:600 },
        { phase:'cast-release', skill:20, target:30, tick:400 },
        { skill: 20, target: 3, position: [3, 7, 4], tick: 450 },
        { skill: 20, target: 3, position: [3, 7, 4], tick: 580 },
        { skill: 20, target: 3, position: [12, 14, 2], tick: 100 },
        { phase:'cast-cancel', target:30 },
    ]);
    delete globalThis.roLivingLightSkillActive;
    delete globalThis.roLivingLightSkillBridge;
});
