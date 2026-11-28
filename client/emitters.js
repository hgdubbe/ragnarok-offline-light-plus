import { additionalFixtures } from './fixture-catalog.js';

// Luminous regions in shared texture atlases, in the model's UV coordinates.
export const fixtureSurfaces = {
    'dicastes/벽등.rsm': ['dicastes/dic_g07.bmp', .30,.365,.47,.56],
    'dicastes/상급등불.rsm': ['dicastes/dic_h017.bmp', .19,.10,.45,.31],
    'eclage/나무가로등01.rsm': ['eclage/ecl_leaf01.bmp', .746,.127,.994,.224],
    'eclage/왕궁샹들리에.rsm': ['eclage/ecl_in_light2.bmp', .635,.025,.985,.47],
    'eclage/천정조명.rsm': ['eclage/ecl_obj003.bmp', .715,.753,.988,.805],
    '러시아/샹들리에.rsm': ['내부소품/russia_saen copy.bmp', .19,.045,.245,.25],
    '니플헤임/니플헤임-램프1.rsm': ['내부소품/ni_lamp_00.bmp', .01,.71,.105,.88],
    'prontera/prt_k_light_3.rsm': ['prontera/prt_k_06.bmp', .009,.84,.05,.96],
};

export function fixturePanel(groups, textures, decode, surface, height, span) {
    const panel = [];
    for (const [id,mesh] of groups) {
        if (surface && decode(textures[id] ?? '').replaceAll(String.fromCharCode(92),'/').toLowerCase() !== surface[0]) continue;
        for (let i=0; i<mesh.length; i+=27) {
            if (!surface) {
                const ys = [mesh[i+1],mesh[i+10],mesh[i+19]];
                if (Math.abs((ys[0]+ys[1]+ys[2])/3-height) > span) continue;
                for (let j=i; j<i+27; j+=9) panel.push(mesh[j],mesh[j+1],mesh[j+2]);
                continue;
            }
            let polygon = [i,i+9,i+18].map(j=>[mesh[j],mesh[j+1],mesh[j+2],mesh[j+6],mesh[j+7]]);
            for (const [axis,edge,side] of [[3,surface[1],1],[4,surface[2],1],[3,surface[3],-1],[4,surface[4],-1]]) {
                const clipped = [];
                for (let j=0; j<polygon.length; j++) {
                    const a = polygon[j], b = polygon[(j+1)%polygon.length];
                    const da = (a[axis]-edge)*side, db=(b[axis]-edge)*side;
                    if (da >= 0) clipped.push(a);
                    if ((da < 0) !== (db < 0)) clipped.push(a.map((v,k)=>v+(b[k]-v)*da/(da-db)));
                }
                polygon=clipped;
            }
            for (let j=1; j+1<polygon.length; j++) {
                for (const point of [polygon[0],polygon[j],polygon[j+1]]) panel.push(...point.slice(0,3));
            }
        }
    }
    return panel;
}

