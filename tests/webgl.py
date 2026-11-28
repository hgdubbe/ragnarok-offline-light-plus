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
        lamp = samples["lamp"]
        assert lamp["lit"][0] > lamp["lit"][2] + 20
        assert abs(lamp["blocked"][0] - 110) <= 1
        assert lamp["away"][0] > 110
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
        browser.close()
    server.shutdown()
