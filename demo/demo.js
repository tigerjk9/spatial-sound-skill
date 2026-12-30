// 공간 소리 스킬의 데모. 장면은 Three.js 로 그리고, 소리는 스킬의 모듈을 그대로 불러 쓴다.
import * as T from './vendor/three.module.min.js';
import { openAudio, createSpatialSound, createStride, yawOf, clamp } from '../skills/spatial-sound/assets/spatial-sound.js';

const upright = matchMedia('(max-aspect-ratio: 6/5)');      // demo.css 와 같은 조건이다
const $ = id => document.getElementById(id);
const canvas = $('island'), reduced = matchMedia('(prefers-reduced-motion: reduce)');
const SEA = '#0b7f78', PIER = { from: 12, to: 20.5, half: 1.25 }, RAIL = 9.6, HUT = { x: -4.8, z: -4.6, r: 2.3 }, POST = { x: 7.6, z: -9.2 };
const FOUNTAIN_R = 1.9, WALK = 4.2;

/* ---------- 섬의 모양과 땅 ---------- */
const rim = a => 14.2 + Math.sin(a * 3 + .6) * .7 + Math.sin(a * 5 - 1) * .45;
const onPier = (x, z) => x > PIER.from && x < PIER.to && Math.abs(z) < PIER.half;
function groundAt(x, z) {
    const r = Math.hypot(x, z), edge = rim(Math.atan2(z, x));
    if (onPier(x, z)) return 'wood';
    if (r > edge) return 'sea';
    if (r < 4.4 || (x > 0 && Math.abs(z) < 1)) return 'stone';
    return r > edge - 2.5 ? 'sand' : 'grass';
}
// 파도는 가장 가까운 물가에서 들린다
function shoreFrom(x, z) {
    let best = [0, 0], low = Infinity;
    for (let k = 0; k < 72; k++) { const a = k * Math.PI / 36, r = rim(a) + .4, px = Math.cos(a) * r, pz = Math.sin(a) * r, d = Math.hypot(px - x, pz - z); if (d < low) { low = d; best = [px, pz]; } }
    if (onPier(x, z) && x > 15) return [x, z + (z < 0 ? -PIER.half : PIER.half)];
    return best;
}
function free(x, z) {
    if (groundAt(x, z) === 'sea' || Math.hypot(x, z) < FOUNTAIN_R + .45 || Math.hypot(x - POST.x, z - POST.z) < .9) return false;
    if (Math.hypot(x, z) > rim(Math.atan2(z, x)) - .5 && !onPier(x, z)) return false;
    if (x > PIER.from + 2 && Math.abs(z) > PIER.half - .3) return false;
    const dx = x - HUT.x, dz = z - HUT.z, d = Math.hypot(dx, dz);
    return !(d > HUT.r - .75 && d < HUT.r + .45 && (dx + dz) / Math.max(d, .01) / Math.SQRT2 < .62);   // 조개집은 섬 가운데 쪽으로만 열려 있다
}

/* ---------- 그리기 ---------- */
let renderer = null;
try { renderer = new T.WebGLRenderer({ canvas, antialias: true }); } catch { $('intro').querySelector('p').textContent = '이 기기에서는 3D 화면을 열 수 없습니다.'; $('start').hidden = true; }
if (renderer) run();

function run() {
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
const scene = new T.Scene(), camera = new T.PerspectiveCamera(38, 1, .1, 220);
scene.background = new T.Color(SEA);
scene.add(new T.HemisphereLight('#fffbe8', '#5d9d8c', 2.1));
const sun = new T.DirectionalLight('#fff0c9', 2.3);
sun.position.set(-14, 24, 12); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .04;
Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, far: 60 });
scene.add(sun);
const paint = c => new T.MeshLambertMaterial({ color: c });
const M = Object.fromEntries(Object.entries({ grass: '#8fcf5a', sand: '#ffdf9a', stone: '#f6ead0', wood: '#c97b45', dark: '#12302f', cream: '#fff4dc', coral: '#ff6b4a', sun: '#ffc531', water: '#7fe3dc', leaf: '#3f9d58', shell: '#ff9c86', inner: '#ffd9c9', white: '#ffffff' }).map(([k, c]) => [k, paint(c)]));
function put(geo, mat, x = 0, y = 0, z = 0, to = scene) { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; to.add(m); return m; }
const ball = (r, w = 24) => new T.SphereGeometry(r, w, Math.round(w * .7)), tube = (a, b, h, n = 28) => new T.CylinderGeometry(a, b, h, n);