// Asset paths were checked against map placements in the installed client.
// The worker calculates anchors from the same transformed vertices it draws.
export const fixtureModels = Object.freeze({
    ...additionalFixtures,
    '내부소품/페이욘등.rsm': 'lantern',
    '페이욘/양초.rsm': 'candle',
    '흑마법사방/마법방_촛대1.rsm': 'candle',
    '글래스트/글래스트_촛대1.rsm': 'candle',
    '글래스트/중간촛대1.rsm': 'candle',
    '글래스트/큰 촛대1.rsm': 'candle',
    '라헬/촛대.rsm': 'candle',
    '무명섬/촛대.rsm': 'candle',
    '유노추가/유노_촛대.rsm': 'candle',
    'prontera/prt_k_ojingtorch.rsm': 'torch',
    '모로코/피라밋횃불.rsm': 'torch',
    '페이욘/화로.rsm': 'brazier',
    '해변마을/코모도화로.rsm': 'brazier',
    '해변마을/항아리화로.rsm': 'brazier',
    '중국/중국-화로.rsm': 'brazier',
    '중국/중국-화로02.rsm': 'brazier',
    '아인브로크/화로.rsm': 'brazier',
    '아인브로크/화로2.rsm': 'brazier',
    '지하감옥/지하감옥_화로1.rsm': 'brazier',
    '내부소품/오크화로.rsm': 'brazier',
    'malaya/화산화로.rsm': 'brazier',
    'prontera/fireplace.rsm': 'fireplace',
    '내부소품/벽난로1.rsm': 'fireplace',
    '내부소품/모로크_벽난로.rsm': 'fireplace',
    '사막도시/벽난로.rsm': 'fireplace',
    '휘겔/휘겔_벽난로01.rsm': 'fireplace',
    '라헬/샹들리에.rsm': 'chandelier',
    '무명섬/샹들리에.rsm': 'chandelier',
    '리히타르젠/샹들리에.rsm': 'chandelier',
    '외부소품/가로등01.rsm': 'lamp',
    '외부소품/벽가로등.rsm': 'lamp',
    '프론테라/휘장가로등.rsm': 'lamp',
    '라헬/가로등.rsm': 'lamp',
    '라헬/가로등02.rsm': 'lamp',
    '리히타르젠/가로등01.rsm': 'lamp',
    '리히타르젠/가로등02.rsm': 'lamp',
    '리히타르젠/가로등03.rsm': 'lamp',
    '리히타르젠/가로등04.rsm': 'lamp',
    '리히타르젠/가로등05.rsm': 'lamp',
    '무명섬/가로등.rsm': 'lamp',
    '무명섬/가로등02.rsm': 'lamp',
    '유노추가/유노_가로등.rsm': 'lamp',
    '일본/일본_등불.rsm': 'lamp',
    '흑마법사방/마법방_등불1.rsm': 'lamp',
    '해변마을/코모도램프.rsm': 'lamp',
    'prontera/prt_k_window_1.rsm': 'window',
    'prontera/prt_k_window_2.rsm': 'window',
    'prontera/prt_k_window_3.rsm': 'window',
    '타나토스/창문01.rsm': 'window',
    '타나토스/창문02.rsm': 'window',
});

// Also embedded in the worker. The RSM compiler orders groups by node then
// instance, with nine floats per vertex. Position Y decreases upwards.
export function fixtureAnchors(file, kind, count, meshes, textures, decode, surfaces, panelGeometry) {
    const result = [];
    for (let index = 0; index < count; index++) {
        const groups = [];
        let top = Infinity, bottom = -Infinity;
        for (let group = index; group < meshes.length; group += count) {
            if (kind === 'lantern') {
                const material = textures?.indexOf('pe_r_02 copy.bmp');
                const mesh = meshes[group][material];
                // The first 12 faces of this Payon material are the six paper panels.
                if (mesh?.length !== 918) continue;
                const panel = [];
                const min = [Infinity,Infinity,Infinity], max = [-Infinity,-Infinity,-Infinity];
                for (let v=0; v<12*27; v+=9) {
                    for (let axis=0; axis<3; axis++) {
                        const point = mesh[v+axis];
                        panel.push(point);
                        min[axis] = Math.min(min[axis],point);
                        max[axis] = Math.max(max[axis],point);
                    }
                }
                result.push({file,kind,panel,world:min.map((value,axis)=>(value+max[axis])*.5)});
                continue;
            }
            for (const [id,mesh] of Object.entries(meshes[group])) {
                groups.push([id,mesh]);
                for (let v = 1; v < mesh.length; v += 9) {
                    top = Math.min(top, mesh[v]);
                    bottom = Math.max(bottom, mesh[v]);
                }
            }
        }
        if (!Number.isFinite(top) || bottom - top < .015) continue;
        const ratio = kind === 'fireplace' ? .78 : kind === 'window' ? .5 : kind === 'chandelier' ? .84 : kind === 'lamp' ? .16 : kind === 'lightstrip' ? .5 : 0;
        const height = top + (bottom - top) * ratio;
        let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
        let closest = Infinity;
        for (const [,mesh] of groups) for (let v = 0; v < mesh.length; v += 9) {
            const gap = Math.abs(mesh[v + 1] - height);
            if (gap > closest + .035) continue;
            if (gap < closest - .035) {
                minX = Infinity; maxX = -Infinity; minZ = Infinity; maxZ = -Infinity;
            }
            closest = Math.min(closest, gap);
            minX = Math.min(minX, mesh[v]); maxX = Math.max(maxX, mesh[v]);
            minZ = Math.min(minZ, mesh[v + 2]); maxZ = Math.max(maxZ, mesh[v + 2]);
        }
        const world = [(minX+maxX)/2,height,(minZ+maxZ)/2];
        const axis = maxX-minX >= maxZ-minZ ? 0 : 1;
        if (kind === 'lightstrip') {
            const spread = axis === 0 ? maxX-minX : maxZ-minZ;
            const count = Math.min(5,Math.max(1,Math.ceil(spread/2.2)));
            for (let light=0;light<count;light++) {
                const point = [...world];
                point[axis*2] += spread*((light+.5)/count-.5);
                result.push({file,kind,world:point});
            }
        } else if (kind === 'window') result.push({file,kind,world,axis});
        else if (kind === 'lamp' || kind === 'chandelier') {
            const surface = surfaces?.[file];
            const span = (bottom-top)*(kind === 'lamp' ? .115 : .19);
            let panel = panelGeometry?.(groups,textures,decode,surface,height,span);
            const masked = Boolean(surface && panel?.length);
            if (surface && !panel?.length) panel = panelGeometry?.(groups,textures,decode,null,height,span);
            if (panel?.length) {
                const lo = [Infinity,Infinity,Infinity], hi = [-Infinity,-Infinity,-Infinity];
                for (let v=0; v<panel.length; v++) {
                    const k=v%3;
                    lo[k]=Math.min(lo[k],panel[v]); hi[k]=Math.max(hi[k],panel[v]);
                }
                const center=lo.map((value,k)=>(value+hi[k])*.5);
                const size=hi.map((value,k)=>(value-lo[k])*.5);
                result.push({file,kind,world:center,panel,size,masked});
            } else result.push({file,kind,world});
        } else result.push({file,kind,world});
    }
    return result;
}

