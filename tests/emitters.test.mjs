import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixtureModels, fixtureAnchors, fixturePanel, mapSources, roomCeiling, roomReaches, indoorFloor, zoneLight, windowPanes, groundWindowAnchors } from '../client/emitters.js';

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

test('Payon lanterns emit from their paper panels and replace the paired map light', () => {
    const file = '내부소품/페이욘등.rsm';
    assert.equal(fixtureModels[file], 'lantern');
    const mesh = new Float32Array(918).fill(-20);
    for (let i=0; i<36; i++) mesh.set([3+(i%2),-7+i%2,3+(i%2)],i*9);
    const fixtures = fixtureAnchors(file,'lantern',1,[{1:mesh}],['frame.bmp','pe_r_02 copy.bmp']);
    assert.deepEqual(fixtures[0].world,[3.5,-6.5,3.5]);
    assert.equal(fixtures[0].panel.length,108);
    const lights = [
        {world:[3.5,-12,3.5],rgb:[.7,.8,1],radius:12},
        {world:[1.5,-6,3.5],rgb:[1,.8,.7],radius:4},
    ];
    const [lantern, accent] = mapSources({indoors:true,fixtures,lights});
    assert.deepEqual(lantern.world,fixtures[0].world);
    assert.ok(lantern.color[0] > lantern.color[2]);
    assert.deepEqual(accent.world,lights[1].world);
    assert.equal(accent.kind,undefined);
});

test('a ceiling light overlay clips the original mesh to the emissive atlas region', () => {
    const mesh = [[0,-2,0,0,0],[2,-2,0,1,0],[0,-3,1,0,1]]
        .flatMap(([x,y,z,u,v])=>[x,y,z,0,0,0,u,v,1]);
    const file = 'eclage/천정조명.rsm';
    const texture = 'sample/atlas.bmp';
    const [fixture] = fixtureAnchors(file,'chandelier',1,[{0:mesh}],[texture],s=>s,
        {[file]:[texture,.1,.1,.3,.3]},fixturePanel);
    assert.equal(fixture.panel.length,18);
    assert.ok(Math.abs(fixture.world[0]-.4)<1e-6);
    assert.ok(Math.abs(fixture.world[1]+2.2)<1e-6);
    assert.ok(fixture.panel.filter((_,i)=>i%3===0).every(x=>x>=.19&&x<=.61));
});

test('ceiling fixtures in tall rooms reach the floor from their actual height', () => {
    const altitude={TYPE:{WALKABLE:2,WATER:4},width:()=>10,height:()=>10,cellType:()=>2,cellHeight:()=>0};
    const [source]=mapSources({indoors:true,altitude,fixtures:[{kind:'chandelier',world:[4,-20,4]}]});
    assert.ok(source.radius>40 && source.radius<=46);
    assert.ok(source.power>5);
    assert.deepEqual(source.visualOrigin,[4,-20,4]);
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

test('an authored fill is classified by its room and fixture reach', () => {
    const altitude = {
        TYPE:{WALKABLE:2,WATER:4},width:()=>20,height:()=>20,
        cellType:(x,z)=>x===5||x===6 ? 1 : 2,
    };
    const rgb=[1,.8,.7];
    const [,fill,otherRoom]=mapSources({indoors:true,altitude,
        fixtures:[{kind:'lantern',world:[3.5,-4,5.5]}],
        lights:[{world:[3.5,-6,8.5],rgb,radius:12},{world:[8.5,-6,5.5],rgb,radius:12}]});
    assert.equal(fill.shadows,false);
    assert.ok(fill.power<otherRoom.power);
    assert.equal(otherRoom.shadows,undefined);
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