function slab(shrink, y, depth, mat) {
    const s = new T.Shape();
    for (let k = 0; k <= 120; k++) { const a = k * Math.PI / 60, r = rim(a) - shrink; s[k ? 'lineTo' : 'moveTo'](Math.cos(a) * r, -Math.sin(a) * r); }
    const g = new T.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: .28, bevelThickness: .28, bevelSegments: 3 });
    g.rotateX(-Math.PI / 2);
    return put(g, mat, 0, y - depth - .28, 0);
}
const foam = [.9, 2.2].map((d, i) => { const m = slab(-d, -.62 - i * .05, .1, new T.MeshBasicMaterial({ color: i ? '#17918a' : '#35aca4' })); m.castShadow = false; return m; });
slab(.3, -.1, 1.2, M.sand); slab(2.6, 0, .4, M.grass);
put(tube(4.4, 4.5, .1, 48), M.stone, 0, .02);
put(new T.BoxGeometry(9.6, .1, 2), M.stone, 8.4, .0);
const pier = put(new T.BoxGeometry(PIER.to - PIER.from, .22, PIER.half * 2), M.wood, (PIER.from + PIER.to) / 2, -.02);
for (const x of [15.4, 17.8, 20.1]) for (const z of [-1.2, 1.2]) put(tube(.17, .17, 1.7, 10), M.dark, x, -.3, z);
for (let x = PIER.from + .6; x < PIER.to; x += .8) put(new T.BoxGeometry(.06, .02, PIER.half * 2), M.dark, x, .1).castShadow = false;

// 선로와 기차
for (let k = 0; k < 64; k++) { const a = k * Math.PI / 32, s = put(new T.BoxGeometry(1.25, .08, .26), M.wood, Math.cos(a) * RAIL, .06, Math.sin(a) * RAIL); s.rotation.y = -a; s.castShadow = false; }
for (const r of [RAIL - .36, RAIL + .36]) { const g = new T.TorusGeometry(r, .055, 6, 120); g.rotateX(Math.PI / 2); put(g, M.dark, 0, .14); }
function car(front) {
    const g = new T.Group();
    put(new T.BoxGeometry(1.05, .3, 1.9), M.dark, 0, .42, 0, g);
    if (front) {
        const b = put(tube(.46, .46, 1.2), M.coral, 0, .98, .3, g); b.rotation.x = Math.PI / 2;
        put(ball(.46), M.sun, 0, .98, .9, g).scale.z = .4;
        put(new T.BoxGeometry(1.05, 1.15, .75), M.coral, 0, 1.12, -.55, g); put(new T.BoxGeometry(1.25, .14, .95), M.cream, 0, 1.75, -.55, g);
        put(tube(.2, .13, .5), M.cream, 0, 1.62, .55, g);
    } else { put(new T.BoxGeometry(1.05, .55, 1.8), M.sun, 0, .8, 0, g); for (const [x, z, r] of [[-.2, .4, .42], [.24, -.1, .46], [-.15, -.5, .4]]) put(ball(r), M.leaf, x, 1.15, z, g); }
    for (const x of [-.5, .5]) for (const z of [-.6, .6]) { const w = put(tube(.27, .27, .12, 18), M.cream, x, .3, z, g); w.rotation.z = Math.PI / 2; }
    scene.add(g);
    return g;
}
const cars = [car(true), car(false), car(false)];

// 분수
put(tube(FOUNTAIN_R, FOUNTAIN_R + .15, .6, 36), M.cream, 0, .32); put(tube(FOUNTAIN_R - .25, FOUNTAIN_R - .25, .1, 36), M.water, 0, .62);
put(tube(.22, .34, 1.3), M.cream, 0, 1.1); put(tube(.95, .3, .3), M.cream, 0, 1.8); put(tube(.8, .8, .06), M.water, 0, 1.97);
const drops = new T.InstancedMesh(ball(.1, 8), new T.MeshLambertMaterial({ color: '#c9fbf5' }), 70), dot = new T.Object3D();
scene.add(drops);

