const VERTEX = `#version 300 es
precision highp float;
in vec2 aCorner;
in vec3 aPoint;
in vec3 aStyle;
in vec3 aTint;
uniform mat4 uView, uProjection;
out vec2 vCorner;
out vec3 vStyle, vTint;
void main() {
    gl_Position = uProjection*uView*vec4(aPoint,1.0);
    gl_Position.z -= .000025*float(aStyle.x == 3.0 || aStyle.x == 5.0 || aStyle.x == 8.0)*gl_Position.w;
    vCorner = aCorner;
    vStyle = aStyle;
    vTint = aTint;
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 vCorner;
in vec3 vStyle, vTint;
uniform float uTime;
out vec4 fragColor;
void main() {
    vec2 p = vCorner;
    float strength = vStyle.z;
    int kind = int(vStyle.x+.5);
    if (kind == 1) {
        // The base stays on the wick. The tip bends and changes height.
        float t = clamp((p.y + 1.0)*.5,0.0,1.0);
        float phase = uTime*8.0 + vStyle.y;
        float tip = .89 + .075*sin(phase*1.3) + .025*sin(phase*2.5);
        float bend = t*t*(.21*sin(phase) + .11*sin(phase*1.9));
        float width = max(.015, .78*pow(max(0.0,1.0-t/tip),.8)*smoothstep(0.0,.19,t));
        float outer = (1.0-smoothstep(width*.74,width+.058,abs(p.x-bend))) *
            smoothstep(0.01,.12,t) * (1.0-smoothstep(tip-.065,tip,t));
        float inner = 1.0-smoothstep(.18,.68,length(vec2((p.x-bend)*1.8,(t-.37)*2.15)));
        vec3 fire = mix(vTint*.92,vec3(1.0,.98,.79),inner);
        fragColor = vec4(fire,outer*strength);
    } else if (kind == 3) {
        vec2 q = abs(p);
        float glass = 1.0-smoothstep(.83,1.0,max(q.x,q.y));
        float mullion = .70+.30*smoothstep(.019,.07,min(abs(p.x),abs(p.y+.22)));
        fragColor = vec4(mix(vTint,vec3(1.0,.98,.93),.68),glass*mullion*strength);
    } else if (kind == 5) {
        float radial = dot(p,p);
        float fade = max(0.0,1.0-radial);
        float core = exp(-radial*13.0);
        fragColor = vec4(mix(vTint,vec3(1,.96,.82),.30*core),
            strength*fade*fade*(.48+.52*core));
    } else if (kind == 6) {
        float t = p.y*.5+.5;
        float width = 1.0-smoothstep(.08,1.0,abs(p.x));
        float falloff = smoothstep(0.0,.12,t)*(1.0-smoothstep(.22,1.0,t));
        fragColor = vec4(vTint,strength*width*falloff);
    } else if (kind == 7) {
        float core = 1.0-smoothstep(.09,.51,abs(p.x));
        float edge = 1.0-smoothstep(.25,1.0,abs(p.x));
        fragColor = vec4(mix(vec3(.23,.59,1.0),vec3(.89,.97,1.0),core),strength*edge);
    } else if (kind == 8) {
        fragColor = vec4(mix(vTint,vec3(1.0,.98,.83),.62),strength);
    } else {
        float radial = length(vec2(p.x,p.y*1.25));
        float housing = 1.0-smoothstep(.87,.98,radial);
        float glass = 1.0-smoothstep(.46,.77,radial);
        vec3 metal = vec3(.23,.18,.135);
        vec3 filament = mix(vTint,vec3(1.0,.98,.89),max(0.0,1.0-radial));
        fragColor = vec4(mix(metal,filament,glass*strength),housing*.94);
    }
    if (fragColor.a < .003) discard;
}`;

const shapes = {
    candle:[1,.13,.24], torch:[1,.28,.50], brazier:[1,.42,.61], fireplace:[1,.48,.56],
    flame:[1,.25,.48], bonfire:[1,.56,.78], forge:[1,.46,.58],
    lamp:[2,.22,.28], chandelier:[2,.34,.25], lantern:[2,.52,.55], crystal:[2,.30,.43],
    lightstrip:[2,.19,.17], window:[3,.30,.68],
};