// These atlases mix walls, bookshelves and windows. Match the pane center
// in UV space so a bookshelf using the same texture does not become a lamp.
export const windowPanes = Object.freeze({
    '페이욘내부/pe_ju_01.bmp': [[.87,.24],[.12,.74]],
    '프론테라내부/prt_h_w_03.bmp': [[.13,.21],[.13,.72]],
    '프론테라내부/prt_h_w_04.bmp': [[.13,.21],[.13,.66]],
    '프론테라내부/prt_shop_wall02.bmp': [[.12,.35]],
    '프론테라내부/prt_shop_wall03.bmp': [[.62,.35]],
});

export function groundWindowAnchors(ground, panes, decode) {
    const { width, height, textures, tiles, surfaces } = ground;
    const cols = Math.round(Math.sqrt(textures.length));
    const rows = Math.ceil(Math.sqrt(textures.length));
    const atlasWidth = 2 ** Math.ceil(Math.log2(cols*258));
    const atlasHeight = 2 ** Math.ceil(Math.log2(rows*258));
    const lookup = [];
    for (let i=0;i<textures.length;i++) {
        const name = decode(textures[i]).replaceAll(String.fromCharCode(92),'/').toLowerCase();
        if (panes[name]) lookup[i] = panes[name].map(([u,v]) => [
            ((i%cols)*258 + 1 + 256*u)/atlasWidth,
            (Math.floor(i/cols)*258 + 1 + 256*v)/atlasHeight,
        ]);
    }
    if (!lookup.length) return [];
    const result = [];
    function face(index, points, triangles) {
        const tile = tiles[index];
        const coords = tile && lookup[tile.texture];
        if (!coords) return;
        for (const [u,v] of coords) for (const [ia,ib,ic] of triangles) {
            const [ua,va,ub,vb,uc,vc] = [tile['u'+ia],tile['v'+ia],tile['u'+ib],tile['v'+ib],tile['u'+ic],tile['v'+ic]];
            const det = (vb-vc)*(ua-uc)+(uc-ub)*(va-vc);
            if (Math.abs(det) < 1e-12) continue;
            const a = ((vb-vc)*(u-uc)+(uc-ub)*(v-vc))/det;
            const b = ((vc-va)*(u-uc)+(ua-uc)*(v-vc))/det;
            const c = 1-a-b;
            if (Math.min(a,b,c) < -1e-5) continue;
            result.push({kind:'window', axis:points[0][2]===points[1][2] ? 0 : 1,
                world:points[ia-1].map((value,j) => value*a+points[ib-1][j]*b+points[ic-1][j]*c)});
            break;
        }
    }
    for (let z=0;z<height;z++) for (let x=0;x<width;x++) {
        const index=x+z*width, cell=surfaces[index], h=cell.height;
        const x0=x*2,x1=x0+2,z0=z*2,z1=z0+2;
        if (cell.tile_front >= 0 && z+1 < height && lookup[tiles[cell.tile_front]?.texture]) {
            const next=surfaces[index+width].height;
            face(cell.tile_front,[[x0,h[2],z1],[x1,h[3],z1],[x0,next[0],z1],[x1,next[1],z1]],[[3,2,4],[3,2,1]]);
        }
        if (cell.tile_right >= 0 && x+1 < width && lookup[tiles[cell.tile_right]?.texture]) {
            const next=surfaces[index+1].height;
            face(cell.tile_right,[[x1,h[3],z1],[x1,h[1],z0],[x1,next[2],z1],[x1,next[0],z0]],[[2,1,4],[4,3,1]]);
        }
    }
    return result;
}

