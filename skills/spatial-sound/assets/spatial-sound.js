// 공간 소리: 음원 파일 없이 Web Audio 로 소리를 만들고, 듣는 자리에서의 거리로 크기를, 방향으로 좌우를 정한다.
// 쓰는 법은 SKILL.md, 소리마다의 설정은 references/sounds.md 에 있다. 바깥 라이브러리를 쓰지 않는다.
//
//   const audio = openAudio();                          // 누름이나 글쇠 입력 안에서 부른다
//   const sound = createSpatialSound(audio.ctx, audio.out);
//   const fountain = sound.add('fountain', { ref: 6, max: 30, edge: 2.5 });
//   fountain.at(0, 0);
//   sound.update({ x, z, yaw });                        // 초당 열 번이면 충분하다
//   sound.step('grass');                                // 한 걸음에 한 번

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// ref: 소리가 반 아래로 줄어드는 거리(max 가 ref 의 네댓 배일 때 0.45쯤), max: 완전히 사라지는 거리. 단위는 그 장면의 단위와 같다
export const loudness = (d, { ref, max }) => (d >= max ? 0 : (1 - (d / max) ** 2) ** 2 / (1 + (d / ref) ** 2));

// 카메라가 보는 쪽(수평 성분)으로 yaw 를 구한다. yaw 0 은 -z 를 보는 것이고 그때 오른쪽은 +x 다(Three.js 와 같다)
export const yawOf = (forwardX, forwardZ) => Math.atan2(-forwardX, -forwardZ);

const OPEN_HZ = 18000, MUFFLED_HZ = 420;               // 실내나 물속에서는 바깥 소리의 높은 음이 막힌다
const PAN_WIDTH = 0.8;                                 // 한쪽 귀에서 완전히 사라지면 이어폰에서 어색하다

/* ================= 소리의 종류 =================
   함수 하나가 소리 하나다. (kit, to, options, source) 를 받아 재료를 to 에 잇고 { before, tick } 을 돌려준다.
   before(t): 자리를 정하기 전에 부른다. tick(t): 크기와 좌우가 정해진 다음에 부른다. 둘 다 없어도 된다. */

function fountain(kit, to, { frozen = false }, source) {
    const wash = kit.gain(frozen ? 0.05 : 0.34, to), body = kit.gain(frozen ? 0.04 : 0.4, to);
    kit.loop('white', kit.filter('highpass', 900, 0.5, kit.filter('lowpass', 4200, 0.4, wash)));
    kit.loop('pink', kit.filter('bandpass', 620, 0.7, body));
    kit.sway(0.43, frozen ? 0.012 : 0.06, wash.gain);
    kit.sway(1.7, frozen ? 0.008 : 0.06, body.gain);
    let next = 0;
    return {
        tick(t) {
            if (t < next) return;
            next = t + (frozen ? 0.75 : 0.13) * kit.vary(0.6);
            if (source.level < 0.03) return;
            const at = t + kit.random() * 0.1;         // 부르는 박자가 들리지 않게 흩뜨린다
            if (frozen) kit.tone(at, to, { from: 1900 + kit.random() * 1500, peak: 0.13 * kit.vary(0.4), dec: 0.09 });
            else { const f = 650 + kit.random() * 1100; kit.tone(at, to, { from: f, till: f * 1.35, sweep: 0.04, peak: 0.12 * kit.vary(0.5), dec: 0.02 }); }
        },
    };
}
fountain.reach = { ref: 6, max: 30 };

// 낮게 깔리는 물결과 물가의 거품이 서로 다른 박자로 밀려온다
function sea(kit, to) {
    const swell = kit.gain(0.42, to), foam = kit.gain(0.1, to);
    kit.loop('pink', kit.filter('lowpass', 520, 0.3, swell));
    kit.loop('white', kit.filter('bandpass', 2100, 0.4, foam));
    kit.sway(0.11, 0.2, swell.gain); kit.sway(0.067, 0.1, swell.gain);
    kit.sway(0.11, 0.055, foam.gain); kit.sway(0.173, 0.03, foam.gain);
}
sea.reach = { ref: 9, max: 42 };

