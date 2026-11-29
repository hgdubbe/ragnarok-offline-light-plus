import inGameDefaults from '../client/ingame-defaults.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ambientFloor, lightingOptions } from '../client/settings.js';

test('ambient floors select the room and time and blend through twilight',()=>{
    const settings=lightingOptions({indoor_day:30,indoor_night:12,outdoor_day:52,outdoor_night:18});
    assert.equal(ambientFloor(settings,false,12),.30);
    assert.equal(ambientFloor(settings,false,0),.12);
    assert.equal(ambientFloor(settings,true,12),.52);
    assert.equal(ambientFloor(settings,true,0),.18);
    assert.ok(Math.abs(ambientFloor(settings,true,18)-.35)<1e-6);
    assert.ok(ambientFloor(settings,false,5.7)<ambientFloor(settings,false,6.3));
});

test('declared defaults match the live controls and overrides are sanitized',()=>{
    const manifest=JSON.parse(readFileSync(new URL('../mod.json',import.meta.url),'utf8'));
    const options=lightingOptions();
    for (const [key,value] of Object.entries(options)) {
        assert.equal(inGameDefaults[key],value);
    }
    const base=lightingOptions({shadows:50,outdoor_night:24});
    const result=lightingOptions({hour:27,shadows:null,shadow_softness:123,indoor_day:-15,outdoor_night:'bad',unknown:1},base);
    assert.deepEqual(result,{...base,hour:23,shadow_softness:100});
});
