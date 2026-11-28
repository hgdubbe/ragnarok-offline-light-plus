import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixtureModels, fixtureAnchors, mapSources, roomCeiling, roomReaches, indoorFloor, zoneLight, windowPanes, groundWindowAnchors } from '../client/emitters.js';

test('Payon candle anchors follow the mesh wick, not the RSW placement origin', () => {
    const file = '페이욘/양초.rsm';
    assert.equal(fixtureModels[file], 'candle');
    const vertices = [[12,0,5],[14,0,7],[13,-2,6],[13,-2,6]].flatMap(v => [...v,0,0,0,0,0,0]);
    const fixture = fixtureAnchors(file, 'candle', 1, [{0: vertices}])[0];
    assert.deepEqual(fixture.world, [13,-2,6]);
    const sources = mapSources({ fixtures: [fixture], lights: [{ world: [13,-2.2,6], rgb: [.7,.5,.2], radius: 5 }] });
    assert.equal(sources.length, 1);
    assert.deepEqual(sources[0].world, [13,-2.32,6]);
    assert.equal(sources[0].kind, 'candle');
});

test('an empty enclosed room gets a ceiling emitter centered over floor', () => {
    const altitude = {
        TYPE: { WALKABLE: 2, WATER: 4 },
        width: () => 20, height: () => 20, cellHeight: () => 2,
        cellType(x,z) { return x>=4 && x<=10 && z>=5 && z<=11 ? 2 : 1; },
    };
    assert.deepEqual(roomCeiling(altitude,[5,6,2]).world, [7.5,-6.5,8.5]);
});

test('only unmodeled overhead map lights above indoor floor get ceiling bodies', () => {
    const lights = [
        {world:[3.5,-6,3.5],rgb:[.7,.8,1],radius:12},
        {world:[3.5,-1,4.5],rgb:[1,.8,.7],radius:5},
        {world:[1.5,-6,3.5],rgb:[1,.8,.7],radius:12},
    ];
    const altitude = {TYPE:{WALKABLE:2,WATER:4},width:()=>10,height:()=>10,cellType:()=>2,cellHeight:()=>0};
    const map = {indoors:true, lights, altitude, width:5, cellTexture:new Int16Array(25),
        textureNames:['wood.bmp','grass_01.bmp']};
    map.cellTexture[5]=1;
    const sources = mapSources(map);
    assert.deepEqual(sources.map(source=>source.visualKind),['ceiling',undefined,undefined]);
    assert.deepEqual(sources[0].visualOrigin,[3.5,-5,3.5]);
    assert.deepEqual(sources[0].world,lights[0].world);
    const modeled = mapSources({...map, fixtures:[{kind:'chandelier',world:[3.5,-4,3.5]}]});
    assert.equal(modeled.filter(source=>source.visualKind).length,0);
});

test('a Firewall zone uses a warm sustained profile and nonluminous effects have no profile', () => {
    const fire = zoneLight(25);
    assert.ok(fire.color[0]>fire.color[2]);
    assert.equal(zoneLight(44), null);
});

test('a window atlas emits only from the face that contains the pane', () => {
    const name = '프론테라내부/prt_h_w_04.bmp';
    const uv = value => (1 + value*256)/512;
    const face = (u1,u2) => ({
        texture:0, u1:uv(u1), u2:uv(u2), u3:uv(u1), u4:uv(u2),
        v1:uv(.5), v2:uv(.5), v3:uv(0), v4:uv(0),
    });
    const ground = {
        width:2, height:2, textures:[name], tiles:[face(0,.25), face(.25,.5)],
        surfaces:[
            {height:[0,0,0,0], tile_front:0, tile_right:-1},
            {height:[0,0,0,0], tile_front:1, tile_right:-1},
            {height:[-4,-4,-4,-4], tile_front:-1, tile_right:-1},
            {height:[-4,-4,-4,-4], tile_front:-1, tile_right:-1},
        ],
    };
    const anchors = groundWindowAnchors(ground, windowPanes, path => path);
    assert.equal(anchors.length, 1);
    assert.equal(anchors[0].kind, 'window');
    const [x,y,z] = anchors[0].world;
    assert.ok(Math.abs(x-1.04)<1e-5 && Math.abs(y+2.32)<1e-5 && z===2);
});

test('a nearby light across a blocked passage does not suppress ceiling light', () => {
    const altitude = {
        TYPE:{WALKABLE:2,WATER:4}, width:()=>20, height:()=>20,
        cellType:(x,z) => x===5 || x===6 ? 1 : 2,
    };
    assert.equal(roomReaches(altitude,[3,5,0],[10.5,-3,5.5]),false);
    assert.equal(roomReaches(altitude,[3,5,0],[3.5,-3,10.5]),true);
});

test('ceiling fixtures ignore exterior terrain in a cutaway interior map', () => {
    const textures = new Int16Array(4*4).fill(0);
    for (let row=0;row<4;row++) textures[row*4]=1;
    const eligible = indoorFloor({width:4,cellTexture:textures,textureNames:['wood.bmp','grass_01.bmp']});
    const altitude={TYPE:{WALKABLE:2,WATER:4},width:()=>8,height:()=>8,cellHeight:()=>0,cellType:()=>2};
    assert.equal(roomCeiling(altitude,[0,2,0],eligible),null);
    const result=roomCeiling(altitude,[3,2,0],eligible);
    assert.ok(result.world[0]>=2 && result.world[0]<8);
});