// 조개집: 안에 들어가면 바깥이 먹먹하다
{
    const g = new T.Group();
    for (let k = 0; k < 9; k++) {
        const a = (k / 8 - .5) * Math.PI * 1.42, rib = put(new T.SphereGeometry(HUT.r + .1, 12, 20, -.285, .57, 0, Math.PI / 2), k % 2 ? M.shell : M.cream, 0, 0, 0, g);
        rib.material = rib.material.clone(); rib.material.side = T.DoubleSide; rib.rotation.y = a; rib.scale.y = 1.12;
    }
    put(tube(HUT.r, HUT.r, .06, 36), M.inner, 0, .05, 0, g).castShadow = false;
    put(ball(.42), M.white, -.9, .4, 0, g);
    g.position.set(HUT.x, 0, HUT.z); g.rotation.y = -Math.PI / 4; scene.add(g);
}

// 등대와 갈매기
put(tube(.5, .8, 3.6), M.cream, POST.x, 1.7, POST.z); put(tube(.58, .68, .8), M.coral, POST.x, 1.8, POST.z); put(tube(.75, .75, .16), M.dark, POST.x, 3.55, POST.z);
put(tube(.38, .38, .6), M.sun, POST.x, 3.9, POST.z); put(new T.ConeGeometry(.66, .6, 24), M.coral, POST.x, 4.5, POST.z);
const wingShape = new T.Shape(); wingShape.moveTo(0, -.24); wingShape.quadraticCurveTo(.75, -.3, 1.35, .22); wingShape.quadraticCurveTo(.6, .16, 0, .3);
const wingGeo = new T.ShapeGeometry(wingShape); wingGeo.rotateX(-Math.PI / 2);
const wingMat = M.white.clone(); wingMat.side = T.DoubleSide;
const gulls = [0, 1, 2].map(k => {
    const g = new T.Group(), b = put(ball(.27, 14), M.white, 0, 0, 0, g); b.scale.set(.85, .8, 1.7);
    put(new T.ConeGeometry(.08, .3, 8), M.sun, 0, .02, .55, g).rotation.x = Math.PI / 2;
    const wings = [1, -1].map(s => { const w = put(wingGeo, wingMat, 0, .06, 0, g); w.scale.x = s; return w; });
    scene.add(g);
    return { g, wings, k };
});

// 나무와 꽃
for (const [x, z, s] of [[-9.6, 6.6, 1], [-7, 6.2, .8], [3.6, 6.8, .9], [6.6, 4.4, .7], [-1.4, 11.4, .8], [-12, -.6, .75], [2.4, -7.4, .85], [-1, -11.6, .8], [6, 10.2, .85], [-6.9, 1.6, .7]]) {
    put(tube(.16 * s, .24 * s, 1.3 * s, 10), M.wood, x, .6 * s, z);
    for (const [dx, y, dz, r] of [[0, 1.9, 0, 1], [.5, 1.5, .3, .7], [-.5, 1.6, -.2, .72]]) put(ball(r * s, 14), M.leaf, x + dx * s, y * s, z + dz * s);
}
for (let k = 0; k < 34; k++) { const a = k * 2.4, r = 5.2 + (k * 37 % 50) / 50 * 3.3; if (groundAt(Math.cos(a) * r, Math.sin(a) * r) === 'grass') put(ball(.13, 8), [M.cream, M.coral, M.sun][k % 3], Math.cos(a) * r, .12, Math.sin(a) * r); }