// 탈것: 자리가 바뀌는 것을 보고 스스로 빠르기를 잰다. 빠를수록 음이 높아지고 커진다
//   cruise: 평소 빠르기(초당 거리), top: 이보다 빠르게 계산돼도 여기까지만 높인다
//   joint: 덜컹이는 간격(0 이면 소리 없음), bell: 떠날 때 종을 치는가
function engine(kit, to, { cruise = 6, top = cruise * 1.7, joint = 0, bell = false, pitch = 1 }, source) {
    const motorGain = kit.gain(0, to), whineGain = kit.gain(0, to), rumbleGain = kit.gain(0, to);
    const motor = kit.osc('sawtooth', 46 * pitch, kit.filter('lowpass', 380 * pitch, 0.6, motorGain));
    const whine = kit.osc('triangle', 140 * pitch, whineGain);
    kit.loop('pink', kit.filter('lowpass', 210, 0.5, rumbleGain));
    let last = null;
    source.speed = 0;
    return {
        tick(t) {
            const dt = last ? t - last.t : 0, gone = last ? Math.hypot(source.x - last.x, source.z - last.z) : 0;
            // 한꺼번에 멀리 옮겨 갔거나 한동안 재지 못했으면 처음부터 다시 잰다. 잇달아 멀리 가면 옮긴 것이 아니라 빠른 것이다
            const leap = gone > top * 4 * Math.max(dt, 0.1);
            if (!last || dt > 1 || (leap && !last.leap)) { last = { x: source.x, z: source.z, t, run: 0, seen: false, still: false, leap }; source.speed = 0; }
            else if (dt > 0.02) {
                const v = gone / dt;
                source.speed = last.seen ? source.speed + (v - source.speed) * 0.35 : v;
                Object.assign(last, { x: source.x, z: source.z, t, leap, seen: true, run: last.run + gone });
            }
            const v = Math.min(source.speed, top), k = clamp(v / cruise, 0, 1), rate = v / cruise;
            kit.glide(motor.frequency, (46 + rate * 48) * pitch); kit.glide(whine.frequency, (140 + rate * 204) * pitch);
            kit.glide(motorGain.gain, k * 0.16); kit.glide(whineGain.gain, k * 0.018); kit.glide(rumbleGain.gain, k * 0.75);
            if (!last.seen) return;                    // 자리를 한 번 더 보아야 서 있는지 달리는지 안다
            if (k < 0.025) last.still = true;
            else if (last.still && k > 0.08) {
                last.still = false;
                if (bell) for (const w of [0, 0.24]) { kit.tone(t + w, to, { from: 1568, peak: 0.13, dec: 0.16 }); kit.tone(t + w, to, { from: 4210, peak: 0.03, dec: 0.05 }); }
            }
            if (joint > 0 && last.run >= joint) {
                last.run %= joint;
                if (source.level > 0.02) for (const w of [0, clamp(0.12 / Math.max(rate, 0.17), 0.06, 0.2)]) {
                    kit.tone(t + w, to, { from: 105, till: 62, peak: 0.22, dec: 0.035 });
                    kit.burst(t + w, to, { hz: 900, peak: 0.09, dec: 0.014 });
                }
            }
        },
    };
}
engine.reach = { ref: 9, max: 45 };

// 새: 맴도는 자리(perches) 가운데 하나에서 이따금 운다. rest 를 키우면 뜸해진다(밤에는 4쯤)
function gull(kit, to, { perches = null }, source) {
    const throat = kit.filter('bandpass', 1900, 0.8, to);
    let next = 0, due = false;
    return {
        before(t) {
            due = t >= next;
            if (!due) return;
            next = t + (5 + kit.random() * 8) * (source.rest ?? 1);
            if (perches?.length) source.at(...perches[Math.floor(kit.random() * perches.length)]);
        },
        tick(t) {
            if (!due || source.level < 0.01) return;
            const calls = 2 + Math.floor(kit.random() * 3), base = 900 * kit.vary(0.12);
            let at = t + 0.3;                          // 크기와 좌우가 옮겨 간 다음에 운다
            for (let i = 0; i < calls; i++) {
                const len = (i ? 0.2 : 0.34) * kit.vary(0.15);
                kit.cry(at, throat, { from: base, top: base * 1.6, till: base * 0.85, len, peak: 0.34 });
                at += len + 0.07 + kit.random() * 0.08;
            }
            source.until = at;                         // 이때까지 운다(ctx.currentTime 기준)
        },
    };
}
gull.reach = { ref: 20, max: 75, soft: 7 };

