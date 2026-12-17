# unreal-automation-testing

언리얼 엔진 5 (Windows) 프로젝트에서 쓰는 **빌드 + 자동화 테스트** 방법을 정리한 Claude Code 스킬입니다.
특정 프로젝트에 묶여 있지 않아서 어떤 프로젝트에서든 쓸 수 있습니다.

## 들어 있는 것

```
skills/unreal-automation-testing/
  SKILL.md                    스킬 본문 (절차, 규칙, 테스트 작성법)
  templates/BuildAndTest.bat  범용 빌드+테스트 스크립트 (.uproject / 엔진 / 타깃 자동 감지)
  scripts/setup.js            프로젝트 자동 세팅 (bat 복사, 스모크 테스트, CLAUDE.md 규칙)
hooks/hooks.json              플러그인용 SessionStart 훅 (프로젝트를 열면 자동 세팅)
.claude-plugin/               플러그인으로 설치할 때 쓰는 정보
```

스킬이 다루는 내용:
- 빌드 전 에디터 저장 → 정상 종료 → 빌드+테스트 → 에디터 재실행 절차
- 헤드리스 테스트 (`UnrealEditor-Cmd -ExecCmds="Automation RunTests ..."`), 종료코드 약속, `index.json` 판정, 자주 걸리는 함정
- 테스트 작성: 단순, 데이터 검증, 서브시스템(임시 GameInstance), 월드, Complex, Latent/PIE, UI
- 게임 안 자동 검증기와 성능 측정 패턴
- `BuildCookRun` 패키지와 Development / Shipping 실행 검증
- (선택) 로컬 웹 테스트 러너 설계 규칙

## 설치

### 방법 0. npx 한 줄 (Node.js 필요)

```
npx unreal-automation-testing
```

이 한 줄이면 `~/.claude/skills/unreal-automation-testing` 에 설치되고 모든 프로젝트에서 쓸 수 있어요.
언리얼 프로젝트 폴더에서 실행하면 그 프로젝트 세팅까지 한 번에 끝납니다.

<details>
<summary>추가 옵션 (필요할 때만)</summary>

| 하고 싶은 것 | 명령 |
|---|---|
| 현재 프로젝트에만 설치 (`./.claude/skills`) | `npx unreal-automation-testing --project` |
| 새 버전으로 업데이트 (프로젝트 폴더에서 하면 CLAUDE.md 규칙도 최신으로) | `npx unreal-automation-testing@latest --update` |
| 프로젝트 세팅만 (스킬 설치 없이) | `npx unreal-automation-testing --setup` |
| 자동 세팅 없이 설치만 | `npx unreal-automation-testing --no-setup` |
| 삭제 | `npx unreal-automation-testing --uninstall` |

</details>

### 방법 1. 스킬 폴더 복사 (가장 간단)

```bat
git clone https://github.com/YYH96/unreal-automation-testing.git
REM 모든 프로젝트에서 쓰기
xcopy /E /I unreal-automation-testing\skills\unreal-automation-testing "%USERPROFILE%\.claude\skills\unreal-automation-testing"
REM 또는 한 프로젝트에서만 쓰기 (프로젝트 루트에서)
xcopy /E /I unreal-automation-testing\skills\unreal-automation-testing ".claude\skills\unreal-automation-testing"
```

### 방법 2. 플러그인으로 설치

Claude Code 에서:

```
/plugin marketplace add YYH96/unreal-automation-testing
/plugin install unreal-automation-testing@unreal-automation-testing
```

비공개 저장소라면 그 PC 의 git 이 GitHub 에 로그인되어 있어야 합니다.

### claude.ai 에서 쓰기

claude.ai 의 스킬 설정에서 `SKILL.md` 내용으로 새 스킬을 만들면 됩니다.

## 새 프로젝트에 적용하기 (자동)

따로 파일을 옮기거나 붙여 넣을 필요 없습니다. 아래 셋 중 어느 경로로든 프로젝트가 자동으로 세팅됩니다.