export function visibleFixture(lamp, brightness) {
    const shape = shapes[lamp.kind];
    if (!shape || lamp.nativeVisual || ['lamp','lantern','chandelier'].includes(lamp.kind) || !(brightness > .02)) return null;
    const [kind,width,height] = shape;
    const base = lamp.visualOrigin ?? lamp.world;
    const world = kind === 1 ? [base[0],base[1]-height*.82,base[2]] : base;
    const phase = lamp.world[0]*3.7 + lamp.world[2]*1.17;
    const orientation = kind === 3 ? (lamp.axis ?? 0) + 1 : kind === 1 ? phase : 0;
    return [...world,width,height,kind,orientation,Math.min(1,brightness),...lamp.color];
}

export function fixtureAtmosphere(lamp, brightness, daylight, glow = 1) {
    const shape = shapes[lamp.kind];
    if (!shape || brightness <= .02) return [];
    const [kind,width,height] = shape;
    const base = lamp.visualOrigin ?? lamp.world;
    const y = kind === 1 ? base[1]-height*.9 : base[1];
    const spread = lamp.size ? Math.min(1.6,Math.hypot(lamp.size[0],lamp.size[2])) : 0;
    const halo = glow > 0 ? [[base[0],y,base[2],Math.max(.54,width*2.55,spread*1.75),Math.max(.56,height*1.80,spread),
        5,0,.225*brightness*glow,...lamp.color]] : [];
    if (lamp.panel?.length) {
        const opacity = lamp.kind === 'lantern' || lamp.masked ? .72 : .43;
        return [...halo,{panel:lamp.panel,strength:opacity*brightness,color:lamp.color}];
    }
    if (kind !== 3 || daylight <= .07 || !lamp.visualOrigin) return halo;
    const axis = (lamp.axis ?? 0) === 0 ? 2 : 0;
    const offset = lamp.world[axis]-base[axis];
    if (Math.abs(offset) < .08) return halo;
    const direction = Math.sign(offset)*(axis === 0 ? 1 : 2);
    const shaft = [...base,width,5.2,6,direction,.12*daylight*brightness,...lamp.color];
    const spill = [...base,width*.92,4.3,6,Math.sign(direction)*(4+Math.abs(direction)),
        .055*daylight*brightness,...lamp.color];
    return [shaft,...halo,spill];
}