export const KINDS = { fountain, sea, engine, gull };

const vary = (random, k) => 1 + (random() * 2 - 1) * k;
const STEP = {
    stone: [1.7, (kit, t, to, k) => { kit.burst(t, to, { hz: 1700 * kit.vary(0.12), peak: 0.15 * k, dec: 0.013 }); kit.tone(t, to, { from: 150, till: 85, peak: 0.1 * k, dec: 0.018 }); }],
    wood: [1.2, (kit, t, to, k) => { kit.tone(t, to, { type: 'triangle', from: 230 * kit.vary(0.08), till: 150, peak: 0.2 * k, dec: 0.03 }); kit.burst(t, to, { hz: 850, peak: 0.1 * k, dec: 0.014 }); }],
    grass: [4, (kit, t, to, k) => { kit.burst(t, to, { hz: 3000 * kit.vary(0.15), q: 0.5, peak: 0.075 * k, dec: 0.035 }); kit.burst(t, to, { type: 'lowpass', hz: 420, peak: 0.12 * k, dec: 0.02 }); }],
    sand: [3.5, (kit, t, to, k) => { kit.burst(t, to, { hz: 1000 * kit.vary(0.1), q: 0.4, peak: 0.12 * k, dec: 0.045 }); }],
    snow: [2.6, (kit, t, to, k) => { for (let i = 0; i < 3; i++) kit.burst(t + i * 0.024 * kit.vary(0.3), to, { type: 'highpass', hz: 2300 * kit.vary(0.2), peak: (0.075 - i * 0.015) * k, dec: 0.012 }); kit.burst(t, to, { type: 'lowpass', hz: 360, peak: 0.15 * k, dec: 0.03 }); }],
};
export const GROUNDS = Object.keys(STEP);

/* ================= 재료 ================= */
// 이어 붙인 자리가 들리지 않게 끝을 처음과 겹친다
function noiseLoop(ctx, random, seconds, pink) {
    const n = Math.floor(ctx.sampleRate * seconds), lap = Math.floor(ctx.sampleRate * 0.2);
    const raw = new Float32Array(n + lap);
    let a = 0, b = 0, c = 0;
    for (let i = 0; i < raw.length; i++) {
        const w = random() * 2 - 1;
        if (!pink) { raw[i] = w * 0.6; continue; }
        a = 0.99765 * a + w * 0.099046; b = 0.963 * b + w * 0.2965164; c = 0.57 * c + w * 1.0526913;
        raw[i] = (a + b + c + w * 0.1848) * 0.16;
    }
    const buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    d.set(raw.subarray(0, n));
    for (let i = 0; i < lap; i++) { const k = i / lap; d[i] = raw[i] * Math.sqrt(k) + raw[n + i] * Math.sqrt(1 - k); }
    return buf;
}