| 설치 방법 | 언제 세팅되나 |
|---|---|
| npx | **프로젝트 폴더(`.uproject` 있는 곳, 또는 그 바로 위 저장소 루트)에서** `npx unreal-automation-testing` 를 실행하는 순간 |
| 플러그인 | 언리얼 프로젝트 폴더에서 Claude Code 를 처음 켤 때 (SessionStart 훅, Node.js 필요) |
| 폴더 복사 / 그 외 | Claude 에게 언리얼 빌드·테스트 관련 일을 처음 시킬 때 스킬이 먼저 세팅 |

자동으로 만들어지는 것 (이미 있는 파일은 건드리지 않음):

- `.uproject` 옆 `BuildAndTest.bat` (UTF-8 BOM 없음, CRLF, 프로젝트/엔진/타깃 자동 감지)
- `Source\<모듈>\DevelopTest\<Project>SmokeTest.cpp` 스모크 테스트 (`<Project>.Smoke.Setup`)
- `CLAUDE.md` 끝에 작업 규칙 블록 (`<!-- unreal-automation-testing:begin -->` ~ `end`)

`CLAUDE.md` 에 이 블록이 있으면 세팅된 프로젝트로 보고 다시 하지 않습니다.
`.uproject` 가 저장소 바로 아래 하위 폴더(예: `Game\MyGame.uproject`)에 있으면 `BuildAndTest.bat` 과 스모크 테스트는 그 폴더에, `CLAUDE.md` 규칙은 저장소 루트에 만듭니다.
스킬을 업데이트해 규칙이 바뀌었으면 `npx unreal-automation-testing@latest --update` 로 표시 블록 안만 새로 씁니다 (블록 밖 내용은 그대로).
이미 설치한 뒤 다른 프로젝트를 세팅하려면 그 프로젝트 폴더에서 `npx unreal-automation-testing --setup` 을 실행하거나 Claude 에게 "언리얼 테스트 세팅해줘" 라고 하면 됩니다.
자동 세팅을 원하지 않으면 npx 에 `--no-setup` 을 붙이세요.

세팅 뒤 확인 (에디터를 닫고, Claude 에게 맡겨도 됩니다):

```bat
BuildAndTest.bat
REM → 처음 세 줄의 프로젝트 / 엔진 / 타깃이 맞는지, 결과 0
cmd /c "set UAT_SMOKE_EXPECT_FAIL=1&& BuildAndTest.bat <Project>.Smoke NOBUILD"
REM → 결과 1 (실패도 제대로 잡히는지)
```

블루프린트 전용 프로젝트는 C++ 클래스가 없어 스모크 테스트를 만들지 않습니다. 에디터에서 C++ 클래스를 하나 추가한 뒤 다시 세팅하세요.

## 종료코드

| 코드 | 의미 |
|---|---|
| 0 | 빌드·테스트 성공 |
| 1 | 테스트 실패 또는 테스트 0개 |
| 2 | 에디터 실행 중 |
| 3 | 리포트(index.json) 없음 |
| 4 | 프로젝트/엔진 경로 감지 실패 |
| 그 외 | 빌드 또는 엔진이 돌려준 코드 |

## 개발 / 테스트

```
npm test
```

`test/setup.test.js` 는 자동 세팅과 npx 설치기를, `test/bat.test.js` 는 Windows 에서 `BuildAndTest.bat` 을 실제 cmd 로 돌려 감지 실패(4), 빌드 실패 코드 전달, 공백 경로를 확인합니다 (엔진 없이 가짜 Build.bat 사용). GitHub Actions 가 Ubuntu 와 Windows 에서 둘 다 돌립니다.

## 라이선스

MIT License. 자유롭게 쓰고 고치고 나눠도 되며, 저작권 표시와 라이선스 문구만 함께 남겨 주세요. 자세한 내용은 [LICENSE](LICENSE) 참고.
