"""데모 시험. 실제로 누르고 걸으며 소리와 화면이 맞는지 본다.
돌리기: python tests/test_demo.py   (Playwright 와 Chromium 이 필요하다)"""
import asyncio, functools, http.server, sys, threading
from pathlib import Path
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parent.parent
TYPES = {"": "application/octet-stream", ".js": "text/javascript", ".html": "text/html; charset=utf-8", ".css": "text/css", ".svg": "image/svg+xml"}
ON_SCREEN = "([x, z]) => { const v = __demo.camera.position.clone().set(x, 0, z).project(__demo.camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight] }"


async def tap(page, x, z):
    px, py = await page.evaluate(ON_SCREEN, [x, z])
    await page.mouse.click(px, py)


async def first(page):
    """누르기 전에는 소리가 없고, 누르면 난다"""
    assert await page.evaluate("__demo.audio === null"), "누르기 전에 소리를 열었다"
    await page.click("#start")
    await page.wait_for_function("__demo.audio?.ctx.state === 'running'", timeout=5000)
    await page.wait_for_timeout(2500)
    level = await page.evaluate("__demo.heard.fountain.level")
    assert level > 0.05, f"분수가 들리지 않는다 {level}"


async def sides(page):
    """어느 쪽으로 돌아도 화면 오른쪽에 보이는 것이 오른쪽에서 들린다"""
    await first(page)
    seen = 0
    for turn in (0, 0.8, 1.6, 2.4, 3.2, 4.0, 4.8, 5.6):
        await page.evaluate("t => { __demo.turn = t }", turn)
        await page.wait_for_timeout(350)
        for name, screen, pan in await page.evaluate("Object.entries(__demo.heard).filter(([k]) => k !== 'gull' && k !== 'sea').map(([k, s]) => { const me = __demo.me, r = [Math.cos(__demo.turn), -Math.sin(__demo.turn)]; const v = __demo.camera.position.clone().set(s.x, 0, s.z), m = v.clone().set(me.x, 0, me.z).project(__demo.camera); const f = v.clone().sub(__demo.camera.position).dot(__demo.camera.getWorldDirection(v.clone())); v.project(__demo.camera); return [k, f > 1 ? v.x - m.x : 0, s.pan] })"):
            if abs(screen) > 0.25:
                seen += 1
                assert screen * pan > 0, f"{name} 화면 {screen:.2f} 소리 {pan:.2f} 방향 {turn}"
    assert seen >= 8, f"살펴본 것이 적다 {seen}"


async def hut(page):
    """조개집까지 눌러서 걸어 들어가면 먹먹해진다"""
    await first(page)
    for x, z in ((-3.4, 1.2), (-2.6, -2.4), (-4.8, -4.6)):
        await tap(page, x, z)
        await page.wait_for_function("([x, z]) => Math.hypot(__demo.me.x - x, __demo.me.z - z) < .4", arg=[x, z], timeout=15000)
        await page.wait_for_timeout(400)
    said = await page.text_content("#say")
    assert "조개집 안" in said, said


async def keys(page):
    """글쇠로 걷고, 바다로는 나가지 못한다"""
    await first(page)
    a = await page.evaluate("[__demo.me.x, __demo.me.z]")
    for key in ("ArrowDown", "ArrowLeft", "ArrowUp"):
        await page.keyboard.down(key)
        for _ in range(14):
            await page.wait_for_timeout(250)
            ground = await page.evaluate("__demo.groundAt(__demo.me.x, __demo.me.z)")
            assert ground != "sea", "바다 위를 걷는다"
        await page.keyboard.up(key)
    b = await page.evaluate("[__demo.me.x, __demo.me.z]")
    assert abs(a[0] - b[0]) + abs(a[1] - b[1]) > 3, f"걷지 못했다 {a} {b}"


async def after_button(page):
    """단추를 누른 뒤에도 글쇠로 걷고, 오른쪽 단추로는 걷지 않는다"""
    await first(page)
    await page.click("[data-sound=gull]")
    a = await page.evaluate("__demo.me.z")
    await page.keyboard.down("ArrowDown"); await page.wait_for_timeout(900); await page.keyboard.up("ArrowDown")
    b = await page.evaluate("__demo.me.z")
    assert abs(a - b) > 1, f"단추를 누른 뒤 걷지 못한다 {a} {b}"
    await page.wait_for_timeout(200)
    a = await page.evaluate("[__demo.me.x, __demo.me.z].join()")
    await page.mouse.click(300, 200, button="right"); await page.wait_for_timeout(600)
    assert a == await page.evaluate("[__demo.me.x, __demo.me.z].join()"), "오른쪽 단추로 걸었다"