const fixtureLight = {
    candle:     { color:[1,.55,.23], radius:7, power:3.6, rise:.32, clearance:.16, flicker:.12 },
    torch:      { color:[1,.48,.17], radius:11, power:3.8, rise:.33, clearance:.35, flicker:.14 },
    brazier:    { color:[1,.46,.14], radius:13, power:4.1, rise:.42, clearance:.48, flicker:.16 },
    fireplace:  { color:[1,.43,.14], radius:11, power:3.5, rise:.10, clearance:.45, flicker:.13 },
    lamp:       { color:[1,.80,.51], radius:12, power:3.2, rise:0, clearance:.7, flicker:.025 },
    lantern:    { color:[1,.79,.48], radius:15, power:3.9, rise:0, clearance:1.15, flicker:.035 },
    bonfire:    { color:[1,.48,.15], radius:14, power:4.1, rise:.48, clearance:.50, flicker:.19 },
    crystal:    { color:[.42,.75,1], radius:7, power:1.75, rise:.04, clearance:.35, flicker:.035 },
    lightstrip: { color:[.66,.83,1], radius:6, power:1.4, rise:.01, clearance:.20, flicker:.015, shadows:false },
    chandelier: { color:[1,.70,.37], radius:14, power:3.3, rise:.13, clearance:.6, flicker:.06 },
    window:     { color:[.71,.84,1], radius:13, power:2.5, rise:0, clearance:.30, flicker:0 },
};
// IDs from the release EffectConst table, cross-checked against RSW placements.
const torchEffects = { 47:[1,.58,.22],690:[1,.26,.13],691:[.42,1,.34],696:[.77,.34,1] };
const mapEffectProfiles = {
    45:  [.68,.95,.28,3,.38],    // fireflies
    94:  [.43,.62,1,6,1.05],    // electrical crystals in arena maps
    231: [.56,.74,1,9,1.2], 247:[.69,.84,1,9,1.2], 259:[.59,.73,1,9,1.2], 260:[.48,.68,1,9,1.2],
    307: [.65,.91,.33,5,.64],322:[.53,.83,.45,5,.64],323:[.53,.87,.65,5,.64],324:[.54,.89,.41,5,.70],
    358: [.53,.73,.92,4,.47],    // spectral glow
    561: [.40,.68,1,11,1.55],562:[.51,.71,1,11,1.55],
    650: [.40,.69,1,8,1.08],651:[.47,.82,1,8,1.08],681:[.72,.58,1,7,.85],
    687: [.68,.52,1,8,1.08],688:[.75,.60,1,8,1.08],
    693: [.58,.83,.76,5,.64],694:[.51,.78,1,5,.64],695:[.70,.68,1,5,.64],
    700: [.66,.65,1,7,.85],701:[.55,.81,.88,5,.62],702:[.65,.82,1,5,.62],703:[.76,.88,1,6,.74],
    710: [.44,.89,.37,5,.66],712:[.42,.93,.48,5,.72],
    713: [1,.81,.34,3,.36],714:[1,.81,.34,3,.36],946:[1,.83,.46,3,.36],
    1025:[.72,.60,1,9,1.04],
};
export const mapEmitterIds = Object.keys({...torchEffects,...mapEffectProfiles}).map(Number);
const zoneProfiles = {
    25: { color:[1,.41,.14], radius:8, power:2.3, lift:.8 },       // Firewall
    74: { color:[.39,.73,1], radius:6, power:1.1, lift:1.1 },    // Ice Wall
    138: { color:[1,.46,.15], radius:9, power:2.1, lift:1.1 },   // Fire Pillar
    318: { color:[1,.82,.42], radius:8, power:1.7, lift:1.1 },   // Magnus Exorcismus
    319: { color:[.65,1,.55], radius:7, power:1.2, lift:1 },      // Sanctuary
    728: { color:[1,.29,.12], radius:8, power:1.8, lift:1 },     // Hell Inferno
    920: { color:[1,.46,.15], radius:6, power:1.7, lift:.55 },    // Fire Walk
    926: { color:[.47,.73,1], radius:6, power:1.55, lift:.55 },   // Electric Walk
};
export const zoneLight = effect => zoneProfiles[effect] ?? null;