// 계속 도는 재료는 owned 에 적어 두었다가 소리를 없앨 때 함께 멈춘다. 짧은 소리는 스스로 끝난다
function createKit(ctx, random, noise, owned) {
    const kit = {
        ctx, random,
        // 직접 만든 노드를 맡긴다. 소리를 없앨 때 함께 멈춘다
        own(node) { owned.push(node); return node; },
        vary: k => vary(random, k),
        gain(v, to) { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; },
        filter(type, hz, q, to) { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = hz; f.Q.value = q; f.connect(to); return f; },
        loop(color, to) {
            const s = ctx.createBufferSource();
            s.buffer = noise[color]; s.loop = true; s.connect(to);
            s.start(0, random() * s.buffer.duration);
            owned.push(s);
            return s;
        },
        osc(type, hz, to) { const o = ctx.createOscillator(); o.type = type; o.frequency.value = hz; o.connect(to); o.start(); owned.push(o); return o; },
        // 값을 천천히 흔든다. 늘 똑같은 잡음은 금세 기계 소리로 들린다
        sway(hz, depth, param) { const g = ctx.createGain(); g.gain.value = depth; g.connect(param); kit.osc('sine', hz, g); },
        burst(t, to, { type = 'bandpass', hz, q = 0.7, peak, dec }) {
            const s = ctx.createBufferSource(), g = ctx.createGain();
            s.buffer = noise.white;
            g.gain.setValueAtTime(0, t);
            g.gain.linearRampToValueAtTime(peak, t + 0.003);
            g.gain.setTargetAtTime(0, t + 0.003, dec);
            s.connect(kit.filter(type, hz, q, g)); g.connect(to);
            s.start(t, random() * 2.4); s.stop(t + dec * 8 + 0.01);
        },
        tone(t, to, { type = 'sine', from, till = from, sweep = 0.05, peak, dec }) {
            const o = ctx.createOscillator(), g = ctx.createGain();
            o.type = type;
            o.frequency.setValueAtTime(from, t);
            o.frequency.exponentialRampToValueAtTime(till, t + sweep);
            g.gain.setValueAtTime(0, t);
            g.gain.linearRampToValueAtTime(peak, t + 0.004);
            g.gain.setTargetAtTime(0, t + 0.004, dec);
            o.connect(g); g.connect(to);
            o.start(t); o.stop(t + dec * 8 + 0.01);
        },
        cry(t, to, { type = 'sawtooth', from, top, till, len, peak }) {
            const o = ctx.createOscillator(), a = ctx.createGain();
            o.type = type;
            o.frequency.setValueAtTime(from, t);
            o.frequency.linearRampToValueAtTime(top, t + len * 0.3);
            o.frequency.exponentialRampToValueAtTime(till, t + len);
            a.gain.setValueAtTime(0, t);
            a.gain.linearRampToValueAtTime(peak, t + len * 0.25);
            a.gain.linearRampToValueAtTime(0, t + len);
            o.connect(a); a.connect(to);
            o.start(t); o.stop(t + len + 0.02);
        },
        // 값이 달라졌을 때만 부드럽게 옮긴다. 바로 넣으면 '틱' 소리가 난다
        glide(param, v, tc = 0.12) {
            if (param._to !== undefined && Math.abs(param._to - v) <= Math.abs(v) * 0.01 + 1e-4) return;
            param._to = v;
            param.setTargetAtTime(v, ctx.currentTime, tc);
        },
    };
    return kit;
}

