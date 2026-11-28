import assert from 'node:assert/strict';
import { test } from 'node:test';
import { worldPosition, skillLight, sunlightAt } from '../client/index.js';

test('Lightning Bolt emits a short, blue-white light above its target', () => {
    const position = worldPosition([12, 34, 2], 2.5);
    assert.deepEqual(position, [12.5, -4.5, 34.5]);
    const flash = skillLight(20, 0);
    assert.ok(flash.color[2] > flash.color[0]);
    assert.ok(flash.power > 2);
    assert.ok(flash.radius >= 8);
    assert.equal(skillLight(20, 800), null);
    assert.equal(skillLight(0, 0), null);
    assert.ok(skillLight(19, 0).color[0] > skillLight(19, 0).color[2]);
});

test('the day-night path takes its noon azimuth from the map', () => {
    const noon = sunlightAt([.6, -.8, 0], 12);
    const afternoon = sunlightAt([.6, -.8, 0], 16);
    const otherNoon = sunlightAt([0, -.8, .6], 12);
    assert.ok(Math.abs(noon[2]) < 1e-6);
    assert.ok(Math.abs(otherNoon[0]) < 1e-6);
    assert.ok(afternoon[2] > .25);
    assert.ok(sunlightAt([.6, -.8, 0], 0)[0] < 0);
});
