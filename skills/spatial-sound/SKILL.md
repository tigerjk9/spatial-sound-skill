---
name: spatial-sound
description: 웹 장면이나 게임에서 소리가 나게 하거나, 소리를 고치거나, 켜고 끄는 일이면 작은 수정이라도 파일을 열기 전에 먼저 부른다. 분수·파도·탈것·새소리·발소리를 음원 파일 없이 Web Audio 로 만들어 거리와 카메라 방향에 맞게 들리게 하고, 듣지 못하는 AI 가 크기와 좌우를 숫자로 재서 확인하는 모듈과 절차가 들어 있다. "발소리 나게 해줘", "풀밭이랑 돌길 소리 다르게", "가까이 가면 들리게", "소리 넣어줘", "공간 사운드", "입체 음향", "소리가 한쪽에서만 나", "음악만 꺼지게 해줘", "음악 끄면 다른 소리까지 꺼져", "spatial audio", "ambient sound", "footsteps" 같은 요청에 쓴다. Three.js, Babylon.js, WebGL, WASM, 2D 캔버스 장면에 모두 쓴다. 작곡, 음성 합성(TTS), 영상 배경음, 녹음 편집에는 쓰지 않는다.
---

# 공간 소리

장면 속 물건마다 소리를 달고, 듣는 이의 자리와 방향에 맞춰 들리게 한다. 바탕이 되는 모듈은 [assets/spatial-sound.js](assets/spatial-sound.js) 하나이고 바깥 라이브러리와 음원 파일을 쓰지 않는다.

## 1. 장면부터 읽는다

소리를 쓰기 전에 코드에서 아래 네 가지를 찾아 적는다. 없으면 [references/scenes.md](references/scenes.md)에서 구하는 법을 본다.

| 찾을 것 | 왜 필요한가 |
|---|---|
| 듣는 이의 자리 `x, z` | 거리로 크기를 정한다 |
| 카메라가 보는 방향 | 좌우를 정한다. 캐릭터가 아니라 **카메라** 기준이다. 화면 오른쪽에 보이는 것이 오른쪽에서 들려야 한다 |
| 소리 날 물건의 자리 | 움직이는 것은 매번, 멈춘 것은 한 번만 알린다 |
| 이미 있는 소리와 설정 | `AudioContext`는 하나만 쓴다. 음악이 있으면 그 `AudioContext`를 함께 쓴다(3번) |

그다음 어떤 소리를 넣을지 정한다. 화면에 **보이는 것**에만 소리를 단다. 보이지 않는 것의 소리는 고장처럼 들린다. 처음에는 셋에서 다섯이면 된다. 넓은 곳에 늘 깔리는 소리 하나, 가운데 자리를 알려 주는 소리 하나, 움직이는 소리 하나, 이따금 나는 소리 하나, 발소리.

## 2. 붙인다

`assets/spatial-sound.js`를 프로젝트로 복사하고 잇는다. 소리마다의 설정과 직접 만드는 법은 [references/sounds.md](references/sounds.md)에 있다.

```js
import { openAudio, createSpatialSound, createStride, yawOf } from './spatial-sound.js';

let audio = null, sound = null, fountain, tram;
startButton.addEventListener('click', () => {         // 사람이 누른 다음에만 소리가 난다
    audio ??= openAudio({ volume: 0.5 });
    if (!audio || sound) return;                      // 소리를 못 내는 기기에서도 장면은 돌아야 한다
    sound = createSpatialSound(audio.ctx, audio.out);
    fountain = sound.add('fountain', { ref: 6, max: 30, edge: 2.5 }).at(0, 0);
    tram = sound.add('engine', { cruise: 6, joint: 5, bell: true });
});

const stride = createStride({ length: 1.2, runFrom: 5.5 });
let heard = 0;
function onFrame(now, dt) {
    if (!sound) return;
    const step = stride.move(player.x, player.z, dt); // 발소리는 매 프레임 거리로 센다
    if (step) sound.step(groundAt(player.x, player.z), step);
    if (now - heard < 100) return;                    // 자리는 초당 열 번이면 충분하다
    heard = now;
    tram.at(tramMesh.position.x, tramMesh.position.z);
    const f = camera.getWorldDirection(tmp);
    sound.update({ x: player.x, z: player.z, yaw: yawOf(f.x, f.z) }, { muffle: indoors ? 1 : 0 });
}
```

- `ref`와 `max`는 **그 장면의 단위**다. 캐릭터가 1초에 걷는 거리를 먼저 재고, 1~2초 걸을 거리를 `ref`, 그 네댓 배를 `max`로 잡은 뒤 재면서 맞춘다. 이 비율이면 `ref`에서 크기가 0.45쯤이 된다.
- 탈것은 `cruise`에 그 장면에서의 실제 빠르기(초당 거리)를 준다. 기본값 6과 크게 다르면 음이 늘 낮거나 늘 높다.
- 물건이 크면 `edge`에 반지름을 준다. 바다나 숲처럼 넓은 곳은 한 점에 두지 말고 `createArea`로 듣는 이에게 가장 가까운 물가를 구해 옮긴다.
- 실내나 물속이면 `muffle`을 1로 한다. 바깥 소리만 먹먹해지고 발소리는 그대로다.
- 순간 이동, 탈것 타기, 건물 드나들기에서는 `stride.reset()`을 부른다.

