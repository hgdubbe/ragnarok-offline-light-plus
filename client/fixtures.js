const VERTEX = `#version 300 es
precision highp float;
in vec2 aCorner;
in vec3 aOrigin;
in vec2 aSize;
in vec3 aStyle;
in vec3 aTint;
uniform mat4 uView, uProjection;
out vec2 vCorner;
flat out vec3 vStyle, vTint;
void main() {
    vec3 side = vec3(uView[0][0], 0.0, uView[2][0]);
    if (aStyle.x == 3.0 && aStyle.y == 1.0) side = vec3(1.0,0.0,0.0);
    if (aStyle.x == 3.0 && aStyle.y == 2.0) side = vec3(0.0,0.0,1.0);
    side /= max(length(side), .0001);
    vec3 point = aOrigin + side*aCorner.x*aSize.x - vec3(0.0,aCorner.y*aSize.y,0.0);
    gl_Position = uProjection*uView*vec4(point,1.0);
    if (aStyle.x == 3.0) gl_Position.z -= .000025*gl_Position.w;
    vCorner = aCorner;
    vStyle = aStyle;
    vTint = aTint;
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 vCorner;
flat in vec3 vStyle, vTint;
uniform float uTime;
out vec4 fragColor;
void main() {
    vec2 p = vCorner;
    float strength = vStyle.z;
    if (vStyle.x == 1.0) {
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
    } else if (vStyle.x == 3.0) {
        vec2 q = abs(p);
        float glass = 1.0-smoothstep(.83,1.0,max(q.x,q.y));
        float mullion = .70+.30*smoothstep(.019,.07,min(abs(p.x),abs(p.y+.22)));
        fragColor = vec4(mix(vTint,vec3(1.0,.98,.93),.68),glass*mullion*strength);
    } else {
        float radial = length(vec2(p.x,p.y*1.25));
        float housing = 1.0-smoothstep(.87,.98,radial);
        float glass = 1.0-smoothstep(.46,.77,radial);
        vec3 metal = vec3(.23,.18,.135);
        vec3 filament = mix(vTint,vec3(1.0,.98,.89),max(0.0,1.0-radial));
        fragColor = vec4(mix(metal,filament,glass*strength),housing*.94);
    }
    if (fragColor.a < .025) discard;
}`;

const shapes = {
    candle:[1,.13,.24], torch:[1,.28,.50], brazier:[1,.42,.61], fireplace:[1,.48,.56],
    flame:[1,.25,.48], bonfire:[1,.56,.78], forge:[1,.46,.58],
    lamp:[2,.22,.28], chandelier:[2,.34,.25], ceiling:[2,.60,.24], crystal:[2,.30,.43],
    lightstrip:[2,.19,.17], window:[3,.30,.68],
};

export function visibleFixture(lamp, brightness) {
    const shape = shapes[lamp.kind];
    if (!shape || lamp.nativeVisual || !(brightness > .02)) return null;
    const [kind,width,height] = shape;
    const base = lamp.visualOrigin ?? lamp.world;
    const world = kind === 1 ? [base[0],base[1]-height*.82,base[2]] : base;
    const phase = lamp.world[0]*3.7 + lamp.world[2]*1.17;
    const orientation = kind === 3 ? (lamp.axis ?? 0) + 1 : kind === 1 ? phase : 0;
    return [...world,width,height,kind,orientation,Math.min(1,brightness),...lamp.color];
}

export function createFixtureRenderer() {
    let program, quad, instances;
    return {
        draw(ctx, bodies, seconds) {
            if (!bodies.length) return;
            const { gl } = ctx;
            program ??= ctx.createProgram(VERTEX,FRAGMENT);
            if (!quad) {
                quad=gl.createBuffer();
                gl.bindBuffer(gl.ARRAY_BUFFER,quad);
                gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
                instances=gl.createBuffer();
            }
            const {attribute:a,uniform:u}=program;
            const blend=gl.isEnabled(gl.BLEND), cull=gl.isEnabled(gl.CULL_FACE), depth=gl.isEnabled(gl.DEPTH_TEST);
            const mask=gl.getParameter(gl.DEPTH_WRITEMASK);
            const blendState=[gl.BLEND_SRC_RGB,gl.BLEND_DST_RGB,gl.BLEND_SRC_ALPHA,gl.BLEND_DST_ALPHA].map(key=>gl.getParameter(key));
            const equations=[gl.BLEND_EQUATION_RGB,gl.BLEND_EQUATION_ALPHA].map(key=>gl.getParameter(key));
            gl.enable(gl.DEPTH_TEST);
            gl.depthMask(false);
            gl.disable(gl.CULL_FACE);
            gl.enable(gl.BLEND);
            gl.blendEquation(gl.FUNC_ADD);
            gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
            gl.useProgram(program);
            gl.uniformMatrix4fv(u.uView,false,ctx.modelView);
            gl.uniformMatrix4fv(u.uProjection,false,ctx.projection);
            gl.uniform1f(u.uTime,seconds);
            gl.bindBuffer(gl.ARRAY_BUFFER,quad);
            gl.enableVertexAttribArray(a.aCorner);
            gl.vertexAttribPointer(a.aCorner,2,gl.FLOAT,false,0,0);
            gl.bindBuffer(gl.ARRAY_BUFFER,instances);
            gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(bodies.flat()),gl.STREAM_DRAW);
            for (const [slot,count,offset] of [[a.aOrigin,3,0],[a.aSize,2,3],[a.aStyle,3,5],[a.aTint,3,8]]) {
                gl.enableVertexAttribArray(slot);
                gl.vertexAttribPointer(slot,count,gl.FLOAT,false,44,offset*4);
                gl.vertexAttribDivisor(slot,1);
            }
            gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,bodies.length);
            for (const slot of [a.aOrigin,a.aSize,a.aStyle,a.aTint]) {
                gl.vertexAttribDivisor(slot,0);
                gl.disableVertexAttribArray(slot);
            }
            gl.disableVertexAttribArray(a.aCorner);
            gl.blendEquationSeparate(...equations);
            gl.blendFuncSeparate(...blendState);
            if (!blend) gl.disable(gl.BLEND);
            if (cull) gl.enable(gl.CULL_FACE);
            if (!depth) gl.disable(gl.DEPTH_TEST);
            gl.depthMask(mask);
        },
        free(gl) {
            if (program) gl.deleteProgram(program);
            if (quad) gl.deleteBuffer(quad);
            if (instances) gl.deleteBuffer(instances);
            program = quad = instances = null;
        },
    };
}