const isFloor = (altitude, x, z) => {
    if (!altitude || x < 0 || z < 0 || x >= altitude.width() || z >= altitude.height()) return false;
    const type = altitude.cellType(x,z);
    return Boolean((type & altitude.TYPE.WALKABLE) && !(type & altitude.TYPE.WATER));
};

function towardFloor(world, altitude) {
    let nearest, distance = Infinity;
    for (let z = Math.floor(world[2])-3; z <= Math.floor(world[2])+3; z++) {
        for (let x = Math.floor(world[0])-3; x <= Math.floor(world[0])+3; x++) {
            if (!isFloor(altitude,x,z)) continue;
            const dx = x+.5-world[0], dz = z+.5-world[2];
            const gap = Math.hypot(dx,dz);
            if (gap > .18 && gap < distance) { nearest = [dx,dz]; distance = gap; }
        }
    }
    if (!nearest) return null;
    return [world[0]+nearest[0]+.45*nearest[0]/distance, world[1], world[2]+nearest[1]+.45*nearest[1]/distance];
}

export function mapSources(map) {
    const fixtures = [];
    for (const { kind, world, axis, panel, size, masked } of map.fixtures ?? []) {
        const profile = fixtureLight[kind];
        if (!profile || !world?.every(Number.isFinite) || (kind === 'window' && !map.indoors)) continue;
        let anchor = [world[0], world[1] - profile.rise, world[2]];
        if (kind === 'window' || kind === 'fireplace') anchor = towardFloor(anchor, map.altitude);
        if (anchor) {
            let radius = profile.radius, power = profile.power;
            if (kind === 'chandelier') {
                anchor[1] += .30;
                let x=Math.floor(anchor[0]), z=Math.floor(anchor[2]);
                const floor = !isFloor(map.altitude,x,z) && towardFloor(anchor,map.altitude);
                if (floor) { x=Math.floor(floor[0]); z=Math.floor(floor[2]); }
                if (isFloor(map.altitude,x,z)) {
                    const drop = -map.altitude.cellHeight(x,z)-anchor[1];
                    radius = Math.min(46,Math.max(radius,drop*1.9+6));
                    power *= Math.min(2.15,1+Math.max(0,drop-6)*.075);
                }
            }
            const clearance = size ? Math.min(1.65,Math.max(profile.clearance,Math.hypot(...size)+.12)) : profile.clearance;
            fixtures.push({ ...profile, kind, world:anchor, visualOrigin:world, axis, panel, size, masked, radius, power, clearance });
        }
    }
    const authored = (map.lights ?? []).flatMap(({ world, rgb, radius }) => {
        if (!world?.every(Number.isFinite) || !rgb?.every(Number.isFinite) || !(radius > 0) || !rgb.some(v => v > 0)) return [];
        return [{ world, color:rgb, radius:Math.max(1.5,Math.min(44,radius)), power:2.8, flicker:.08 }];
    });
    const distance = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
    const effects = (map.flameEffects ?? []).flatMap(({ id, world }) => {
        if (!world?.every(Number.isFinite)) return [];
        const torch = torchEffects[id];
        if (torch) {
            const existing = fixtures.find(lamp => distance(world,lamp.world) < 1.6 && lamp.flicker > .07);
            if (existing) {
                if (id !== 47) existing.color = torch;
                return [];
            }
            return [{ kind:'flame', world, color:torch, radius:9, power:3.0, flicker:.14, clearance:.3, nativeVisual:true }];
        }
        const profile = mapEffectProfiles[id];
        if (!profile) return [];
        return [{ world, color:profile.slice(0,3), radius:profile[3], power:profile[4], flicker:.14, shadows:false }];
    });
    const distinct = authored.filter(lamp =>
        !fixtures.some(fixture => distance(fixture.world,lamp.world) < 1.6 ||
            fixture.kind === 'lantern' && Math.hypot(fixture.world[0]-lamp.world[0],fixture.world[2]-lamp.world[2]) < .65 &&
            Math.abs(fixture.world[1]-lamp.world[1]) < 8) &&
        !effects.some(effect => effect.kind === 'flame' && distance(effect.world,lamp.world) < 1.6));
    if (map.indoors && map.altitude) {
        const emitters = [...fixtures,...effects].filter(lamp=>lamp.kind && lamp.kind!=='window');
        for (const lamp of distinct) {
            const [x,,z] = lamp.world;
            // A supplemental map light belongs to its fixture's room. Its role
            // does not change when the player crosses a doorway.
            if (emitters.some(fixture=>Math.hypot(fixture.world[0]-x,fixture.world[2]-z)<fixture.radius*.86 &&
                roomReaches(map.altitude,[x-.5,z-.5],fixture.world))) {
                lamp.power *= .24;
                lamp.shadows = false;
            }
        }
    }
    return [...fixtures, ...effects, ...distinct];
}