## 3. 끄고 켜기

- **음악과 나머지를 따로 끈다.** 음악 단추를 눌렀는데 물소리와 발소리까지 사라지면 고장으로 느낀다. 음악은 음악만의 `GainNode`를 거치게 하고 그 값만 0으로 한다. 음악 단추에서 `ctx.suspend()`를 부르지 않는다. 그러면 모두 멎는다.

  ```js
  // 음악을 새로 넣을 때: 음악도 audio.out 으로 보낸다
  const musicGain = audio.ctx.createGain();
  musicGain.connect(audio.out);                       // 음악의 노드는 모두 musicGain 에 잇는다
  musicButton.onclick = () => { musicOn = !musicOn; musicGain.gain.setTargetAtTime(musicOn ? 1 : 0, audio.ctx.currentTime, 0.1); };

  // 이미 음악이 있을 때: 음악의 AudioContext 를 넘긴다. setActive 와 close 는 이 소리에만 듣고 음악은 건드리지 않는다
  const audio = openAudio({ ctx: musicCtx });
  ```
- 단추 이름이 하는 일과 같아야 한다. "음악"은 음악만, "소리"는 전부다.
- 화면을 떠나거나(`visibilitychange`) 장면 밖으로 나가면 `audio.setActive(false)`, 돌아오면 `true`.
- 켜고 끈 것은 `localStorage`에 남긴다. 막힌 브라우저가 있으니 `try`로 감싼다.
- 소리에서 오류가 나도 장면은 멈추지 않게 한다. `update` 쪽을 `try`로 감싸고, 실패하면 소리만 끄고 `console.warn`을 한 번 남긴다.
- 소리로만 알 수 있는 정보를 두지 않는다. 듣지 못하는 사람에게도 같은 것이 화면에 보여야 한다.

## 4. 재서 확인한다

소리를 직접 들을 수 없으니 **숫자로 잰다.** `renderScene`은 스피커 없이 장면을 계산하고 `measure`는 크기와 좌우를 돌려준다. 프로젝트를 크롬 계열 브라우저에서 열고 콘솔이나 Playwright에서 돌린다. Firefox에는 필요한 기능이 없다.

```js
const { renderScene, measure } = await import('/spatial-sound.js');
const b = await renderScene(5, s => s.add('fountain', { ref: 6, max: 30 }), (s, t, src) => {
    src.at(8, 0);                                     // 오른쪽 8칸
    s.update({ x: 0, z: 0, yaw: 0 });
});
measure(b);                                           // { peak, left, right, bright, bad }. 좌우는 dB, 처음 1초는 빼고 잰다
```

| 볼 것 | 기준 |
|---|---|
| 바로 옆, `ref`보다 먼 오른쪽에 둔 것 | `right`가 `left`보다 6dB 넘게 크다. 더 가깝거나 비스듬히 앞이면 차이가 작은 것이 맞다. 뒤로 돌면(`yaw: Math.PI`) 반대가 된다 |
| 가까이와 멀리 | 가까운 쪽이 뚜렷하게 크고 `max` 밖에서는 `peak`가 0이다 |
| 가장 시끄러운 순간 | 모든 소리를 겹치고 음악까지 더해 `peak`가 0.95 아래, `bad`는 0 |
| 음악과의 크기 차이 | 배경 소리는 음악보다 6~12dB 작게, 발소리는 음악 사이로 들릴 만큼 |

모듈만 재고 끝내지 않는다. **실제 장면에서도** 확인한다.

1. 카메라를 네 방향으로 돌리며 화면 오른쪽에 보이는 것의 `source.pan`이 양수인지 본다. 좌우가 뒤집힌 채 남는 일이 가장 잦다.
2. 단추를 누르기 전에는 소리가 없고, 누른 뒤 `ctx.state`가 `running`인지 본다.
3. 음악을 끈 채 걸으며 `sound.sources`의 `level`이 살아 있는지 본다.
4. 다른 탭에 다녀오고, 장면을 나갔다 다시 들어와도 소리가 하나씩만 나는지 본다.

## 5. 알릴 때

잰 것과 듣지 못한 것을 나눠 말한다. "좌우와 크기는 숫자로 확인했고, 실제로 듣기 좋은지는 확인하지 못했다"처럼 적고, 사용자가 이어폰으로 들어 볼 자리와 고칠 값(`volume`, `ref`)을 알려 준다. 재지 않은 휴대폰이나 브라우저를 된다고 하지 않는다.