/* ---------- 듣는 동물 ---------- */
const me = { x: 0, z: 5.6, face: 0, swing: 0, ears: [0, 0] };
const hero = new T.Group(), body = new T.Group(); hero.add(body); scene.add(hero);
put(ball(.62, 32), M.cream, 0, .82, 0, body).scale.set(1, 1.08, .94);
for (const x of [-.22, .22]) { put(ball(.075, 12), M.dark, x, .95, .54, body); put(ball(.09, 12), M.shell, x * 1.65, .78, .47, body).scale.z = .5; }
put(ball(.07, 12), M.coral, 0, .83, .6, body); put(ball(.2, 14), M.white, 0, .55, -.58, body);
const feet = [-.25, .25].map(x => { const f = put(ball(.17, 14), M.coral, x, .13, .05, hero); f.scale.set(1, .75, 1.35); return f; });
const earShape = new T.LatheGeometry([[0, 0], [.13, .05], [.24, .35], [.27, .7], [.2, 1.02], [.08, 1.18], [0, 1.2]].map(p => new T.Vector2(...p)), 18);
const ears = [-1, 1].map(s => {                            // 앞을 볼 때 -1 은 제 오른쪽 귀(+z 를 보면 오른쪽이 -x)
    const g = new T.Group(); g.position.set(s * .27, 1.3, 0); g.rotation.z = -s * .28;
    put(earShape, M.coral, 0, 0, 0, g).scale.z = .55; const inside = put(earShape, M.inner, 0, .1, .07, g); inside.scale.set(.6, .78, .4);
    body.add(g);
    return { g, s };
});

/* ---------- 소리 ---------- */
let audio = null, sound = null, on = true, walking = false;
const heard = {}, stride = createStride({ length: 1.05, runFrom: 99 });
const LABEL = { fountain: '분수', sea: '파도', train: '기차', gull: '갈매기' };
const perches = gulls.map(() => [POST.x, POST.z, 5]);
function openEars() {
    if (sound) return;
    audio = openAudio({ volume: .6 });
    if (!audio) { $('say').textContent = '이 브라우저에서는 소리를 낼 수 없습니다.'; return; }
    sound = createSpatialSound(audio.ctx, audio.out);
    heard.fountain = sound.add('fountain', { ref: 3.4, max: 17, edge: FOUNTAIN_R }).at(0, 0);
    heard.sea = sound.add('sea', { ref: 3.2, max: 16 });
    heard.train = sound.add('engine', { ref: 4.5, max: 24, edge: 1, cruise: 4.5, joint: 2.6, bell: true, pitch: 1.35 });
    heard.gull = sound.add('gull', { ref: 9, max: 34, perches });
}
const yaw = () => { const f = camera.getWorldDirection(tmp); return yawOf(f.x, f.z); };
const tmp = new T.Vector3();
let muffle = 0, wasIn = false;
let broken = false;
function listen() {
    if (!sound || broken) return;
    try { hear(); } catch (e) { broken = true; audio.setActive(false); console.warn('소리를 멈춥니다.', e); }   // 소리 때문에 장면이 멈추지는 않게 한다
}
function hear() {
    const inside = Math.hypot(me.x - HUT.x, me.z - HUT.z) < HUT.r - .3;
    if (inside !== wasIn) { wasIn = inside; $('say').textContent = inside ? '조개집 안입니다. 바깥 소리가 먹먹하게 들립니다.' : '조개집에서 나왔습니다.'; }
    muffle = inside ? 1 : 0;
    heard.sea.at(...shoreFrom(me.x, me.z));
    heard.train.at(cars[0].position.x, cars[0].position.z);
    gulls.forEach((b, k) => { const p = b.g.position; perches[k][0] = p.x; perches[k][1] = p.z; perches[k][2] = p.y; });
    sound.update({ x: me.x, z: me.z, yaw: yaw() }, { muffle });
    let left = 0, right = 0;
    for (const tile of document.querySelectorAll('.tile')) {
        const s = heard[tile.dataset.sound], moving = tile.dataset.sound === 'train' ? clamp(s.speed / 3, 0, 1) : tile.dataset.sound === 'gull' && !(audio.ctx.currentTime < s.until) ? 0 : 1, v = on ? Math.sqrt(s.level * moving) * (1 - muffle * .5) : 0;
        left += v * v * (1 - s.pan) / 2; right += v * v * (1 + s.pan) / 2;
        const dot = tile.querySelector('i');
        dot.style.setProperty('--at', `${(s.pan / .8) * tile.querySelector('.track').clientWidth * .4}px`);
        dot.style.setProperty('--big', v < .06 ? 0 : (.25 + v * .75).toFixed(2));
    }
    me.ears = [Math.sqrt(left), Math.sqrt(right)];
}

