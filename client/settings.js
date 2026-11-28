const preference = 'lighting';
const ambient = {
    indoor_day: 'Indoor day',
    indoor_night: 'Indoor night',
    outdoor_day: 'Outdoor day',
    outdoor_night: 'Outdoor night',
};
const effects = {
    sun_moon: 'Sun and moon lighting',
    shadows: 'Sun and moon shadows',
    shadow_softness: 'Shadow softening',
    contact_shadows: 'Contact shadows',
    fixture_glow: 'Fixture glow',
    lamps: 'Fixture lighting',
    skills: 'Skill lighting',
    hour: 'Lighting hour',
};
const defaults = {
    indoor_day: 0, indoor_night: 0, outdoor_day: 0, outdoor_night: 0,
    sun_moon: 60, shadows: 68, shadow_softness: 37, contact_shadows: 56, fixture_glow: 70,
    lamps: 65, skills: 75, hour: -1,
};
const limits = key => key === 'hour' ? [-1,23] : [0,100];

export function lightingOptions(source, fallback = defaults) {
    return Object.fromEntries(Object.keys(defaults).map(key=>{
        const [min,max]=limits(key);
        const value=source?.[key];
        return [key,typeof value === 'number' && Number.isFinite(value) ? Math.min(max,Math.max(min,value)) : fallback[key]];
    }));
}

export function ambientFloor(settings, outdoors, hour) {
    const day = outdoors ? settings.outdoor_day : settings.indoor_day;
    const night = outdoors ? settings.outdoor_night : settings.indoor_night;
    const daylight = Math.sin((hour-6)*Math.PI/12);
    const blend = Math.min(1,Math.max(0,(daylight+.18)/.36));
    return (night + (day-night)*blend*blend*(3-2*blend))/100;
}

export function lightingSettings(api, options) {
    const base = lightingOptions(options);
    const values = lightingOptions(api.preferences?.get(preference,null),base);
    if (!api.ui?.window || !api.ui.menuButton) return values;
    const win = api.ui.window({id:'living-light',title:'Living Light',width:400,height:520});
    const format = (key,value) => key === 'hour'
        ? value < 0 ? 'Local time' : String(Math.floor(value)).padStart(2,'0')+':00'
        : value+'%';
    const rows = fields => Object.entries(fields).map(([key,label])=>{
        const [min,max]=limits(key);
        return `<div class="row">
            <label for="light-${key}">${label}</label>
            <input id="light-${key}" name="${key}" type="range" min="${min}" max="${max}">
            <output for="light-${key}"></output>
        </div>`;
    }).join('');
    win.body.innerHTML = `
        <style>
            .settings{box-sizing:border-box;height:100%;overflow:auto;padding:10px 12px 12px;background:#f4f3f0;color:#24242a;font:13px Arial,sans-serif}
            fieldset{border:1px solid #ccc8c5;border-radius:5px;margin:0 0 9px;padding:3px 7px}
            legend{font-weight:bold;padding:0 4px}
            p{margin:4px 2px;color:#4b4750}
            .row{display:grid;grid-template-columns:minmax(74px,1.2fr) minmax(46px,1fr) minmax(47px,auto);align-items:center;gap:5px;min-height:44px}
            input[type=range]{width:100%;height:44px;margin:0;accent-color:#534590}
            output{text-align:right;font-variant-numeric:tabular-nums}
            button{min-height:44px;padding:0 12px;background:#fff;color:#24242a;border:1px solid #928a9c;border-radius:5px;cursor:pointer}
            button:hover{background:#ebe7f4}
            :focus-visible{outline:2px solid #534590;outline-offset:2px}
        </style>
        <div class="settings">
            <fieldset><legend>Minimum ambient light</legend>
                <p>0% uses the map's ambient light. Day and night blend at dawn and dusk.</p>
                ${rows(ambient)}
            </fieldset>
            <fieldset><legend>Lighting effects</legend>${rows(effects)}</fieldset>
            <button type="button">Reset to mod settings</button>
            <p role="status"></p>
        </div>`;
    const inputs = [...win.body.querySelectorAll('input')];
    const status = win.body.querySelector('[role=status]');
    const showValue = input => {
        const value = values[input.name];
        input.value = value;
        input.nextElementSibling.textContent = format(input.name,value);
        input.setAttribute('aria-valuetext',format(input.name,value));
    };
    const save = () => {
        try {
            api.preferences.set(preference,Object.fromEntries(Object.entries(values).filter(([key,value])=>value!==base[key])));
            status.textContent = '';
        } catch {
            status.textContent = 'Lighting updated. Settings could not be saved.';
        }
    };
    for (const input of inputs) {
        showValue(input);
        input.addEventListener('input',()=>{
            values[input.name] = input.valueAsNumber;
            showValue(input);
        });
        input.addEventListener('change',save);
    }
    win.body.querySelector('button').addEventListener('click',()=>{
        Object.assign(values,base);
        inputs.forEach(showValue);
        save();
    });
    api.ui.menuButton({
        background:'esc_living_light_a.bmp',
        hover:'esc_living_light_b.bmp',
        down:'esc_living_light_c.bmp',
        title:'Living Light',
        onClick:()=>win.toggle(),
    });
    return values;
}