/* ================= 공간 ================= */
export function createSpatialSound(ctx, out, { random = Math.random } = {}) {
    const noise = { white: noiseLoop(ctx, random, 3, false), pink: noiseLoop(ctx, random, 7, true) };
    const kit = createKit(ctx, random, noise, []);
    const panner = to => { if (!ctx.createStereoPanner) return null; const p = ctx.createStereoPanner(); p.connect(to); return p; };
    const wall = kit.filter('lowpass', OPEN_HZ, 0.3, out);
    const outside = kit.gain(1, wall);
    const feet = [-0.12, 0.12].map(v => { const p = panner(out); if (p) p.pan.value = v; return p ?? out; });
    const sources = new Set();
    let foot = 1, stepped = -1;

    return {
        // kind: KINDS 의 이름이나 직접 만든 함수
        // options: ref, max, soft, edge(소리 나는 것의 반지름), volume 과 그 소리의 설정
        add(kind, options = {}) {
            const make = typeof kind === 'function' ? kind : KINDS[kind];
            if (!make) throw new Error(`모르는 소리입니다: ${kind}. 쓸 수 있는 것: ${Object.keys(KINDS).join(', ')}`);
            const reach = { ref: 7, max: 35, ...make.reach };
            for (const k of ['ref', 'max', 'soft']) if (options[k] !== undefined) reach[k] = options[k];
            if (!(reach.ref > 0 && reach.max > 0)) throw new Error('ref 와 max 는 0보다 커야 합니다.');
            reach.soft ??= reach.ref * 0.8;            // 이보다 가까우면 좌우를 가운데로 모은다
            const pan = panner(outside), gain = kit.gain(0, pan ?? outside), owned = [];
            let placed = false;
            const source = {
                x: 0, y: 0, z: 0, level: 0, pan: 0,
                volume: options.volume ?? 1, edge: options.edge ?? 0, on: true,
                at(x, z, y = 0) { this.x = x; this.z = z; this.y = y; placed = true; return this; },
                // 다시 쓰지 않을 때 부른다. 부르지 않으면 재료가 계속 돌아 전기를 먹는다
                remove() {
                    if (!sources.delete(source)) return;
                    source.level = 0;
                    kit.glide(gain.gain, 0, 0.05);
                    const end = ctx.currentTime + 0.4;
                    for (const n of owned) n.stop(end);
                    if (owned.length) owned[0].onended = () => { gain.disconnect(); pan?.disconnect(); };
                },
                _tick(t, me, right) {
                    voice.before?.(t);
                    const dx = source.x - me.x, dy = source.y - (me.y ?? 0), dz = source.z - me.z, d = Math.hypot(dx, dy, dz);
                    if (!Number.isFinite(d)) return;       // 자리를 모르는 소리는 앞의 상태를 두고, 나머지는 계속한다
                    source.level = source.on && placed ? loudness(Math.max(0, d - source.edge), reach) * source.volume : 0;
                    // 바로 곁에서는 좌우가 휙휙 바뀌지 않게 가운데로 모은다
                    source.pan = clamp((dx * right[0] + dz * right[1]) / Math.max(d, reach.soft, 1e-6), -1, 1) * PAN_WIDTH;
                    kit.glide(gain.gain, source.level);
                    if (pan) kit.glide(pan.pan, source.pan);
                    voice.tick?.(t);
                },
            };
            const voice = make(createKit(ctx, random, noise, owned), gain, options, source) ?? {};
            sources.add(source);
            return source;
        },
        // me: { x, z, y?, yaw } 또는 { x, z, right: [x, z] }. right 는 카메라의 오른쪽이고, yaw 의 뜻이 다른 엔진에서 쓴다
        // muffle: 0 바깥, 1 실내나 물속
        update(me, { muffle = 0 } = {}) {
            let right = [Math.cos(me.yaw ?? 0), -Math.sin(me.yaw ?? 0)];
            if (me.right) { const n = Math.hypot(...me.right) || 1; right = me.right.map(v => v / n); }
            if (![me.x, me.y ?? 0, me.z, ...right].every(Number.isFinite)) return;    // 자리를 아직 모르면 앞의 상태를 둔다
            const m = clamp(muffle, 0, 1);
            kit.glide(wall.frequency, OPEN_HZ * (MUFFLED_HZ / OPEN_HZ) ** m, 0.15);
            kit.glide(outside.gain, 1 - m * 0.5, 0.15);
            for (const s of [...sources]) s._tick(ctx.currentTime, me, right);
        },
        // ground: GROUNDS 가운데 하나. 모르는 이름이면 돌로 친다
        step(ground = 'stone', { running = false, volume = 1 } = {}) {
            if (ctx.currentTime === stepped) return;       // 소리가 멈춘 동안의 걸음을 쌓아 두면 켜는 순간 한꺼번에 터진다
            stepped = ctx.currentTime;
            foot ^= 1;
            const [level, play] = STEP[ground] ?? STEP.stone;
            play(kit, ctx.currentTime + 0.004, feet[foot], level * volume * (running ? 1.25 : 1) * kit.vary(0.15));
        },
        // 바깥 소리를 모두 가라앉힌다. 다음 update() 에서 돌아온다
        hush() { kit.glide(outside.gain, 0); },
        get sources() { return [...sources]; },
    };
}

