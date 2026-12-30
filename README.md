<div align="center">

# spatial-sound-skill

**조용한 웹 3D 장면에 거리와 방향이 있는 소리를 넣어 주는 Claude Code 스킬**

![Claude Code 플러그인](https://img.shields.io/badge/Claude_Code-plugin-d97706)
![음원 파일 0개](https://img.shields.io/badge/%EC%9D%8C%EC%9B%90_%ED%8C%8C%EC%9D%BC-0%EA%B0%9C-0b7f78)
[![라이선스 MIT](https://img.shields.io/badge/license-MIT-6366f1)](LICENSE)

**[데모 바로 걷기](https://tigerjk9.github.io/spatial-sound-skill/demo/)**

<a href="https://tigerjk9.github.io/spatial-sound-skill/demo/"><img src="docs/ears.gif" width="720" alt="섬 위에 선 토끼 둘레로 화면이 돌고, 분수가 왼쪽에 보이면 아래 판의 점이 왼쪽으로, 오른쪽에 보이면 오른쪽으로 옮겨 간다"></a>

<sub>함께 들어 있는 데모 "귀로 걷는 섬"의 실제 화면<br>아래 점은 소리가 들리는 쪽과 크기입니다.<br>들리는 만큼 토끼의 귀가 자랍니다.</sub>

</div>

## 무엇을 해 주나

"분수 가까이 가면 물소리가 들리게 해줘"라고 말하면 Claude가 이 스킬을 꺼내 장면을 읽고, 소리를 만들어 붙이고, 좌우와 크기를 재서 확인합니다.

- **음원 파일이 없습니다.** 분수, 파도, 기차, 갈매기, 다섯 가지 발소리를 Web Audio로 그 자리에서 만듭니다.
- **화면과 소리가 맞습니다.** 화면 오른쪽에 보이면 오른쪽에서 들립니다. 카메라를 돌리면 함께 돕니다.
- **듣지 않고도 확인합니다.** AI는 소리를 들을 수 없으므로 스피커 없이 계산해 숫자로 잽니다.
- **음악만 따로 끕니다.** 음악을 껐는데 발소리까지 사라지는 일이 없도록 나누는 법이 들어 있습니다.

[닷타운](https://vibe-project-collection.vercel.app/) 3D 마을에 분수, 바다, 전차, 갈매기, 발소리를 넣으면서 배운 것을 다른 장면에서도 쓸 수 있게 옮겼습니다.

## 설치하고 쓰기

Claude Code에 아래 문장을 붙여 넣습니다.

```text
https://github.com/tigerjk9/spatial-sound-skill 의 README를 읽고 Claude Code 플러그인으로 설치해 줘.
```

직접 하려면 터미널에서 두 줄을 실행합니다.

```bash
claude plugin marketplace add tigerjk9/spatial-sound-skill
claude plugin install spatial-sound@spatial-sound-skill
```

**새 세션을 열고** 3D 장면이 있는 프로젝트에서 평소처럼 말합니다.

| 이렇게 말하면 | 하는 일 |
|---|---|
| "장면에 공간 사운드 넣어줘" | 어울리는 소리를 고르고 자리를 찾아 붙입니다 |
| "풀밭이랑 돌길 발소리가 다르게 해줘" | 발밑을 읽어 걸음마다 다른 소리를 냅니다 |
| "카메라를 돌려도 소리가 왼쪽에서만 나" | 방향 계산을 고치고 네 방향에서 잽니다 |
| "음악만 꺼지게 해줘" | 음악과 나머지 소리의 길을 나눕니다 |

지우려면 `claude plugin uninstall spatial-sound@spatial-sound-skill`을 실행합니다.

## 데모 열어 보기

[https://tigerjk9.github.io/spatial-sound-skill/demo/](https://tigerjk9.github.io/spatial-sound-skill/demo/)

이어폰을 끼면 좌우가 또렷합니다. 땅을 누르면 걸어가고 끌면 둘러봅니다. 조개집에 들어가면 바깥 소리가 먹먹해집니다.

내 컴퓨터에서 열려면 저장소를 받아 아래처럼 실행하고 `http://127.0.0.1:8790/demo/`로 들어갑니다.

```bash
git clone https://github.com/tigerjk9/spatial-sound-skill.git
cd spatial-sound-skill
python -m http.server 8790
```

<img src="docs/island.png" width="720" alt="데모 첫 화면. 청록색 바다 위 섬에 분수, 조개집, 기차, 등대가 있고 왼쪽에 '귀로 걷는 섬'이라는 큰 제목이 있다">

## 스킬 없이 모듈만 쓰기

[spatial-sound.js](skills/spatial-sound/assets/spatial-sound.js) 한 파일을 복사하면 됩니다. 다른 라이브러리가 필요 없습니다.

```js
import { openAudio, createSpatialSound } from './spatial-sound.js';

let audio = null;
button.onclick = () => {
    if (audio) return;                                           // 두 번 눌러도 소리는 한 벌입니다
    audio = openAudio();                                         // 사람이 누른 다음에만 소리가 납니다
    if (!audio) return;                                          // 소리를 못 내는 브라우저
    const sound = createSpatialSound(audio.ctx, audio.out);
    sound.add('fountain', { ref: 6, max: 30 }).at(0, 0);         // 6칸에서 반 아래로 줄고 30칸에서 사라집니다
    setInterval(() => sound.update({ x: player.x, z: player.z, yaw: cameraYaw }), 100);
};
```

모닥불이나 바람처럼 없는 소리를 만드는 법은 [sounds.md](skills/spatial-sound/references/sounds.md)에, Three.js와 Babylon.js에서 방향을 구하는 법은 [scenes.md](skills/spatial-sound/references/scenes.md)에 있습니다.

## 폴더 구조

```text
skills/spatial-sound/
  SKILL.md               Claude가 따르는 절차
  assets/                프로젝트로 복사해 쓰는 소리 모듈
  references/            소리마다의 설정, 장면에서 방향 구하기
demo/                    귀로 걷는 섬 (Three.js)
tests/                   소리 신호 시험, 데모 시험
.claude-plugin/          플러그인과 마켓플레이스 정보
```

고친 뒤에는 시험을 돌립니다. Python과 Playwright가 필요합니다.

```bash
pip install playwright
python -m playwright install chromium
python tests/test_sound.py
python tests/test_demo.py
```

## 확인한 것과 못 한 것

2026-12-30, Windows 11의 Claude Code 2.1.332에서 확인했습니다.

| 확인한 것 | 결과 |
|---|---|
| 소리 신호 시험 (크기, 좌우, 먹먹함, 겹쳤을 때, 끄고 켜기 등) | 34개 통과 |
| 데모 시험 (걷기, 단추, 여덟 방향의 좌우, 휴대폰 폭) | 16개 통과 |
| 말만 했을 때 스킬이 불리는가 (Sonnet) | 10개 요청 모두 맞음. 불러야 할 6개는 부르고, 아닌 4개는 부르지 않음 |
| 소리 없는 Three.js 장면에 Claude가 스킬로 분수와 발소리를 넣은 결과 | 분수가 오른쪽일 때 오른쪽이 16dB 크고, 반 바퀴 돌리면 왼쪽이 16dB 큼 |

> [!NOTE]
> 아래는 확인하지 못했습니다.
>
> - 사람이 듣기에 좋은지. 숫자로만 쟀으니 이어폰으로 들어 보고 `volume`과 `ref`를 맞추세요.
> - 실제 휴대폰, Safari, macOS와 Linux. 휴대폰은 화면 폭만 맞춰 보았습니다.
> - Babylon.js. 문서를 보고 적은 예제입니다.
> - 앞뒤와 위아래는 좌우처럼 구별되지 않습니다. 이 모듈은 거리와 좌우만 다룹니다.

## 만든 사람과 라이선스

[닷커넥터(김진관)](https://github.com/tigerjk9)이 Claude Code와 함께 만들었습니다. 코드는 [MIT](LICENSE)이고, 데모가 쓰는 Three.js와 SUITE 글꼴의 라이선스는 [demo/vendor](demo/vendor/README.md)에 적었습니다.
