# 소리마다의 설정

- [준비된 소리](#준비된-소리)
- [발소리](#발소리)
- [직접 만들기](#직접-만들기)
- [나머지 함수](#나머지-함수)
- [진짜처럼 들리게 하는 법](#진짜처럼-들리게-하는-법)

## 준비된 소리

`sound.add(이름, 설정)`이 돌려주는 것을 `.at(x, z, y)`로 놓는다. 어느 소리에나 있는 것은 이렇다.

- 설정: `ref`, `max`, `edge`(물건의 반지름, 기본 0), `soft`(이보다 가까우면 좌우를 가운데로 모은다, 기본 `ref`의 0.8), `volume`(기본 1)
- 돌려받은 것에서 바꾸기: `volume`, `edge`, `on`(거짓이면 소리만 멎음), `remove()`(다시 쓰지 않을 때)
- 돌려받은 것에서 읽기: `level`(지금 크기), `pan`(왼쪽 -0.8 ~ 오른쪽 0.8), `x`·`y`·`z`

| 이름 | 소리 | 기본 `ref`·`max` | 따로 있는 설정 |
|---|---|---|---|
| `fountain` | 분수, 샘, 작은 폭포 | 6 · 30 | `frozen: true`면 물소리가 거의 사라지고 고드름 끝의 물방울이 뜸하게 떨어진다 |
| `sea` | 바다, 큰 호수 | 9 · 42 | 없음. `createArea`의 `nearest`로 가장 가까운 물가에 옮겨 놓는다 |
| `engine` | 전차, 기차, 차, 배 | 9 · 45 | `cruise` 평소 빠르기(초당 거리, 기본 6. 그 장면의 실제 값으로 바꾼다), `top` 음이 더 높아지지 않는 빠르기(기본 `cruise`의 1.7배), `joint` 덜컹이는 간격(0이면 없음), `bell` 떠날 때 종, `pitch` 큰 것은 0.7, 작은 것은 1.5 |
| `gull` | 갈매기 | 20 · 75 | `perches: [[x, z, y], ...]` 가운데 하나에서 운다. 돌려받은 것의 `rest`를 4로 하면 네 배 뜸해진다(밤). `until`은 울음이 끝나는 `ctx.currentTime` |

`engine`은 자리가 바뀌는 것을 보고 빠르기를 스스로 잰다. 그러니 `at`과 `update`를 규칙적으로 부르기만 하면 되고, 서 있으면 저절로 조용하다. 한 번에 멀리 옮기면 순간 이동으로 보고 그때는 소리를 내지 않는다. 방문자가 타고 있으면 `volume`을 0.6쯤으로 낮춘다.

## 발소리

`sound.step(땅, { running, volume })`. 땅은 `stone`, `wood`, `grass`, `sand`, `snow`이고 모르는 이름은 돌로 친다. `GROUNDS`에 이 이름들이 들어 있다. 다섯의 크기 차이는 9dB 안쪽이고, 장면에 견주어 크거나 작으면 `volume`으로 맞춘다.

걸음은 `createStride`로 센다. `length`는 화면 속 다리가 한 번 내딛는 거리와 같게 한다. 다르면 발이 땅에 닿지 않을 때 소리가 난다. 한 프레임에 `jump`(기본 `length`의 1.25배)보다 멀리 가면 옮겨 놓은 것으로 보고 걸음으로 세지 않는다.

## 직접 만들기

이름 대신 함수를 넘긴다. `to`에 이은 것은 거리와 방향이 저절로 붙는다.

```js
function campfire(kit, to, options, source) {
    kit.loop('pink', kit.filter('lowpass', 300, 0.5, kit.gain(0.5, to)));      // 낮게 타는 소리
    let next = 0;
    return {
        tick(t) {                                     // 크기와 좌우가 정해진 뒤에 불린다
            if (t < next || source.level < 0.02) return;
            next = t + 0.25 * kit.vary(0.8);
            kit.burst(t + kit.random() * 0.1, to, { hz: 2200 * kit.vary(0.4), q: 1.5, peak: 0.35 * kit.vary(0.5), dec: 0.008 });   // 장작 튀는 소리
        },
    };
}
campfire.reach = { ref: 4, max: 18 };
sound.add(campfire).at(3, -2);
```

| 재료 | 쓰임 |
|---|---|
| `kit.loop('white' 또는 'pink', to)` | 이어지는 잡음. 물, 바람, 불은 잡음을 걸러 만든다 |
| `kit.filter(종류, 주파수, q, to)` · `kit.gain(값, to)` | 거르기, 크기. 뒤에서부터 잇는다 |
| `kit.osc(모양, 주파수, to)` | 이어지는 음. 모터, 웅웅거림 |
| `kit.sway(빠르기, 폭, 값)` | 값을 천천히 흔든다 |
| `kit.burst(t, to, { hz, peak, dec, q, type })` | 짧은 잡음. 튀는 소리, 부딪침. `dec`는 사그라드는 시간(초) |
| `kit.tone(t, to, { from, till, sweep, peak, dec, type })` | 짧은 음. `sweep`초 동안 `from`에서 `till`로 옮겨 간다. 물방울, 종, 발 울림 |
| `kit.cry(t, to, { from, top, till, len, peak, type })` | `from`에서 `top`으로 올라갔다 `till`로 내려오는 음. 새, 동물 |
| `kit.own(노드)` | 직접 만든 노드를 맡긴다. `remove()` 때 함께 멈춘다 |
| `kit.glide(값, 목표)` | 부드럽게 옮기기. 값을 바로 넣으면 '틱' 소리가 난다 |
| `kit.vary(0.2)` · `kit.random()` | 0.8~1.2 사이의 수, 0~1 사이의 수 |

`Math.random()` 대신 `kit.random()`을 쓴다. 그래야 시험에서 늘 같은 소리가 나온다.

## 나머지 함수

| 부르는 것 | 하는 일 |
|---|---|
| `sound.hush()` | 바깥 소리를 모두 가라앉힌다. 다음 `update`에서 돌아온다 |
| `sound.sources` | 지금 있는 소리들. 점검할 때 `level`과 `pan`을 본다 |
| `audio.setVolume(0.3)` | 전체 음량 |
| `audio.setActive(false)` · `audio.close()` | 잠시 멈춤 · 완전히 닫음 |
| `renderScene(초, setup, frame, { volume, seed })` | 스피커 없이 계산한다. 크롬 계열에서만 돈다 |
| `measure(buffer, { from, to })` | 그 구간의 크기를 잰다. `from`의 기본값은 1초다(4초보다 짧으면 길이의 4분의 1) |

## 진짜처럼 들리게 하는 법

- **똑같이 되풀이하지 않는다.** 발소리도 새소리도 매번 높이와 세기를 조금씩 바꾼다. 같은 소리가 두 번 나면 바로 기계로 들린다.
- **부르는 박자를 감춘다.** `tick`은 0.1초마다 불린다. 짧은 소리는 `t + kit.random() * 0.1`처럼 흩뜨리지 않으면 시계처럼 들린다.
- **박자가 맞지 않게 흔든다.** 파도는 0.11Hz와 0.067Hz처럼 나누어떨어지지 않는 두 빠르기로 흔들면 되풀이가 들리지 않는다.
- **층을 둘 이상 쌓는다.** 낮은 몸통과 높은 물보라, 발의 울림과 긁힘처럼 나눈다.
- **녹음이 나은 소리도 있다.** 사람 목소리, 악기, 알아들어야 하는 동물 소리는 합성으로 흉내 내지 않는다. 쓸 권리가 있는 음원을 `const s = kit.own(kit.ctx.createBufferSource())`로 만들어 `to`에 잇고 `s.start()`를 부른다.