// A lamp across a solid wall does not count as a source for this room.
export function roomReaches(altitude, player, world) {
    if (!altitude || !player) return true;
    const [x,z] = player;
    const dx = world[0]-x-.5, dz = world[2]-z-.5;
    const steps = Math.ceil(Math.hypot(dx,dz));
    let blocked = 0;
    for (let step=1;step<steps-1;step++) {
        const t = step/steps;
        if (isFloor(altitude,Math.floor(x+.5+dx*t),Math.floor(z+.5+dz*t))) blocked = 0;
        else if (++blocked === 2) return false;
    }
    return true;
}

// Cutaway interior maps sometimes include unenclosed grass or field paths.
export function indoorFloor(map) {
    if (!map.cellTexture || !map.textureNames) return () => true;
    const decoder = new TextDecoder('euc-kr');
    const outside = map.textureNames.map(raw => {
        const name = decoder.decode(Uint8Array.from(raw, chr => chr.charCodeAt(0)&255)) + '/' + raw;
        return /필드바닥|숲속바닥|들판|잔디|\bgrass[_./-]|\bmeadow[_./-]|\bfield[_./-]|\bfloor_grass/i.test(name);
    });
    return (x,z) => {
        const tile = Math.floor(x/2)+Math.floor(z/2)*map.width;
        const texture = map.cellTexture[tile];
        return texture >= 0 && !outside[texture];
    };
}

export function roomCeiling(altitude, player, isIndoorFloor = () => true) {
    if (!player) return null;
    const [px,pz] = player.map(Math.floor);
    if (!isFloor(altitude,px,pz) || !isIndoorFloor(px,pz)) return null;
    const cells = [[px,pz]];
    const seen = new Set([px+','+pz]);
    const height = altitude.cellHeight(px,pz);
    let sumX=0, sumZ=0;
    for (let i=0;i<cells.length;i++) {
        const [x,z] = cells[i];
        sumX+=x; sumZ+=z;
        for (const [nx,nz] of [[x+1,z],[x-1,z],[x,z+1],[x,z-1]]) {
            const key=nx+','+nz;
            if (seen.has(key) || Math.abs(nx-px)>10 || Math.abs(nz-pz)>10) continue;
            if (!isFloor(altitude,nx,nz) || !isIndoorFloor(nx,nz) || Math.abs(altitude.cellHeight(nx,nz)-height) > .8) continue;
            seen.add(key);
            cells.push([nx,nz]);
        }
    }
    if (cells.length < 9) return null;
    const mx=sumX/cells.length, mz=sumZ/cells.length;
    const [x,z] = cells.reduce((best,cell) => Math.hypot(cell[0]-mx,cell[1]-mz) < Math.hypot(best[0]-mx,best[1]-mz) ? cell : best);
    return { kind:'ceiling', world:[x+.5,-altitude.cellHeight(x,z)-4.5,z+.5], radius:13, color:[1,.85,.67], power:1.25, flicker:0 };
}
