const TAU = Math.PI*2;

export function appendSparks(instances, origin, age, duration, charging, strength, seed) {
    if (age < 0 || age >= duration) return;
    const progress = age/duration;
    const intensity = strength*(charging ? .55+.45*progress : (1-progress)**1.35);
    for (let i=0; i<9; i++) {
        const heading = seed*.13 + i*TAU/9 + Math.sin(seed+i*3.17)*.33;
        const phase = charging ? (age/290+i*.381)%1 : progress;
        const radius = charging ? 2.4*(1-phase)**1.6 : .25+3.5*phase;
        const rise = charging ? 2.0*phase : .38+(.75+.37*Math.sin(i*2))*Math.sin(phase*2.3);
        const alpha = charging ? intensity*Math.sin(phase*Math.PI) : intensity;
        if (alpha < .025) continue;
        const dx = Math.cos(heading), dz = Math.sin(heading);
        const length = charging ? Math.min(.43,radius*.9) : .52+.34*(1-phase);
        const sign = charging ? -1 : 1;
        const start = [origin[0]+dx*radius,origin[1]-rise,origin[2]+dz*radius];
        const jitter = .12*Math.sin(Math.floor(age/36)*4.4+i*7.8);
        const middle = [start[0]+sign*dx*length*.5-dz*jitter,start[1]-.18-jitter,start[2]+sign*dz*length*.5+dx*jitter];
        const end = [start[0]+sign*dx*length,start[1]-.25,start[2]+sign*dz*length];
        for (const [from,to,opacity] of [[start,middle,alpha*.80],[middle,end,alpha]]) {
            instances.push([...from,.040,0,7,0,opacity,to[0]-from[0],to[1]-from[1],to[2]-from[2]]);
        }
    }
}
