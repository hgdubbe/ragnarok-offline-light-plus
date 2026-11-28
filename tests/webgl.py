import json
import re
import sys
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def check_settings(page, url):
    def load():
        page.goto(url + "/mod.json")
        page.evaluate("""async () => {
            const {default:init} = await import('/client/index.js');
            const panel = document.body.appendChild(document.createElement('section'));
            panel.hidden = true;
            let hook;
            init({lamps:0,sun_moon:0}, {
                cleanup() {}, on() {},
                preferences:{
                    get(key, fallback) { return JSON.parse(localStorage.getItem(key)) ?? fallback; },
                    set(key, value) { localStorage.setItem(key,JSON.stringify(value)); },
                },
                ui:{
                    window() { return {body:panel, toggle() { panel.hidden = !panel.hidden; }}; },
                    menuButton(spec) {
                        const button = document.body.appendChild(document.createElement('button'));
                        button.textContent = spec.title;
                        button.onclick = spec.onClick;
                    },
                },
                graphics:{ hook(spec) { hook = spec; }, registerPass() {} },
            });
            const gl = document.createElement('canvas').getContext('webgl2');
            window.ambient = indoors => {
                hook.init(gl,{indoors});
                return hook.light({ambient:[.1,.2,.3],diffuse:[.5,.5,.5]}).ambient;
            };
        }""")
        page.get_by_role("button", name="Graphics Enhanced", exact=True).click()
        assert page.get_by_role("tab", name="Light+", exact=True).get_attribute("aria-selected") == "true"

    values = {"Indoor day":80, "Indoor night":84, "Outdoor day":91, "Outdoor night":96,
              "Shadow softening":73, "Contact shadows":41, "Fixture glow":66}

    def slider(label):
        return page.get_by_role("slider", name=label, exact=True)

    def change(label, value):
        slider(label).evaluate("""(el,value) => {
            el.value = value;
            el.dispatchEvent(new Event('input'));
            el.dispatchEvent(new Event('change'));
        }""", value)

    load()
    slider("Indoor day").press("End")
    assert slider("Indoor day").get_attribute("aria-valuetext") == "100%"
    for label,value in values.items():
        change(label,value)
    for hour,indoor,outdoor in [(12,.80,.91),(0,.84,.96)]:
        change("Lighting hour",hour)
        assert page.evaluate("ambient(true)") == [indoor]*3
        assert page.evaluate("ambient(false)") == [outdoor]*3
    load()
    for label,value in values.items():
        assert slider(label).input_value() == str(value)
    page.get_by_role("button", name="Reset to mod settings").click()
    assert slider("Indoor day").input_value() == "0"
    assert slider("Shadow softening").input_value() == "37"
    assert slider("Contact shadows").input_value() == "56"
    assert slider("Fixture glow").input_value() == "70"
    assert page.evaluate("JSON.parse(localStorage.getItem('lighting'))") == {}
    print("Lighting sliders apply immediately, persist after reload, and reset to mod defaults")


root = Path(__file__).resolve().parent.parent
with ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=root)) as server:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    with sync_playwright() as p:
        browser = p.chromium.launch(args=["--enable-unsafe-swiftshader", "--use-angle=swiftshader"])
        page = browser.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("console", lambda event: errors.append(event.text) if event.type == "error" else None)
        page.goto(f"http://127.0.0.1:{server.server_port}/tests/webgl.html")
        try:
            page.wait_for_function("globalThis.lightingResult", timeout=12000)
        except Exception:
            print(errors)
            raise
        samples = page.evaluate("globalThis.lightingResult")
        print(json.dumps(samples))
        assert not errors, errors
        assert samples["sun"]["blocked"][0] < 65 < samples["sun"]["lit"][0]
        assert abs(samples["baked"][0] - 46) <= 1
        assert samples["reversed"]["blocked"][0] < 65 < samples["reversed"]["lit"][0]
        assert samples["sunSoftening"] >= 4
        lamp = samples["lamp"]
        assert lamp["lit"][0] > lamp["lit"][2] + 20
        assert abs(lamp["blocked"][0] - 110) <= 1
        assert lamp["away"][0] > 110
        offscreen = samples["offscreen"]
        for frame in ("after","refresh"):
            assert offscreen[frame]["blocked"] == offscreen["before"]["blocked"]
            assert max(abs(a-b) for a,b in zip(offscreen[frame]["lit"],offscreen["before"]["lit"])) <= 3
        assert samples["pointSoftening"] >= 4
        contact = samples["contactShadow"]
        assert contact["on"]["edge"][0] + 8 < contact["off"]["edge"][0]
        assert contact["on"]["remote"] == contact["off"]["remote"]
        assert contact["on"]["onTop"] == contact["off"]["onTop"]
        for off, on in samples["contactSlope"]:
            assert off == on, (off, on)
        assert samples["before"] == samples["after"]
        flash = samples["flash"]
        assert flash["target"][2] > flash["target"][0] + 15
        assert flash["target"][2] > flash["player"][2] + 20
        assert samples["firewall"][0] > samples["firewall"][2] + 15
        assert samples["firewall"] == samples["firewallSteady"]
        assert samples["firewallGone"] == samples["before"]
        assert samples["iceWall"][2] > samples["iceWall"][0] + 15
        assert samples["iceWallGone"] == samples["before"]
        assert samples["ceiling"][0] > 125
        assert samples["window"][2] > samples["window"][0] + 10
        assert samples["bodyError"] == 0
        assert samples["candleFlame"][0] > 160
        assert samples["candleOccluded"][0] < 30
        assert min(samples["windowPane"]) > 155
        assert samples["lanternPanel"][0] > 180
        assert max(samples["lanternOccluded"]) < 30
        assert samples["halo"][0] > samples["haloEdge"][0] + 15
        assert max(samples["haloOccluded"]) < 30
        assert min(samples["highlightGlow"]) > 210
        assert samples["shaftCore"][2] > samples["shaftEdge"][2] + 12
        assert max(samples["shaftOccluded"]) < 30
        assert samples["sparkCore"][2] > 180
        if len(sys.argv) > 1:
            bundle = Path(sys.argv[1]).read_text(encoding="utf-8")
            pairs = []
            for name in ("SpriteBatch", "SpriteRenderer"):
                sources = []
                for stage in (2, 1):
                    match = re.search(
                        rf'var init_{name}\${stage}=__esmMin\(\(\)=>\{{[^=]+=(".*?")\}}\);',
                        bundle,
                    )
                    assert match, f"missing {name} shader stage {stage}"
                    sources.append(json.loads(match[1]))
                pairs.append(sources)
            for sources in pairs:
                page.evaluate("sources => globalThis.compileLightingTest(...sources)", sources)
            print("Released client sprite programs compile and link")
        settings_page = browser.new_page(viewport={"width": 375, "height": 600})
        check_settings(settings_page, f"http://127.0.0.1:{server.server_port}")
        browser.close()
    server.shutdown()