/* ================= 자리 재기 ================= */
// 넓은 곳(바다, 숲, 강)의 소리는 한 점이 아니라 듣는 이에게 가장 가까운 곳에서 난다. 칸마다 그 자리를 미리 구해 둔다
//   inside(gx, gz): 그 칸이 소리 나는 곳인가. origin: 첫 칸 모서리의 [x, z]. cell: 칸의 크기
export function createArea({ width: W, height: H, origin = [0, 0], cell = 1, inside }) {
    const from = new Int32Array(W * H).fill(-1);
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) if (inside(x, z)) from[z * W + x] = z * W + x;
    const far = (i, s) => (s < 0 ? Infinity : ((i % W) - (s % W)) ** 2 + (((i / W) | 0) - ((s / W) | 0)) ** 2);
    const pull = (x, z, nx, nz) => {
        if (nx < 0 || nz < 0 || nx >= W || nz >= H) return;
        const i = z * W + x, s = from[nz * W + nx];
        if (far(i, s) < far(i, from[i])) from[i] = s;
    };
    for (let round = 0; round < 2; round++) {          // 위에서 아래로, 아래에서 위로 훑으며 가까운 자리를 물려준다
        for (let z = 0; z < H; z++) {
            for (let x = 0; x < W; x++) { pull(x, z, x - 1, z); pull(x, z, x - 1, z - 1); pull(x, z, x, z - 1); pull(x, z, x + 1, z - 1); }
            for (let x = W - 1; x >= 0; x--) pull(x, z, x + 1, z);
        }
        for (let z = H - 1; z >= 0; z--) {
            for (let x = W - 1; x >= 0; x--) { pull(x, z, x + 1, z); pull(x, z, x + 1, z + 1); pull(x, z, x, z + 1); pull(x, z, x - 1, z + 1); }
            for (let x = 0; x < W; x++) pull(x, z, x - 1, z);
        }
    }
    return {
        // 가장 가까운 자리 [x, z]. 그런 곳이 없으면 null. 이미 그 안에 있으면 자기 자리다. 지도 밖에서도 부를 수 있다
        nearest(x, z) {
            const gx = clamp(Math.floor((x - origin[0]) / cell), 0, W - 1), gz = clamp(Math.floor((z - origin[1]) / cell), 0, H - 1);
            const s = from[gz * W + gx];
            if (!(s >= 0)) return null;
            const left = origin[0] + (s % W) * cell, top = origin[1] + ((s / W) | 0) * cell;
            return [clamp(x, left, left + cell), clamp(z, top, top + cell)];
        },
    };
}

// 움직인 거리로 걸음을 센다. 프레임 수로 세면 느린 기기에서 발이 엉킨다
//   length: 한 걸음의 길이, runFrom: 이보다 빠르면 달리는 것, jump: 한 번에 이만큼 옮겨 가면 걸은 것이 아니다
export function createStride({ length = 1.2, runFrom = 5.5, jump = length * 1.25 } = {}) {
    let last = null, run = 0;
    return {
        // 발을 디딜 때만 { running } 을, 그 밖에는 null 을 돌려준다
        move(x, z, dt) {
            if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
            const d = last ? Math.hypot(x - last[0], z - last[1]) : 0;
            last = [x, z];
            if (d > jump) { run = 0; return null; }
            if (d <= length * 0.08 * dt) { run = Math.min(run, length * 0.6); return null; }
            run += d;
            if (run < length) return null;
            run %= length;
            return { running: d / Math.max(dt, 1e-3) > runFrom };
        },
        // 탈것에 타거나 건물에 들어갔을 때
        reset() { last = null; run = 0; },
    };
}

/* ================= 내보내기 ================= */
// 여러 소리가 겹쳐도 찢어지지 않게 마지막에 한 번 누른다
function connectOut(ctx, volume) {
    const out = ctx.createGain(), limit = ctx.createDynamicsCompressor();
    out.gain.value = volume;
    limit.threshold.value = -8; limit.ratio.value = 6; limit.attack.value = 0.003; limit.release.value = 0.2;
    out.connect(limit); limit.connect(ctx.destination);
    return out;
}

