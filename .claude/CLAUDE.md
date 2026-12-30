# spatial-sound-skill 을 고칠 때

- 스킬 본체는 `skills/spatial-sound/`이고 `assets/spatial-sound.js`에는 바깥 라이브러리를 넣지 않는다. 데모(`demo/`)는 이 모듈을 복사하지 않고 그대로 불러 쓴다.
- 모듈의 이름이나 설정을 바꾸면 `SKILL.md`, `references/`, `README.md`의 예제도 함께 고친다. 써 보지 않은 엔진은 써 보지 않았다고 적는다.
- 고친 뒤 `python tests/test_sound.py`, `python tests/test_demo.py`, `claude plugin validate --strict .`를 돌린다.
- 소리는 들을 수 없으므로 크기와 좌우를 숫자로 확인하고, 듣기 좋은지는 사람에게 맡긴다.
- 공개 저장소다. 이메일, 토큰, 개인 경로를 넣지 않는다.
