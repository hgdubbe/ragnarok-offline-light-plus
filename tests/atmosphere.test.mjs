import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fixtureAtmosphere, visibleFixture } from '../client/fixtures.js';
import { appendSparks } from '../client/electricity.js';

test('window shafts follow the indoor side of the pane and require daylight', () => {
    const pane = {kind:'window', axis:0, world:[3,-3,2], visualOrigin:[3,-3,4], color:[.7,.8,1]};
    const [shaft,halo,spill] = fixtureAtmosphere(pane,1,1);
    assert.deepEqual(shaft.slice(0,3),pane.visualOrigin);
    assert.deepEqual(shaft.slice(5,7),[6,-2]);
    assert.equal(halo[5],5);
    assert.deepEqual(spill.slice(5,7),[6,-6]);
    assert.deepEqual(fixtureAtmosphere(pane,1,1,0).map(shape=>shape[5]),[6,6]);
    assert.deepEqual(fixtureAtmosphere(pane,.1,0).map(shape => shape[5]),[5]);
    assert.deepEqual(fixtureAtmosphere({...pane,axis:1,world:[5,-3,4]},1,1)[0].slice(5,7),[6,1]);
    for (const kind of ['ceiling',undefined]) {
        assert.equal(visibleFixture({...pane,kind},1),null);
        assert.deepEqual(fixtureAtmosphere({...pane,kind},1,1),[]);
    }
    const lantern = {...pane,kind:'lantern',panel:[0,0,0,1,0,0,0,1,0]};
    assert.equal(visibleFixture(lantern,1),null);
    const [lanternHalo, paper] = fixtureAtmosphere(lantern,1,1);
    assert.equal(lanternHalo[5],5);
    assert.equal(paper.panel,lantern.panel);
});

test('electrical particles travel inward on charge and outward at impact', () => {
    const origin = [0,0,0];
    for (const charging of [true,false]) {
        const segments = [];
        const duration = 500;
        const age = 145;
        appendSparks(segments,origin,age,duration,charging,1,7);
        assert.ok(segments.length >= 10);
        for (let i=0; i<segments.length; i+=2) {
            const [x,,z] = segments[i];
            const [mx,,mz,,,,,,dx,,dz] = segments[i+1];
            assert.ok(charging ? Math.hypot(mx+dx,mz+dz)<Math.hypot(x,z) :
                Math.hypot(mx+dx,mz+dz)>Math.hypot(x,z));
        }
        const expired = [];
        appendSparks(expired,origin,duration,duration,charging,1,7);
        assert.deepEqual(expired,[]);
    }
});