// 브라우저는 사람이 누르기 전에는 소리를 내지 못하게 한다. 그러니 누름이나 글쇠 입력 안에서 부른다
//   ctx: 음악이 쓰던 AudioContext 가 있으면 넘긴다. 그때는 이 소리만 줄이고 문맥을 멈추거나 닫지 않는다
export function openAudio({ volume = 0.5, ctx: shared = null } = {}) {
    const Context = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!shared && !Context) return null;                         // 소리가 없어도 장면은 돌아야 한다
    const ctx = shared ?? new Context(), out = connectOut(ctx, volume);
    let active = true, timer = 0, closed = false;
    const wake = () => { if (active && !closed && ctx.state !== 'running') ctx.resume().catch(() => {}); };
    const events = ['pointerup', 'touchend', 'keydown'];
    for (const e of events) addEventListener(e, wake, { passive: true });    // 전화가 왔다 가면 다시 깨워야 하는 기기가 있다
    wake();
    return {
        ctx, out,
        // 화면을 떠나면 false. 줄인 다음에 멈춰야 '틱' 소리가 나지 않는다
        setActive(on) {
            if (closed) return;
            active = on;
            clearTimeout(timer);
            out.gain.setTargetAtTime(on ? volume : 0, ctx.currentTime, 0.08);
            // 멈추는 사이에 다시 켰으면 멈춘 다음에 깨운다. Firefox 는 그러지 않으면 멈춘 채로 남는다
            if (on) wake(); else if (!shared) timer = setTimeout(() => { if (!active) ctx.suspend().then(wake, () => {}); }, 450);
        },
        setVolume(v) { volume = v; if (active) out.gain.setTargetAtTime(v, ctx.currentTime, 0.08); },
        close() { closed = true; clearTimeout(timer); for (const e of events) removeEventListener(e, wake); out.disconnect(); return shared ? Promise.resolve() : ctx.close(); },
    };
}

/* ================= 재기: 소리를 듣지 않고도 확인한다 ================= */
// 장치 없이 seconds 초를 계산한다. 크롬 계열에서만 돈다(Firefox 에는 OfflineAudioContext.suspend 가 없다). setup(sound) 의 결과를 frame(sound, t, 그 결과) 에 초당 열 번 넘긴다
export async function renderScene(seconds, setup, frame, { volume = 0.5, seed = 1 } = {}) {
    const ctx = new OfflineAudioContext(2, Math.ceil(seconds * 44100), 44100);
    if (!ctx.suspend) throw new Error('renderScene 은 크롬 계열 브라우저에서 돌립니다. 이 브라우저에는 OfflineAudioContext.suspend 가 없습니다.');
    let s = seed >>> 0;
    const random = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    const sound = createSpatialSound(ctx, connectOut(ctx, volume), { random });
    const made = setup?.(sound);
    let failed = null;
    for (let k = 0; k * 0.1 < seconds; k++) ctx.suspend(k * 0.1).then(() => { try { frame(sound, k * 0.1, made); } catch (e) { failed ??= e; } ctx.resume(); });
    const buffer = await ctx.startRendering();
    if (failed) throw failed;
    return buffer;
}

// peak: 가장 큰 값(1 을 넘으면 찢어진다), left·right: 양쪽 크기(dB), bright: 높은 음이 많을수록 크다, bad: 숫자가 아닌 표본의 수
//   from, to: 잴 구간(초). 소리가 자리를 잡는 처음 1초는 뺀다
export function measure(buffer, { from = Math.min(1, buffer.duration / 4), to = buffer.duration } = {}) {
    const L = buffer.getChannelData(0), R = buffer.getChannelData(1);
    const a = Math.floor(from * buffer.sampleRate) + 1, b = Math.min(L.length, Math.floor(to * buffer.sampleRate));
    if (!(b > a)) throw new RangeError('잴 구간이 비어 있습니다. from 과 to 를 확인하세요.');
    let peak = 0, l = 0, r = 0, slope = 0, bad = 0;
    for (let i = a; i < b; i++) {
        if (!Number.isFinite(L[i]) || !Number.isFinite(R[i])) { bad++; continue; }
        peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
        l += L[i] ** 2; r += R[i] ** 2;
        slope += (L[i] - L[i - 1]) ** 2 + (R[i] - R[i - 1]) ** 2;
    }
    const n = b - a, db = v => 10 * Math.log10(v / n + 1e-12);
    return { peak, left: db(l), right: db(r), bright: Math.sqrt(slope / (l + r + 1e-12)), bad };
}
