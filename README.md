# unreal-automation-testing

언리얼 엔진 5 (Windows) 프로젝트에서 쓰는 **빌드 + 자동화 테스트** 방법을 정리한 Claude Code 스킬입니다.
특정 프로젝트에 묶여 있지 않아서 어떤 프로젝트에서든 쓸 수 있습니다.

## 들어 있는 것

```
skills/unreal-automation-testing/
  SKILL.md                    스킬 본문 (절차, 규칙, 테스트 작성법)
  templates/BuildAndTest.bat  범용 빌드+테스트 스크립트 (.uproject / 엔진 / 타깃 자동 감지)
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

<details>
<summary>추가 옵션 (필요할 때만)</summary>

| 하고 싶은 것 | 명령 |
|---|---|
| 현재 프로젝트에만 설치 (`./.claude/skills`) | `npx unreal-automation-testing --project` |
| 새 버전으로 업데이트 | `npx unreal-automation-testing@latest --force` |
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

## 새 프로젝트에 적용하는 순서

1. `templates/BuildAndTest.bat` 을 `.uproject` 옆에 둡니다. (UTF-8 BOM 없음, CRLF 유지)
2. 에디터를 닫고 `BuildAndTest.bat` 실행 → 처음 세 줄의 프로젝트 / 엔진 / 타깃이 맞는지 확인합니다.
3. `Source\<Project>\DevelopTest\` 에 스모크 테스트를 하나 넣고 성공(0)과 실패(1)가 둘 다 제대로 나오는지 확인합니다.
4. `SKILL.md` 1장의 작업 규칙을 프로젝트 지침(CLAUDE.md 등)에 붙여 넣습니다.

## 종료코드

| 코드 | 의미 |
|---|---|
| 0 | 빌드·테스트 성공 |
| 1 | 테스트 실패 또는 테스트 0개 |
| 2 | 에디터 실행 중 |
| 3 | 리포트(index.json) 없음 |
| 4 | 프로젝트/엔진 경로 감지 실패 |
| 그 외 | 빌드 또는 엔진이 돌려준 코드 |

## 라이선스

MIT License. 자유롭게 쓰고 고치고 나눠도 되며, 저작권 표시와 라이선스 문구만 함께 남겨 주세요. 자세한 내용은 [LICENSE](LICENSE) 참고.