async def leave_hut(page):
    """조개집 안에서 어디를 눌러도 나가고, 바다를 눌러도 끝없이 걷지 않는다"""
    await first(page)
    for x, z in ((-8, -8), (4, -4), (-8, 1), (-2, -9)):
        await page.evaluate("p => { __demo.me.x = -4.8; __demo.me.z = -4.6; __demo.goTo(...p) }", [x, z])
        await page.wait_for_function("([x, z]) => Math.hypot(__demo.me.x - x, __demo.me.z - z) < .5", arg=[x, z], timeout=12000)
    await page.evaluate("__demo.goTo(-30, -6)")
    await page.wait_for_function("__demo.route.length === 0", timeout=16000)


async def readable(page):
    """첫 화면의 글자가 섬과 겹치지 않는다"""
    await page.wait_for_timeout(600)
    hit = await page.evaluate("""() => { const f = [...document.querySelectorAll('#intro h1, #intro p')].map(e => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect() }); let n = 0;
      for (let k = 0; k < 90; k++) { const a = k * Math.PI / 45, v = __demo.camera.position.clone().set(Math.cos(a) * 14, 0, Math.sin(a) * 14).project(__demo.camera), x = (v.x + 1) / 2 * innerWidth, y = (1 - v.y) / 2 * innerHeight; if (f.some(r => x > r.left && x < r.right && y > r.top && y < r.bottom)) n++ } return n }""")
    assert hit == 0, f"겹친 자리 {hit}"


async def buttons(page):
    """하나만 끄면 하나만, 모두 끄면 모두 멎는다"""
    await first(page)
    await page.click("[data-sound=fountain]")
    await page.wait_for_timeout(300)
    f, s = await page.evaluate("[__demo.heard.fountain.level, __demo.heard.sea.level + __demo.heard.train.level]")
    assert f == 0 and s > 0, f"분수 {f} 나머지 {s}"
    assert await page.get_attribute("[data-sound=fountain]", "aria-pressed") == "false"
    await page.click("#mute")
    await page.wait_for_function("__demo.audio.ctx.state === 'suspended'", timeout=3000)
    await page.click("#mute")
    await page.wait_for_function("__demo.audio.ctx.state === 'running'", timeout=3000)
    small = await page.evaluate("[...document.querySelectorAll('button')].filter(b => b.offsetWidth).map(b => [b.textContent.trim(), b.offsetWidth, b.offsetHeight]).filter(b => b[1] < 44 || b[2] < 44)")
    assert not small, f"누를 자리가 작다 {small}"
    assert await page.evaluate("document.documentElement.scrollWidth <= innerWidth"), "옆으로 밀린다"


async def train(page):
    """기차가 달리고, 역에서 쉰다"""
    await first(page)
    speeds = []
    for _ in range(80):
        await page.wait_for_timeout(250)
        speeds.append(await page.evaluate("__demo.heard.train.speed"))
    assert max(speeds) > 2.5 and min(speeds) < 0.3, f"{min(speeds):.2f}~{max(speeds):.2f}"


ONLY = sys.argv[1:]                                    # 시험 이름을 주면 그것만 돌린다
CASES = [(f, size) for f, sizes in {first: [(1440, 900), (390, 844), (844, 390)], sides: [(1000, 700)], hut: [(1000, 700)], keys: [(800, 600)], after_button: [(1000, 700)], leave_hut: [(700, 500)], readable: [(1440, 900), (700, 680), (568, 320), (390, 844), (768, 1024)], buttons: [(1000, 700), (360, 740)], train: [(600, 500)]}.items() for size in sizes if not ONLY or f.__name__ in ONLY]


async def main():
    handler = functools.partial(type("Quiet", (http.server.SimpleHTTPRequestHandler,), {"log_message": lambda *a: None, "extensions_map": TYPES}), directory=str(ROOT))
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    failed = 0
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--ignore-gpu-blocklist", "--enable-unsafe-swiftshader", "--use-gl=angle", "--autoplay-policy=document-user-activation-required"])
        gate = asyncio.Semaphore(4)

        async def run(case, size):
            async with gate:
                page = await browser.new_page(viewport={"width": size[0], "height": size[1]})
                logs = []
                page.on("console", lambda m: logs.append(m.text) if m.type in ("error", "warning") and "GPU stall" not in m.text else None)
                page.on("pageerror", lambda e: logs.append(str(e)))
                why = ""
                try:
                    await page.goto(f"http://127.0.0.1:{server.server_port}/demo/?check")
                    await page.wait_for_function("window.__demo", timeout=15000)
                    await case(page)
                    if logs: why = f"콘솔: {logs}"
                except Exception as e:
                    why = f"{type(e).__name__}: {e}"[:300]
                await page.close()
                return case.__doc__, size, why

        for name, size, why in await asyncio.gather(*(run(*c) for c in CASES)):
            failed += bool(why)
            print("실패" if why else "통과", name, f"{size[0]}x{size[1]}", why)
        await browser.close()
    server.shutdown()
    print(f"{len(CASES)}개 가운데 실패 {failed}개")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    asyncio.run(main())