/* ---------- 조작 ---------- */
let turn = .55, route = [], stuck = 0, since = 0;
const inHut = (x, z) => Math.hypot(x - HUT.x, z - HUT.z) < HUT.r;
// 조개집을 드나들 때는 입구를 거치고, 가로막히면 둘레를 돌아간다
function goTo(x, z) {
    const round = HUT.r + 1.2, gate = [HUT.x + round / Math.SQRT2, HUT.z + round / Math.SQRT2], out = inHut(me.x, me.z), into = inHut(x, z);
    route = [];
    if (out !== into || !out) {
        const a = out ? gate : [me.x, me.z], b = into ? gate : [x, z], vx = b[0] - a[0], vz = b[1] - a[1];
        const k = clamp(((HUT.x - a[0]) * vx + (HUT.z - a[1]) * vz) / Math.max(vx * vx + vz * vz, 1e-6), 0, 1);
        if (out) route.push(gate);
        if (Math.hypot(a[0] + vx * k - HUT.x, a[1] + vz * k - HUT.z) < HUT.r + .6) {
            const from = Math.atan2(a[1] - HUT.z, a[0] - HUT.x), to = Math.atan2(b[1] - HUT.z, b[0] - HUT.x), turnBy = Math.atan2(Math.sin(to - from), Math.cos(to - from)), n = Math.ceil(Math.abs(turnBy) / .6);
            for (let i = 0; i <= n; i++) route.push([HUT.x + Math.cos(from + turnBy * i / n) * round, HUT.z + Math.sin(from + turnBy * i / n) * round]);
        }
        if (into) route.push(gate);
    }
    route.push([x, z]);
    stuck = since = 0;
}
const held = new Set(), KEYS = { ArrowUp: 'f', KeyW: 'f', ArrowDown: 'b', KeyS: 'b', ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', KeyQ: 'q', KeyE: 'e' };
const used = () => setTimeout(() => $('how').classList.add('done'), 2500);
addEventListener('keydown', e => { if (!walking || !KEYS[e.code] || e.ctrlKey || e.metaKey || e.altKey) return; e.preventDefault(); held.add(KEYS[e.code]); route = []; used(); });
addEventListener('keyup', e => held.delete(KEYS[e.code]));
addEventListener('blur', () => held.clear());
const target = put(new T.RingGeometry(.28, .42, 32).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#ff6b4a' }), 0, .13); target.castShadow = false; target.visible = false;
let drag = null;
canvas.addEventListener('pointerdown', e => { if (!walking || drag || e.button !== 0) return; drag = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0 }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', e => { if (drag?.id !== e.pointerId) return; const dx = e.clientX - drag.x; drag.x = e.clientX; drag.far += Math.abs(dx) + Math.abs(e.clientY - drag.y); drag.y = e.clientY; if (drag.far > 8) turn -= dx * .007; });
canvas.addEventListener('pointercancel', () => { drag = null; });
canvas.addEventListener('pointerup', e => {
    if (drag?.id !== e.pointerId) return;
    const tapped = drag.far <= 8; drag = null; used();
    if (!tapped) return;
    const box = canvas.getBoundingClientRect(), ray = new T.Raycaster(), p = new T.Vector3();
    ray.setFromCamera(new T.Vector2((e.clientX - box.left) / box.width * 2 - 1, 1 - (e.clientY - box.top) / box.height * 2), camera);
    if (ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), 0), p)) goTo(p.x, p.z);
});
function move(dt) {
    turn += ((held.has('q') ? 1 : 0) - (held.has('e') ? 1 : 0)) * dt * 1.8;
    let dx = 0, dz = 0;
    const f = (held.has('f') ? 1 : 0) - (held.has('b') ? 1 : 0), r = (held.has('r') ? 1 : 0) - (held.has('l') ? 1 : 0);
    if (f || r) { dx = r * Math.cos(turn) - f * Math.sin(turn); dz = -r * Math.sin(turn) - f * Math.cos(turn); }
    while (!(f || r) && route.length && Math.hypot(route[0][0] - me.x, route[0][1] - me.z) < .15) { route.shift(); stuck = since = 0; }
    since += dt;
    if (stuck > .5 || since > 8) route = [];                      // 갈 수 없는 곳이면 그만둔다
    const goal = f || r ? null : route[0], end = route.at(-1);
    if (goal) { dx = goal[0] - me.x; dz = goal[1] - me.z; }
    target.visible = !!end; if (end) target.position.set(end[0], .13, end[1]);
    const d = Math.hypot(dx, dz);
    if (!d) return 0;
    const len = Math.min(WALK * dt, goal ? d : Infinity), base = Math.atan2(dx, dz);
    for (const off of [0, .5, -.5, 1, -1, 1.45, -1.45]) {          // 막히면 옆으로 미끄러져 돌아간다
        const a = base + off, x = me.x + Math.sin(a) * len, z = me.z + Math.cos(a) * len;
        if (!free(x, z)) continue;
        const before = goal ? d : 0;
        me.x = x; me.z = z; me.face += Math.atan2(Math.sin(a - me.face), Math.cos(a - me.face)) * Math.min(1, dt * 12);
        if (goal) stuck = Math.hypot(goal[0] - x, goal[1] - z) > before - len * .2 ? stuck + dt * .5 : 0;
        return len / dt;
    }
    stuck += dt;
    return 0;
}