export function createFixtureRenderer() {
    let program, buffer, vao, vertices = new Float32Array(0);
    const corners = [[-1,-1],[1,-1],[-1,1],[-1,1],[1,-1],[1,1]];
    return {
        draw(ctx, bodies, seconds, additive = false) {
            if (!bodies.length) return;
            const { gl } = ctx;
            const oldVAO=gl.getParameter(gl.VERTEX_ARRAY_BINDING);
            const oldBuffer=gl.getParameter(gl.ARRAY_BUFFER_BINDING);
            program ??= ctx.createProgram(VERTEX,FRAGMENT);
            const {attribute:a,uniform:u}=program;
            if (!vao) {
                vao=gl.createVertexArray();
                buffer=gl.createBuffer();
                gl.bindVertexArray(vao);
                gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
                for (const [slot,count,offset] of [[a.aPoint,3,0],[a.aCorner,2,3],[a.aStyle,3,5],[a.aTint,3,8]]) {
                    gl.enableVertexAttribArray(slot);
                    gl.vertexAttribPointer(slot,count,gl.FLOAT,false,44,offset*4);
                }
            }
            const used = bodies.reduce((length,body)=>length+(body.panel ? body.panel.length/3*11 : 66),0);
            if (vertices.length < used) vertices = new Float32Array(used*2);
            const view = ctx.modelView;
            const right = Math.hypot(view[0],view[8]) || 1;
            let index = 0;
            for (const body of bodies) {
                if (body.panel) {
                    const {panel,strength,color:[r,g,b]} = body;
                    for (let v=0; v<panel.length; v+=3) {
                        vertices.set([panel[v],panel[v+1],panel[v+2],0,0,8,0,strength,r,g,b],index);
                        index += 11;
                    }
                    continue;
                }
                const [x,y,z,width,height,kind,direction,strength,r,g,b] = body;
                let sx = view[0]/right, sy = 0, sz = view[8]/right;
                if (kind === 3) {
                    sx = Number(direction === 1);
                    sz = Number(direction === 2);
                } else if (kind === 7) {
                    sx = view[6]*b-view[10]*g;
                    sy = view[10]*r-view[2]*b;
                    sz = view[2]*g-view[6]*r;
                    const length = Math.hypot(sx,sy,sz) || 1;
                    sx /= length;
                    sy /= length;
                    sz /= length;
                }
                for (const [cx,cy] of corners) {
                    const t = (cy+1)*.5;
                    let px = x+sx*cx*width, py = y-cy*height, pz = z+sz*cx*width;
                    if (kind === 6) {
                        const axis = Math.abs(direction);
                        const dx = axis%4 === 1 ? Math.sign(direction) : 0;
                        const dz = axis%4 === 2 ? Math.sign(direction) : 0;
                        const span = cx*width*(.82+1.78*t);
                        px = x+dx*(.06+height*t)+(axis<4 ? dz*span : 0);
                        py = y+height*.65*t+(axis>4 ? span : 0);
                        pz = z+dz*(.06+height*t)-(axis<4 ? dx*span : 0);
                    } else if (kind === 7) {
                        px += r*t;
                        py = y+g*t+sy*cx*width;
                        pz += b*t;
                    }
                    vertices[index++] = px;
                    vertices[index++] = py;
                    vertices[index++] = pz;
                    vertices[index++] = cx;
                    vertices[index++] = cy;
                    vertices[index++] = kind;
                    vertices[index++] = direction;
                    vertices[index++] = strength;
                    vertices[index++] = r;
                    vertices[index++] = g;
                    vertices[index++] = b;
                }
            }
            const blend=gl.isEnabled(gl.BLEND), cull=gl.isEnabled(gl.CULL_FACE), depth=gl.isEnabled(gl.DEPTH_TEST);
            const mask=gl.getParameter(gl.DEPTH_WRITEMASK);
            const blendState=[gl.BLEND_SRC_RGB,gl.BLEND_DST_RGB,gl.BLEND_SRC_ALPHA,gl.BLEND_DST_ALPHA].map(key=>gl.getParameter(key));
            const equations=[gl.BLEND_EQUATION_RGB,gl.BLEND_EQUATION_ALPHA].map(key=>gl.getParameter(key));
            gl.enable(gl.DEPTH_TEST);
            gl.depthMask(false);
            gl.disable(gl.CULL_FACE);
            gl.enable(gl.BLEND);
            gl.blendEquation(gl.FUNC_ADD);
            if (additive) gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE,gl.ZERO,gl.ONE);
            else gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
            gl.useProgram(program);
            gl.uniformMatrix4fv(u.uView,false,ctx.modelView);
            gl.uniformMatrix4fv(u.uProjection,false,ctx.projection);
            gl.uniform1f(u.uTime,seconds);
            gl.bindVertexArray(vao);
            gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
            gl.bufferData(gl.ARRAY_BUFFER,vertices.subarray(0,used),gl.STREAM_DRAW);
            gl.drawArrays(gl.TRIANGLES,0,used/11);
            gl.bindVertexArray(oldVAO);
            gl.bindBuffer(gl.ARRAY_BUFFER,oldBuffer);
            gl.blendEquationSeparate(...equations);
            gl.blendFuncSeparate(...blendState);
            if (!blend) gl.disable(gl.BLEND);
            if (cull) gl.enable(gl.CULL_FACE);
            if (!depth) gl.disable(gl.DEPTH_TEST);
            gl.depthMask(mask);
        },
        free(gl) {
            if (program) gl.deleteProgram(program);
            if (buffer) gl.deleteBuffer(buffer);
            if (vao) gl.deleteVertexArray(vao);
            program = buffer = vao = null;
        },
    };
}
