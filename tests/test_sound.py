"""소리 모듈 시험. 브라우저에서 장치 없이 소리를 계산해 크기, 좌우, 음색을 잰다.
돌리기: python tests/test_sound.py   (Playwright 와 Chromium 이 필요하다)"""
import asyncio, functools, http.server, sys, threading
from pathlib import Path
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parent.parent
HEAD = """const S = await import('/skills/spatial-sound/assets/spatial-sound.js'); const { renderScene, measure } = S;
const O = { x: 0, z: 0, yaw: 0 };
const one = async (kind, at, { sec = 4, me = O, opt = {}, env = {}, from = 1 } = {}) => measure(await renderScene(sec, s => s.add(kind, opt), (s, t, a) => { a.at(...(typeof at === 'function' ? at(t) : at)); s.update(typeof me === 'function' ? me(t) : me, env); }), { from });
const loud = m => 10 * Math.log10((10 ** (m.left / 10) + 10 ** (m.right / 10)) / 2);
"""
# 이름, 브라우저에서 돌릴 코드. 맞으면 빈 문자열을, 틀리면 까닭을 돌려준다
CASES = [
("멀리 있으면 들리지 않는다", "const m = await one('fountain', [31, 0]); return m.peak < 1e-4 ? '' : JSON.stringify(m)"),
("가까울수록 크다", "const a = loud(await one('fountain', [0, -3])), b = loud(await one('fountain', [0, -12])), c = loud(await one('fountain', [0, -24])); return a > b + 4 && b > c + 4 ? '' : [a, b, c].join()"),
("오른쪽 소리는 오른쪽에서", "const m = await one('fountain', [8, 0]); return m.right > m.left + 6 ? '' : JSON.stringify(m)"),
("왼쪽 소리는 왼쪽에서", "const m = await one('fountain', [-8, 0]); return m.left > m.right + 6 ? '' : JSON.stringify(m)"),
("뒤로 돌면 좌우가 바뀐다", "const m = await one('fountain', [8, 0], { me: { x: 0, z: 0, yaw: Math.PI } }); return m.left > m.right + 6 ? '' : JSON.stringify(m)"),
("앞과 뒤는 가운데", "for (const z of [-8, 8]) { const m = await one('sea', [0, z], { sec: 12 }); if (Math.abs(m.left - m.right) > 1.5) return JSON.stringify(m) } return ''"),
("바로 곁에서는 가운데로 모인다", "const m = await one('fountain', [0.4, 0], { opt: { edge: 2 } }); return Math.abs(m.left - m.right) < 1.5 ? '' : JSON.stringify(m)"),
("right 로 방향을 주어도 같다", "const m = await one('fountain', [8, 0], { me: { x: 0, z: 0, right: [-3, 0] } }); return m.left > m.right + 6 ? '' : JSON.stringify(m)"),
("높이도 거리에 든다", "const m = await one('fountain', [0, 0, 40]); return m.peak < 1e-4 ? '' : JSON.stringify(m)"),
("실내에서는 작고 먹먹하다", "const a = await one('fountain', [0, -3]), b = await one('fountain', [0, -3], { env: { muffle: 1 } }); return b.bright < a.bright * 0.5 && loud(b) < loud(a) - 5 ? '' : JSON.stringify([a, b])"),
("언 분수는 물소리가 아니다", "const a = await one('fountain', [0, -3]), b = await one('fountain', [0, -3], { opt: { frozen: true } }); return b.peak > 0.001 && loud(b) < loud(a) - 8 ? '' : JSON.stringify([a, b])"),
("탈것은 빠를수록 크고 서면 조용하다", "const go = v => one('engine', t => [Math.sin(t * v / 4) * 4, -4], { sec: 5, from: 2 }); const stop = await go(0), slow = await go(1.5), fast = await go(6); return stop.peak < 1e-3 && loud(fast) > loud(slow) + 4 ? '' : JSON.stringify([stop, slow, fast])"),
("한꺼번에 옮긴 탈것은 울부짖지 않는다", "const m = await one('engine', t => [t < 2 ? 0 : 6, -4], { sec: 4 }); return m.peak < 1e-3 ? '' : JSON.stringify(m)"),
("떠날 때 종을 친다", "const go = bell => one('engine', t => [t < 2 ? 0 : (t - 2) * 3, -4], { sec: 2.8, from: 2.1, opt: { bell } }); const a = await go(true), b = await go(false); return a.bright > b.bright * 1.3 ? '' : JSON.stringify([a, b])"),
("새가 운다", "const m = await one('gull', [0, -15], { sec: 20 }); return m.peak > 0.02 ? '' : JSON.stringify(m)"),
("땅마다 발소리가 다르고 크기는 비슷하다", "const v = []; for (const g of S.GROUNDS) { const m = measure(await renderScene(4, null, (s, t) => { s.update(O); if (Math.round(t * 10) % 3 == 0) s.step(g) })); v.push([g, loud(m), m.bright]) } const l = v.map(x => x[1]), br = v.map(x => x[2]).sort((a, b) => a - b); return Math.max(...l) - Math.min(...l) < 9 && Math.min(...l) > -60 && br.every((b, i) => !i || b > br[i - 1] * 1.02) ? '' : JSON.stringify(v)"),
("다 겹쳐도 찢어지지 않는다", "const m = measure(await renderScene(10, s => [s.add('fountain'), s.add('sea'), s.add('engine', { joint: 5, bell: true }), s.add('gull', { perches: [[5, 3]] })], (s, t, [f, w, e]) => { f.at(0, -1); w.at(1, 0); e.at(-20 + 6 * t, 2); s.update(O); if (Math.round(t * 10) % 2 == 0) s.step('stone', { running: true }) }, { volume: 1 })); return m.peak < 0.95 && m.bad === 0 ? '' : JSON.stringify(m)"),
("없앤 소리는 멈춘다", "const b = await renderScene(4, s => s.add('sea'), (s, t, a) => { a.at(0, -1); if (t >= 2) a.remove(); s.update(O) }); const m = measure(b, { from: 3 }), before = measure(b, { from: 1, to: 2 }); return before.peak > 0.01 && m.peak < 1e-4 ? '' : JSON.stringify([before, m])"),
("없앤 소리의 재료도 멈춘다", "let stops = 0; await renderScene(1, s => s.add((kit, to) => { for (const n of [kit.osc('sine', 200, to), kit.loop('pink', to)]) { const stop = n.stop; n.stop = (...a) => { stops++; stop.apply(n, a) } } }).at(0, 0), (s, t, a) => { s.update(O); if (t > .4) a.remove() }); return stops === 2 ? '' : `멈춘 것 ${stops}`"),
("아주 빠른 탈것도 들린다", "const m = await one('engine', t => [((t * 60) % 40) < 20 ? (t * 60) % 40 - 10 : 30 - (t * 60) % 40, -4], { sec: 4 }), slow = await renderScene(6, s => s.add('engine'), (s, t, e) => { if (Math.round(t * 10) % 7 == 0) { e.at(Math.sin(t) * 6, -4); s.update(O) } }); return m.peak > 0.01 && measure(slow).peak > 0.01 ? '' : JSON.stringify([m, measure(slow)])"),
("멈춘 동안의 발소리가 한꺼번에 터지지 않는다", "const go = n => renderScene(1, null, (s, t) => { if (Math.round(t * 10) === 5) for (let i = 0; i < n; i++) s.step('stone') }).then(b => measure(b).peak); const a = await go(1), b = await go(300); return b < a * 1.6 ? '' : `${a} ${b}`"),
("자리를 모르는 소리 하나가 나머지를 멈추지 않는다", "let lost, ok; await renderScene(1, s => { lost = s.add('sea').at(NaN, 0); ok = s.add('fountain').at(0, -2) }, s => { s.update(O); s.update({ x: 0, y: NaN, z: 0, yaw: 0 }) }); return ok.level > 0.1 && lost.level === 0 ? '' : `${ok.level} ${lost.level}`"),
("자리를 모르는 걸음은 세지 않는다", "const s = S.createStride(); s.move(NaN, 0, .1); let n = 0; for (let i = 0; i < 600; i++) if (s.move(i * .05, 0, 1 / 60)) n++; let slow = 0; const q = S.createStride(); for (let i = 0; i < 4800; i++) if (q.move(i * .4 / 240, 0, 1 / 240)) slow++; return Math.abs(n - 24) <= 1 && Math.abs(slow - 6) <= 1 ? '' : `${n} ${slow}`"),
("물방울이 부르는 박자에 붙지 않는다", "const at = new Set(); const C = BaseAudioContext.prototype.createOscillator; BaseAudioContext.prototype.createOscillator = function () { const o = C.call(this), f = o.start; o.start = t => { if (t) at.add(Math.round(t * 1000) % 100); f.call(o, t) }; return o }; await one('fountain', [0, -3]); return at.size > 10 ? '' : [...at].join()"),
("짧은 소리도 재고, 빈 구간은 알려 준다", "const b = await renderScene(1, s => s.add('fountain').at(0, -2), s => s.update(O)); if (!(measure(b).peak > 0.01)) return 'peak'; try { measure(b, { from: 2 }) } catch (e) { return e instanceof RangeError ? '' : String(e) } return '넘어갔다'"),
("음악의 문맥에 얹으면 음악은 그대로 둔다", "const ctx = new AudioContext(); const a = S.openAudio({ ctx }); a.setActive(false); await new Promise(r => setTimeout(r, 700)); const during = ctx.state; await a.close(); const after = ctx.state; await ctx.close(); return a.ctx === ctx && during === 'running' && after === 'running' ? '' : `${during} ${after}`"),
("껐다가 바로 켜도 소리가 돌아온다", "const a = S.openAudio(); for (const w of [0, 440, 450, 452, 456, 470]) { a.setActive(false); await new Promise(r => setTimeout(r, w)); a.setActive(true); await new Promise(r => setTimeout(r, 300)); if (a.ctx.state !== 'running') return `${w} ${a.ctx.state}` } await a.close(); return ''"),
("자리를 모르면 앞의 상태를 지킨다", "const m = await one('fountain', [0, -3], { me: t => t < 1 ? O : { x: NaN, z: 0, yaw: 0 }, from: 2 }); return m.bad === 0 && m.peak > 0.01 ? '' : JSON.stringify(m)"),
("직접 만든 소리를 넣는다", "const m = await one((kit, to) => { kit.osc('sine', 440, kit.gain(0.2, to)) }, [0, -1]); return m.peak > 0.02 ? '' : JSON.stringify(m)"),
("문서의 모닥불 예제가 돈다", "const md = await (await fetch('/skills/spatial-sound/references/sounds.md')).text(); const code = md.match(/function campfire[\\s\\S]*?campfire\\.reach = .*;/)[0]; const m = await one(new Function(code + ' return campfire')(), [2, 0]); return m.peak > 0.02 && m.right > m.left ? '' : JSON.stringify(m)"),
("없는 이름은 알려 준다", "try { await renderScene(1, s => s.add('없음'), () => {}) } catch (e) { return /fountain/.test(e.message) ? '' : e.message } return '넘어갔다'"),
("넓은 곳의 가장 가까운 자리", """let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; let worst = 0;
 for (let n = 0; n < 20; n++) { const W = 24, H = 17, on = Array.from({ length: W * H }, () => rnd() < 0.03); on[5] = true;
  const a = S.createArea({ width: W, height: H, origin: [-12, -8], cell: 2, inside: (x, z) => on[z * W + x] });
  for (let k = 0; k < W * H; k++) { const x = -12 + (k % W + .5) * 2, z = -8 + ((k / W | 0) + .5) * 2, p = a.nearest(x, z);
   let best = 1e9; on.forEach((v, i) => { if (v) { const l = -12 + i % W * 2, t = -8 + (i / W | 0) * 2; best = Math.min(best, Math.hypot(S.clamp(x, l, l + 2) - x, S.clamp(z, t, t + 2) - z)) } }); worst = Math.max(worst, Math.hypot(p[0] - x, p[1] - z) - best) } }
 const none = S.createArea({ width: 3, height: 3, inside: () => false }).nearest(1, 1); const edge = S.createArea({ width: 40, height: 40, inside: x => x > 30 }).nearest(500, 20); return worst < 1 && none === null && edge[0] === 40 && edge[1] === 20 ? '' : `${worst} ${none} ${edge}`"""),
("걸음은 거리로 센다", "const run = dt => { const s = S.createStride({ length: 1.2 }); let n = 0; for (let t = 0; t < 10; t += dt) if (s.move(t * 4, 0, dt)) n++; return n }; const a = run(1 / 60), b = run(1 / 20); const j = S.createStride(); j.move(0, 0, .1); return Math.abs(a - 33) <= 1 && Math.abs(b - 33) <= 1 && j.move(50, 0, .1) === null ? '' : `${a} ${b}`"),
("Three.js 카메라의 화면 오른쪽과 같다", """const T = await import('/demo/vendor/three.module.min.js'); let s = 3; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
 for (let n = 0; n < 24; n++) { const cam = new T.PerspectiveCamera(50, 1.5, .1, 200), me = new T.Vector3(rnd() * 20 - 10, 0, rnd() * 20 - 10), a = rnd() * 6.283;
  cam.position.set(me.x + Math.sin(a) * 8, 5, me.z + Math.cos(a) * 8); cam.lookAt(me); cam.updateMatrixWorld();
  const f = cam.getWorldDirection(new T.Vector3()), yaw = S.yawOf(f.x, f.z), p = new T.Vector3(me.x + rnd() * 12 - 6, 0, me.z + rnd() * 12 - 6), x = p.clone().project(cam).x;
  if (p.distanceTo(cam.position) < 3 || Math.abs(x) < .15 || p.clone().sub(cam.position).dot(f) < 1) continue;
  const V = cam.matrixWorldInverse.elements, n = Math.hypot(V[0], V[8]); if (Math.abs(V[0] / n - Math.cos(yaw)) > 1e-6 || Math.abs(V[8] / n + Math.sin(yaw)) > 1e-6) return 'view';
  let pan; await renderScene(.2, w => w.add('sea').at(p.x, p.z), (w, t, src) => { w.update({ x: me.x, z: me.z, yaw }); pan = src.pan }); if (Math.sign(pan) !== Math.sign(x)) return `${x} ${pan}` } return ''"""),
]


async def main():
    handler = functools.partial(type("Quiet", (http.server.SimpleHTTPRequestHandler,), {"log_message": lambda *a: None, "extensions_map": {"": "application/octet-stream", ".js": "text/javascript", ".html": "text/html"}}), directory=str(ROOT))
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    only = sys.argv[1] if len(sys.argv) > 1 else ""
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
        gate = asyncio.Semaphore(4)

        async def run(name, code):
            async with gate:
                page = await browser.new_page()
                try:
                    await page.goto(f"http://127.0.0.1:{server.server_port}/tests/")
                    return name, await asyncio.wait_for(page.evaluate(f"async () => {{ {HEAD} {code} }}"), 50)
                except Exception as e:
                    return name, f"{type(e).__name__}: {e}"[:400]
                finally:
                    await page.close()

        results = await asyncio.gather(*(run(*c) for c in CASES if only in c[0]))
        await browser.close()
    server.shutdown()
    failed = [r for r in results if r[1]]
    for name, why in results:
        print("실패" if why else "통과", name, why)
    print(f"{len(results)}개 가운데 실패 {len(failed)}개")
    sys.exit(1 if failed or not results else 0)


if __name__ == "__main__":
    asyncio.run(main())