/* ---------- 단추 ---------- */
$('start').addEventListener('click', () => {
    openEars();
    walking = true; document.body.classList.add('walking');
    $('intro').hidden = true; $('board').hidden = $('mute').hidden = false;
    canvas.focus({ preventScroll: true });
});
$('mute').addEventListener('click', () => { on = !on; audio?.setActive(on && !document.hidden); $('mute').classList.toggle('off', !on); $('mute').textContent = on ? '소리 켜짐' : '소리 꺼짐'; });
for (const tile of document.querySelectorAll('.tile')) tile.addEventListener('click', () => {
    const s = heard[tile.dataset.sound]; if (!s) return;
    s.on = !s.on; tile.setAttribute('aria-pressed', s.on); $('say').textContent = `${LABEL[tile.dataset.sound]} 소리를 ${s.on ? '켰습니다' : '껐습니다'}.`;
});
document.addEventListener('visibilitychange', () => { audio?.setActive(on && !document.hidden); stride.reset(); });

/* ---------- 한 프레임 ---------- */
let last = 0, slow = 0, angle = 1.2, speed = 0, rest = 0, grow = [0, 0], view = 0;
let far = 47, lift = 0;
function resize() {
    const w = innerWidth, h = innerHeight;
    // 세로 화면에서는 글자 위에 남은 자리에 섬이 들어가게 맞춘다
    if (!walking) { const room = $('intro').getBoundingClientRect().top, half = Math.min(w * .68, room * .58); far = upright.matches ? 15 * h / 2 / (Math.tan(19 * Math.PI / 180) * Math.max(half, 60)) : 47; lift = upright.matches ? .5 - room * .47 / h : 0; }
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize(); document.fonts?.ready.then(resize);
function frame(now) {
    requestAnimationFrame(frame);
    const dt = clamp((now - last) / 1000, 0, .1), t = now / 1000; last = now;
    if (!dt) return;
    // 기차: 남쪽 역에서 3초 쉰다
    const lap = ((angle - Math.PI / 2) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2), ahead = (Math.PI * 2 - lap) * RAIL;
    if (rest > 0) { rest -= dt; if (rest <= 0) angle += .02; } else { speed += (Math.min(4.5, .35 + Math.sqrt(2 * 1.1 * Math.max(0, ahead))) - speed) * Math.min(1, dt * 1.6); angle += speed * dt / RAIL; if (ahead < speed * dt + .06) { rest = 3; speed = 0; } }
    cars.forEach((c, k) => { const a = angle - k * .23; c.position.set(Math.cos(a) * RAIL, 0, Math.sin(a) * RAIL); c.rotation.y = -a; });
    gulls.forEach(({ g, wings, k }) => { const a = t * (.45 + k * .07) + k * 2.1, r = 2.6 + k * 1.1; g.position.set(POST.x + Math.cos(a) * r, 5.6 + k * .8 + Math.sin(t * .8 + k) * .3, POST.z + Math.sin(a) * r); g.rotation.y = -a; const w = Math.sin(t * 5 + k * 2) * .45; wings[0].rotation.z = w; wings[1].rotation.z = -w; });
    for (let k = 0; k < 70; k++) { const a = k * 2.399, u = (t * .85 + k / 70) % 1, r = .15 + u * (1.05 + (k % 5) * .08); dot.position.set(Math.cos(a) * r, 2.05 + u * 3.1 * (1 - u) - u * u * 1.35, Math.sin(a) * r); dot.scale.setScalar(1.25 - u * .6); dot.updateMatrix(); drops.setMatrixAt(k, dot.matrix); }
    drops.instanceMatrix.needsUpdate = true;
    if (!reduced.matches) foam.forEach((m, k) => { const s = 1 + Math.sin(t * .7 + k * 1.3) * .012; m.scale.set(s, 1, s); });

    const v = walking ? move(dt) : 0;
    me.swing = v ? me.swing + v * dt / 1.05 * Math.PI : me.swing;
    hero.position.set(me.x, groundAt(me.x, me.z) === 'sand' ? -.08 : .07, me.z); hero.rotation.y = me.face;
    const s = v ? Math.sin(me.swing) : 0;
    feet[0].position.z = .05 + s * .28; feet[1].position.z = .05 - s * .28; feet[0].position.y = .13 + Math.max(0, Math.cos(me.swing)) * (v ? .16 : 0); feet[1].position.y = .13 + Math.max(0, -Math.cos(me.swing)) * (v ? .16 : 0);
    body.position.y = v && !reduced.matches ? Math.abs(Math.cos(me.swing)) * .09 : 0;
    if (walking) { const step = stride.move(me.x, me.z, dt); if (step && sound && on) sound.step(groundAt(me.x, me.z), { ...step, volume: .8 }); }

    // 화면 오른쪽에 있는 귀가 오른쪽 소리를 듣는다
    const demo = walking ? me.ears : [.35 + Math.sin(t * 1.1) * .3, .35 - Math.sin(t * 1.1) * .3];
    ears.forEach((ear, i) => { const side = ear.s * Math.cos(me.face - turn), want = demo[0] + (demo[1] - demo[0]) * (side + 1) / 2; grow[i] += (want - grow[i]) * Math.min(1, dt * 7); const k = .45 + clamp(grow[i], 0, 1.3) * 1.75; ear.g.scale.set(.65 + k * .4, k, .65 + k * .4); });

    // 카메라: 처음에는 섬 전체, 걷기 시작하면 뒤를 따라간다
    view += ((walking ? 1 : 0) - view) * (reduced.matches ? 1 : Math.min(1, dt * 2.2));
    const tall = upright.matches, e = view * view * (3 - 2 * view);
    if (!walking && !reduced.matches) turn += dt * .05;
    const dist = far * (1 - e) + (tall ? 21 : 16) * e, up = .72 - e * .12, cx = me.x * e, cz = me.z * e;
    camera.position.set(cx + Math.sin(turn) * Math.cos(up) * dist, Math.sin(up) * dist + 1, cz + Math.cos(turn) * Math.cos(up) * dist); camera.lookAt(cx, 1, cz);
    const w = innerWidth, h = innerHeight;
    camera.setViewOffset(w, h, tall ? 0 : -w * .2 * (1 - e), tall ? h * (lift * (1 - e) + .04 * e) : h * .05 * e, w, h);
    camera.updateMatrixWorld();
    if (walking && now - slow > 100) { slow = now; listen(); }
    renderer.render(scene, camera);
}
requestAnimationFrame(frame);
if (new URLSearchParams(location.search).has('check')) window.__demo = { me, heard, camera, scene, get audio() { return audio; }, get sound() { return sound; }, set turn(v) { turn = v; }, get turn() { return turn; }, free, groundAt, cars, goTo, get route() { return route; } };
}
