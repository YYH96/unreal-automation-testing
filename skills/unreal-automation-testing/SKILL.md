---
name: unreal-automation-testing
description: "언리얼(UE5, Windows) 프로젝트의 빌드+자동화 테스트 세팅, 테스트 코드 작성, 헤드리스 실행, 패키지 검증 범용 절차. 트리거: 언리얼 테스트, 자동화 테스트, 빌드 테스트, BuildAndTest, 테스트 코드 작성, 패키지 검증, 에디터 닫고 빌드. Use for Unreal Engine build and automation testing in any project: UE5 automation test, UnrealEditor-Cmd, Automation RunTests, IMPLEMENT_SIMPLE_AUTOMATION_TEST, latent test, PIE test, headless test, BuildCookRun, packaged build smoke test."
---

# 언리얼 자동화 테스트 범용 가이드

이 문서는 특정 프로젝트에 묶이지 않습니다. `<Project>` 는 `.uproject` 파일 이름(확장자 제외), `<Engine>` 은 엔진 설치 폴더
(예: `C:\Program Files\Epic Games\UE_5.x`) 입니다. 값은 항상 프로젝트에서 직접 확인하고, 다른 프로젝트의 경로나 이름을 가져다 쓰지 않습니다.

## 0. 시작 전에 확인할 것 (매 프로젝트)

1. `.uproject` 위치와 이름, `EngineAssociation` (엔진 버전 또는 소스 빌드 GUID).
2. 엔진 경로: 런처 엔진은 레지스트리 `HKLM\SOFTWARE\EpicGames\Unreal Engine\<버전>` 의 `InstalledDirectory`,
   소스 빌드는 `HKCU\Software\Epic Games\Unreal Engine\Builds` 의 `<GUID>` 값.
3. 에디터 타깃 이름: `Source\*Editor.Target.cs` 의 파일명 (보통 `<Project>Editor`). 블루프린트 전용 프로젝트면 C++ 클래스를 하나 추가해야 생김.
4. 이미 빌드/테스트 스크립트가 있으면 **복사해서 경로만 바꾸지 말고** 내용을 읽고 단계별로 이해한 뒤 새 프로젝트에 맞게 다시 만든다.
5. 테스트 폴더: 기본은 `Source\<Project>\DevelopTest\` (게임 모듈 안이라 Build.cs 수정 없이 같이 빌드). 프로젝트 지침에 다른 위치가 있으면 따른다.

### 0-1. 자동 세팅 (사용자에게 시키지 말고 직접 한다)

프로젝트 루트의 `CLAUDE.md` 에 `<!-- unreal-automation-testing:begin -->` 표시가 없으면 아직 세팅이 안 된 프로젝트다.
이 스킬을 쓰게 되면 다른 작업 전에 먼저 세팅한다. (npx 설치나 플러그인 훅이 이미 했으면 표시가 있으므로 건너뜀)

1. 작업 폴더(저장소 루트)에서 `node "<이 스킬 폴더>/scripts/setup.js"` 실행. `.uproject` 가 바로 아래
   하위 폴더에 하나만 있으면(예: `Game/MyGame.uproject`) 그 프로젝트를 쓴다. 여러 개면 건너뛰므로 해당 프로젝트 폴더를
   인자로 준다. 이미 있는 파일은 건드리지 않고, 아래 세 가지를 만든다.
   - `.uproject` 옆 `BuildAndTest.bat` (`templates/BuildAndTest.bat` 복사, UTF-8 BOM 없음 + CRLF)
   - `Source/<모듈>/DevelopTest/<Project>SmokeTest.cpp` (테스트 이름 `<Project>.Smoke.Setup`)
   - 작업 폴더의 `CLAUDE.md` 끝에 1장 작업 규칙 블록 (`<!-- unreal-automation-testing:begin/end -->` 사이, 기존 줄바꿈에 맞춤)
   - 스킬이 업데이트돼 규칙이 바뀌었으면 `node "<이 스킬 폴더>/scripts/setup.js" --update` 로 블록 안만 새로 쓴다.
2. `node` 가 없으면 위 세 가지를 직접 같은 내용으로 만든다. 스모크 테스트는 4-1 의 단순 테스트 형식이고,
   환경변수 `UAT_SMOKE_EXPECT_FAIL=1` 일 때 `AddError` 로 일부러 실패하게 한다.
3. 확인 (2장 절차대로 에디터를 저장·종료한 뒤):
   - `BuildAndTest.bat` → 처음 세 줄의 프로젝트 / 엔진 / 타깃이 맞는지, 결과 0 인지.
   - `cmd /c "set UAT_SMOKE_EXPECT_FAIL=1&& BuildAndTest.bat <Project>.Smoke NOBUILD"` → 결과 1 인지 (실패 경로).
   - 감지가 틀리면(코드 4) bat 맨 위 설정 블록의 `PROJECT` / `ENGINE` / `TARGET` 을 채운다.
4. 무엇을 만들었는지, 확인 결과가 어땠는지 사용자에게 보고한다.

## 1. 작업 규칙 (프로젝트 지침에 붙여 넣기용)

```text
- 빌드가 필요하면 묻지 말고: 에디터 모두 저장 → 에디터 정상 종료 → 빌드+테스트 → 끝나면 에디터 다시 실행.
- 헤더(.h)·UCLASS/UPROPERTY 구조를 바꿨으면 Live Coding 대신 에디터를 완전히 닫고 빌드한다.
  (Live Coding/핫리로드 상태로 에셋을 저장하면 BP·DataTable 의 클래스 참조가 비는 사고가 날 수 있음)
- 작업 중 발견한 문제는 묻지 말고 고친 뒤 무엇을 고쳤는지 보고한다.
- 테스트 코드는 Source/<Project>/DevelopTest 에 둔다. 테스트 이름은 "<Project>." 으로 시작한다.
- 일회성 에디터 전용 생성 코드(에셋 자동 생성 등)는 남기지 않는다. 테스트는 실제 세이브 파일을 건드리지 않는다.
- 테스트를 통과시키려고 테스트를 끄거나 기대값을 실제 결과에 맞춰 고치지 않는다. 기대값이 틀렸으면 이유를 보고한다.
```

## 2. 에디터 저장 → 종료 → 빌드 → 재실행

1. 저장: 에디터에 MCP/원격 연결이 있으면 저장 명령, 없으면 화면 조작으로 Ctrl+Shift+S (File > Save All).
2. 종료: `taskkill /IM UnrealEditor.exe` (**/F 없이** = 창 닫기 요청). 60초 넘게 안 꺼지면 저장 확인 대화상자를 의심하고
   화면을 확인한다. 저장 안 된 작업이 날아가므로 `/F` 강제 종료는 사용자가 허락할 때만.
3. 빌드+테스트: 3장의 스크립트 실행, 종료코드와 요약 확인.
4. 재실행: `start "" "<Engine>\Engine\Binaries\Win64\UnrealEditor.exe" "<프로젝트경로>\<Project>.uproject"`

## 3. 헤드리스 빌드 + 테스트 스크립트 (BuildAndTest.bat)

### 3-1. 단계
| 단계 | 명령 | 포인트 |
|---|---|---|
| 에디터 확인 | `%SystemRoot%\System32\tasklist.exe /FI "IMAGENAME eq UnrealEditor.exe"` | 켜져 있으면 DLL 잠금으로 빌드 실패 → 코드 2로 즉시 중단 |
| 빌드 | `<Engine>\Engine\Build\BatchFiles\Build.bat <Target> Win64 Development -Project="<uproject>" -WaitMutex -NoHotReloadFromIDE` | 실패 코드 그대로 반환 |
| 테스트 | `<Engine>\Engine\Binaries\Win64\UnrealEditor-Cmd.exe "<uproject>" -ExecCmds="Automation RunTests <필터>" -TestExit="Automation Test Queue Empty" -ReportExportPath="<리포트>" -unattended -nullrhi -nosplash -nosound -abslog="<로그>"` | 화면 없이 실행, 큐가 비면 자동 종료 |
| 판정 | `<리포트>\index.json` 파싱 | `failed > 0` 이거나 `tests` 가 0개면 실패 |

- 필터는 접두어 일치: `<Project>` 면 전체, `<Project>.Combat` 이면 그 그룹만. 여러 개는 `+` 로 연결 (`A+B`).
- 다른 실행 명령: `Automation RunFilter Smoke` (플래그 필터), `Automation List` (목록만).
- `-nullrhi` 는 렌더링이 필요한 테스트(스크린샷 비교, 머티리얼 컴파일 결과 등)에서는 빼야 한다.

### 3-2. 함정
1. **에디터 종료코드를 믿지 말 것**: 테스트가 실패해도 0이 나올 수 있음 → 반드시 index.json 으로 재판정.
2. **이전 리포트 삭제**: 실행 전에 리포트 폴더를 지우지 않으면 지난 결과를 이번 결과로 착각.
3. **진행 로그는 `-abslog` 파일에만** 나온다. 콘솔에는 거의 안 나옴. 실시간 확인은 로그 파일 tail.
   유용한 줄: `Test Started. Name={..} Path={..}`, `Test Completed. Result={Success|Fail} Name={..} Path={..}`.
4. **Git Bash 의 `find`/`sort` 충돌**: bat 안의 Windows 도구는 `%SystemRoot%\System32\...` 전체 경로로 부른다.
5. **`for /f` 안 명령이 따옴표로 시작하면** cmd 가 앞뒤 따옴표를 벗겨 깨진다. `reg`, `findstr`, `powershell` 처럼 이름으로 시작.
6. **인코딩**: 한글이 들어간 bat 은 UTF-8(BOM 없음) + CRLF, 맨 위 `chcp 65001`. BOM 이 있으면 첫 줄이 깨진다. 영어만 쓰면 이 문제 없음.
7. **경로에 `( ) &`** 가 있으면 bat 괄호 블록이 깨질 수 있다.
8. 에디터 확인은 프로젝트를 구분하지 않는다. 다른 프로젝트 에디터가 켜져 있어도 멈춘다 (안전한 쪽).

### 3-3. 종료코드 약속
0 성공 / 1 테스트 실패 또는 0개 / 2 에디터 실행 중 / 3 리포트 없음 / 4 경로 감지 실패 / 그 외 빌드·엔진 코드

### 3-4. 범용 스크립트 (`.uproject` 옆에 저장, 값은 자동 감지)

같은 내용이 이 스킬 폴더의 `templates/BuildAndTest.bat` 에 있다 (UTF-8 BOM 없음, CRLF). 새 프로젝트에는 0-1 자동 세팅이 이 파일을 `.uproject` 옆에 둔다. 감지가 틀릴 때만 설정 블록을 채운다.

```bat
@echo off
chcp 65001 > nul
setlocal EnableExtensions
REM  사용법 : BuildAndTest.bat [필터] [NOBUILD]
REM  결과   : Saved\Automation\Report\index.json / Saved\Logs\AutomationTest.log

REM ---------------- 설정 (비워 두면 자동 감지) ----------------
set "PROJECT="
set "ENGINE="
set "TARGET="
set "PLATFORM=Win64"
set "CONFIG=Development"
REM ------------------------------------------------------------
set "ROOT=%~dp0"
set "SYS32=%SystemRoot%\System32"

if not defined PROJECT (
  set /a UPCOUNT=0
  for %%F in ("%ROOT%*.uproject") do (
    set /a UPCOUNT+=1
    set "PROJECT=%%~fF"
  )
)
if not defined PROJECT (echo [오류] .uproject 를 찾지 못했습니다. PROJECT 를 적으세요.& exit /b 4)
if defined UPCOUNT if not "%UPCOUNT%"=="1" (echo [오류] .uproject 가 여러 개입니다. PROJECT 를 적으세요.& exit /b 4)
for %%F in ("%PROJECT%") do set "PROJECT_NAME=%%~nF"
if not defined TARGET set "TARGET=%PROJECT_NAME%Editor"

if not defined ENGINE for /f "usebackq delims=" %%A in (`powershell -NoProfile -Command "(Get-Content -Raw -LiteralPath $env:PROJECT | ConvertFrom-Json).EngineAssociation"`) do set "ENGINE_ASSOC=%%A"
if not defined ENGINE if defined ENGINE_ASSOC for /f "tokens=2,*" %%a in ('reg query "HKLM\SOFTWARE\EpicGames\Unreal Engine\%ENGINE_ASSOC%" /v InstalledDirectory 2^>nul ^| findstr /I "InstalledDirectory"') do set "ENGINE=%%b"
if not defined ENGINE if defined ENGINE_ASSOC for /f "tokens=2,*" %%a in ('reg query "HKCU\Software\Epic Games\Unreal Engine\Builds" /v "%ENGINE_ASSOC%" 2^>nul ^| findstr /I "REG_SZ"') do set "ENGINE=%%b"
if not exist "%ENGINE%\Engine\Build\BatchFiles\Build.bat" (echo [오류] 엔진 경로를 찾지 못했습니다 [%ENGINE_ASSOC%]. ENGINE 을 적으세요.& exit /b 4)

set "REPORT=%ROOT%Saved\Automation\Report"
set "LOGFILE=%ROOT%Saved\Logs\AutomationTest.log"
set "FILTER=%~1"
if "%FILTER%"=="" set "FILTER=%PROJECT_NAME%"
set SKIPBUILD=0
if /I "%~2"=="NOBUILD" set SKIPBUILD=1
echo 프로젝트 : %PROJECT%
echo 엔진     : %ENGINE%
echo 타깃     : %TARGET% %PLATFORM% %CONFIG%

"%SYS32%\tasklist.exe" /FI "IMAGENAME eq UnrealEditor.exe" 2>nul | "%SYS32%\find.exe" /I "UnrealEditor.exe" > nul
if "%ERRORLEVEL%"=="0" (echo [오류] UnrealEditor.exe 가 실행 중입니다. 에디터를 닫고 다시 실행하세요.& exit /b 2)

if "%SKIPBUILD%"=="1" (echo [1/3] 빌드 생략 [NOBUILD]& goto :RUNTESTS)
echo [1/3] 빌드 : %TARGET% %PLATFORM% %CONFIG%
call "%ENGINE%\Engine\Build\BatchFiles\Build.bat" %TARGET% %PLATFORM% %CONFIG% -Project="%PROJECT%" -WaitMutex -NoHotReloadFromIDE
set BUILDRESULT=%ERRORLEVEL%
if not "%BUILDRESULT%"=="0" (echo [오류] 빌드 실패 [코드 %BUILDRESULT%]& exit /b %BUILDRESULT%)

:RUNTESTS
echo.
echo [2/3] 테스트 실행 : %FILTER%
if exist "%REPORT%" rmdir /s /q "%REPORT%"
"%ENGINE%\Engine\Binaries\Win64\UnrealEditor-Cmd.exe" "%PROJECT%" ^
  -ExecCmds="Automation RunTests %FILTER%" ^
  -TestExit="Automation Test Queue Empty" ^
  -ReportExportPath="%REPORT%" ^
  -unattended -nullrhi -nosplash -nosound -abslog="%LOGFILE%"
set RESULT=%ERRORLEVEL%

echo.
echo [3/3] 결과 요약
if not exist "%REPORT%\index.json" (
  echo [오류] 리포트가 만들어지지 않았습니다. %LOGFILE% 확인
  if "%RESULT%"=="0" set RESULT=3
  exit /b %RESULT%
)
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$j = Get-Content -Raw -Encoding UTF8 '%REPORT%\index.json' | ConvertFrom-Json;" ^
  "foreach ($t in $j.tests) { '  {0,-8} {1}' -f $t.state, $t.fullTestPath;" ^
  "  if ($t.state -ne 'Success') { $t.entries | Where-Object { $_.event.type -eq 'Error' } | Select-Object -First 3 | ForEach-Object { '           - ' + ($_.event.message -split \"`n\")[0] } } }" ^
  "'';'  성공 {0} / 실패 {1} / 경고포함 성공 {2} / 미실행 {3}' -f $j.succeeded, $j.failed, $j.succeededWithWarnings, $j.notRun;" ^
  "if ($j.failed -gt 0 -or $j.tests.Count -eq 0) { exit 1 } else { exit 0 }"
set SUMMARY=%ERRORLEVEL%
if "%RESULT%"=="0" set RESULT=%SUMMARY%
echo.
if "%RESULT%"=="0" (echo 결과 : 성공) else (echo 결과 : 실패 [코드 %RESULT%] - %LOGFILE% 확인)
exit /b %RESULT%
```

처음 실행하면 맨 위 3줄(프로젝트/엔진/타깃)이 맞는지 확인하고, 스모크 테스트 하나로 0과 1 두 결과가 모두 나오는지 확인한다.

### 3-5. index.json 에서 쓰는 필드
`succeeded`, `succeededWithWarnings`, `failed`, `notRun`, `totalDuration`,
`tests[].fullTestPath`, `tests[].testDisplayName`, `tests[].state` (`Success`/`Fail`/`NotRun`...), `tests[].duration`,
`tests[].entries[].event.type` (`Error`/`Warning`/`Info`), `tests[].entries[].event.message`, `entries[].filename`, `entries[].lineNumber`.
파일 앞에 BOM 이 붙을 수 있으니 파싱 전에 제거한다.

## 4. 테스트 코드 작성

공통: 파일 전체를 `#if WITH_DEV_AUTOMATION_TESTS ... #endif` 로 감싼다. 이름은 `<Project>.<그룹>.<세부>`.
플래그는 한 곳에 상수로 두고 재사용 (UE 5.5+ 에서 `EAutomationTestFlags` 는 enum class):

```cpp
namespace MyTests
{
	constexpr EAutomationTestFlags Flags = EAutomationTestFlags::EditorContext | EAutomationTestFlags::ProductFilter;
}
```
- `EditorContext`: 에디터(UnrealEditor-Cmd 포함)에서 실행. 패키지 게임에서도 돌릴 거면 `ClientContext` 추가.
- 필터: `ProductFilter`(프로젝트 기능), `SmokeFilter`(아주 빠른 것, 1초 이하), `EngineFilter`(엔진 수준), `PerfFilter`, `StressFilter`.

### 4-1. 단순 테스트 (순수 로직, 공식, 데이터)
```cpp
#include "Misc/AutomationTest.h"
#if WITH_DEV_AUTOMATION_TESTS
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FMyDamageFormulaTest, "<Project>.Combat.DamageFormula", MyTests::Flags)
bool FMyDamageFormulaTest::RunTest(const FString& Parameters)
{
	// [준비] [실행] [검증] 순서로, 메시지는 무엇을 확인하는지 적는다
	TestEqual(TEXT("치명타 2배"), CalcDamage(10.f, /*bCrit*/true), 20.f);
	TestTrue(TEXT("음수 대미지 없음"), CalcDamage(-5.f, false) >= 0.f);
	return true;
}
#endif
```
- 검증 함수: `TestEqual`, `TestNotEqual`, `TestTrue`, `TestFalse`, `TestNull`, `TestNotNull`, `TestValid`, `TestNearlyEqual`(실수).
  `if (!TestNotNull(...)) return false;` 로 이후 진행이 의미 없을 때 끊는다.
- 기록: `AddInfo`, `AddWarning`, `AddError`. 일부러 에러 로그가 나는 경로를 검사할 땐 `AddExpectedError(TEXT("부분문자열"), EAutomationExpectedErrorFlags::Contains, 1);`
- 랜덤이 들어가면 `FRandomStream` 을 주입받게 설계하고, 같은 시드 → 같은 결과 테스트를 따로 둔다. 분포 테스트는 반복 횟수를 충분히(예: 1000번) 돌린다.

### 4-2. 데이터 검증 테스트 (DataTable, 설정, 에셋 참조)
게임과 **같은 경로로** 테이블/설정을 로드해서 검사한다 (테스트용 하드코딩 경로 금지).
자주 쓰는 검사: 모든 행에 필수 클래스/에셋 참조가 있는지, 소프트 참조가 실제로 로드되는지, 값 범위, 행 이름 규칙, 서로 다른 테이블 간 키 일치.
기획 값이 바뀌어도 깨지지 않게 "구체적인 숫자" 대신 "규칙"을 검사하는 것을 우선한다.

### 4-3. 서브시스템 / UObject 단독 테스트
- `UGameInstanceSubsystem` 은 `ClassWithin = UGameInstance` 라서 Outer 를 패키지로 주면 ensure 로 테스트가 실패한다. 임시 GameInstance 를 Outer 로:
```cpp
UGameInstance* TempGI = NewObject<UGameInstance>(GetTransientPackage(), NAME_None, RF_Transient);
UMySubsystem* Sub = NewObject<UMySubsystem>(TempGI, NAME_None, RF_Transient);
```
- 세이브를 쓰는 시스템은 테스트 전용 슬롯 이름을 주입할 수 있게 `SetupForTest(SlotName, ...)` 같은 테스트 진입점을 둔다.
  테스트 시작과 끝에 그 슬롯을 지운다 (`UGameplayStatics::DeleteGameInSlot`). 실제 세이브 슬롯은 절대 건드리지 않는다.
- 옛 버전 세이브 호환은 옛 구조의 세이브 객체를 직접 만들어 넣고 로드 결과를 검사한다.

### 4-4. 월드가 필요한 테스트
임시 게임 월드를 만들어 액터를 스폰하고, 끝나면 반드시 정리한다 (엔진 버전마다 세부 API 가 다를 수 있으니 컴파일로 확인):
```cpp
UWorld* World = UWorld::CreateWorld(EWorldType::Game, false);
FWorldContext& Ctx = GEngine->CreateNewWorldContext(EWorldType::Game);
Ctx.SetCurrentWorld(World);
World->InitializeActorsForPlay(FURL());
World->BeginPlay();
AMyActor* A = World->SpawnActor<AMyActor>();
// ... World->Tick(LEVELTICK_All, 0.016f); 로 몇 프레임 진행 후 검증 ...
GEngine->DestroyWorldContext(World);
World->DestroyWorld(false);
```
GameMode/PlayerController/UI 흐름까지 필요하면 4-6의 맵 로드 테스트나 5장의 인게임 검증기를 쓴다.

### 4-5. 복합(Complex) 테스트: 같은 검사를 여러 대상에
```cpp
IMPLEMENT_COMPLEX_AUTOMATION_TEST(FMyEveryWeaponTest, "<Project>.Weapon.Each", MyTests::Flags)
void FMyEveryWeaponTest::GetTests(TArray<FString>& OutBeautifiedNames, TArray<FString>& OutTestCommands) const
{
	// 테이블의 행마다 하나씩 : 표시 이름, 파라미터
	for (const FName& Row : LoadWeaponRowNames()) { OutBeautifiedNames.Add(Row.ToString()); OutTestCommands.Add(Row.ToString()); }
}
bool FMyEveryWeaponTest::RunTest(const FString& Parameters) { /* Parameters = 행 이름 */ return true; }
```

### 4-6. 잠복(Latent) 테스트: 시간 경과, 맵 로드, PIE
```cpp
#include "Tests/AutomationCommon.h"
DEFINE_LATENT_AUTOMATION_COMMAND_ONE_PARAMETER(FCheckSomething, FAutomationTestBase*, Test);
bool FCheckSomething::Update()
{
	// true 를 돌려주면 끝, false 면 다음 프레임에 다시 호출
	Test->TestTrue(TEXT("조건"), /*...*/ true);
	return true;
}
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FMyMapFlowTest, "<Project>.Flow.MapLoads", MyTests::Flags)
bool FMyMapFlowTest::RunTest(const FString&)
{
	AutomationOpenMap(TEXT("/Game/Maps/MyMap"));          // 맵 열기 (Engine 모듈)
	ADD_LATENT_AUTOMATION_COMMAND(FEngineWaitLatentCommand(2.0f));
	ADD_LATENT_AUTOMATION_COMMAND(FCheckSomething(this));
	return true;
}
```
- 에디터 PIE 가 필요하면 `Tests/AutomationEditorCommon.h` (UnrealEd 모듈)의 `FStartPIECommand`, `FEndPlayMapCommand`, `FWaitForMapToLoadCommand` 를 쓴다.
  이 경우 테스트를 `#if WITH_EDITOR` 로 감싸고 Build.cs 에 `UnrealEd` 의존성이 필요하다 (Build.cs 를 사람이 관리하면 보고만 한다).
- 잠복 테스트는 느리고 불안정하기 쉬우니 대기 시간은 고정 시간보다 "조건이 될 때까지 + 타임아웃" 으로 짠다.
- BDD 스타일을 원하면 `BEGIN_DEFINE_SPEC / END_DEFINE_SPEC` + `Describe/It/LatentIt/BeforeEach/AfterEach` (Spec 테스트)도 같은 러너로 돈다.

### 4-7. UI 테스트
위젯 로직(텍스트 포맷, 버튼 활성 조건, 목록 개수)은 위젯을 띄우지 말고 로직 함수를 분리해서 단순 테스트로 검사한다.
실제 화면 배치·폰트·현지화 확인은 5장 검증기의 스크린샷이나 사람이 보는 캡처로 한다.

## 5. 인게임 자동 검증기 (Development 빌드/패키지용)

자동화 테스트로 잡기 어려운 "실제 게임 흐름" 은 게임 안에서 스스로 진행하며 검사하는 검증기를 만든다.

구조:
- 파일 전체 `#if !UE_BUILD_SHIPPING` (Shipping 에서 빠짐).
- 시작 방법 두 가지: 실행 인자(`-<Name>Verify`)면 엔진 초기화 후 자동 시작, 콘솔 명령(`<proj>.Verify`)으로도 시작.
  ```cpp
  static FDelayedAutoRegisterHelper AutoStart(EDelayedRegisterRunPhase::EndOfEngineInit, []()
  { if (FParse::Param(FCommandLine::Get(), TEXT("MyVerify")) && !GIsEditor) { StartRunner(/*bQuit*/true); } });
  static FAutoConsoleCommand Cmd(TEXT("my.Verify"), TEXT("게임 흐름 자동 검증"), FConsoleCommandDelegate::CreateLambda([]{ StartRunner(false); }));
  ```
- 진행: `FTSTicker::GetCoreTicker().AddTicker(..., 0.25f)` 로 단계(enum) 상태 기계. 단계마다 "조건 충족 또는 타임아웃" 으로 넘어감.
  게임 월드는 `GEngine->GetWorldContexts()` 에서 `WorldType == EWorldType::Game` 인 것.
- 사람 입력이 필요한 곳(레벨업 선택, 확인 버튼)은 위젯을 찾아 대신 호출해서 계속 진행.
- 결과: `Saved/<Name>/<Name>.txt` 에 `PASS`/`FAIL` 한 줄씩 + 마지막 줄 `RESULT OK` / `RESULT FAILED`. 단계마다 `FScreenshotRequest::RequestScreenshot` 로 png.
- 끝나면 테스트 세이브 슬롯 삭제 후 `FPlatformMisc::RequestExit(false, ...)` (스크린샷 저장을 위해 1~2초 뒤).

성능 측정도 같은 구조로: 콘솔 명령 `<proj>.Perf.Run [quit]` → 맵 로딩 후 몇 초 안정화 → 단계별(예: 액터 0/100/300개) 프레임·GameThread·RenderThread·GPU 평균과 p95 측정
→ `Saved/Profiling/...` 에 표로 저장 (`CsvProfile Start/Stop` 병행). 실행: `<Game>.exe <맵> -ExecCmds="<proj>.Perf.Run quit"`.
측정 중에는 `t.MaxFPS 0`, `r.VSync 0` 으로 프레임 제한을 푼다.

## 6. 패키지 빌드와 실행 검증

패키지 전에 3장 테스트를 통과시킨다.

```bat
call "<Engine>\Engine\Build\BatchFiles\RunUAT.bat" BuildCookRun -project="<uproject>" -target=<GameTarget> -platform=Win64 ^
  -clientconfig=Shipping -build -nocompileeditor -cook -stage -pak -iostore -prereqs ^
  -archive -archivedirectory="<출력>\_staging" -nop4 -utf8output -unattended -noxge
if errorlevel 1 (echo PACKAGE FAILED & exit /b 1)
```
- `-nocompileeditor`: 에디터를 켠 채로 패키지 가능 (에디터 DLL 은 안 건드림).
- 패키지 후처리: `.pdb` 는 출력 폴더 밖 `_Symbols` 로 옮겨 보관(크래시 분석용, 배포 금지), 필요하면 실행 파일 이름 변경,
  폰트 등 라이선스 파일(예: SIL OFL 텍스트) 동봉.
- 데모/체험판은 별도 Target(`<Project>Demo.Target.cs` 에 정의 매크로) + 쿡 제외 규칙으로, 코드에서는 공용 판정 함수 하나(`IsDemoBuild()`)로만 분기.

실행 검증:
1. **Development 패키지**: 5장 검증기를 인자로 실행하고 결과 파일을 읽는다. 타임아웃 감시 포함 예:
   ```bat
   powershell -NoProfile -Command "$p = Start-Process '<출력>\<Game>.exe' -ArgumentList '-MyVerify -windowed -ResX=1280 -ResY=720' -PassThru; if (-not $p.WaitForExit(600000)) { $p.Kill(); exit 9 }; exit 0"
   findstr /C:"RESULT OK" "<출력>\<Game>\Saved\<Name>\<Name>.txt" >nul || (echo VERIFY FAILED & exit /b 1)
   ```
   (패키지 게임의 Saved 위치는 설정에 따라 `%LOCALAPPDATA%\<Project>\Saved` 일 수 있으니 실제 위치를 확인)
2. **Shipping 패키지** (검증기/로그 없음): 실행 → N초 후 프로세스가 살아 있는지, `Saved\Crashes` 가 새로 생기지 않았는지 확인,
   가능하면 화면 캡처로 시작 로고·로비·언어별 텍스트를 사람이 확인.

## 7. (선택) 웹 테스트 러너

브라우저 버튼으로 BuildAndTest.bat 을 돌리고 결과/기록을 보는 로컬 서버(Node). 만들 때 지킬 것:
- `127.0.0.1` 에만 바인딩, 프로젝트마다 겹치지 않는 포트. 요청의 `Host` 와 POST 의 `Origin` 이 자기 주소가 아니면 거부 (DNS 리바인딩/다른 사이트 요청 차단), POST 는 JSON 만.
- 실행 가능한 명령은 BuildAndTest.bat 하나로 고정, 필터는 `^[A-Za-z0-9_.+]{1,200}$` 만 허용 (명령 주입 방지).
- 진행 상황은 bat 출력의 `[1/3]`~`[3/3]` 줄과 `-abslog` 파일 tail(0.5초 간격, `Test Started/Completed` 줄 파싱)로 표시.
- 결과는 index.json 을 요약해 `Saved/TestRunner/history.json` 에 최근 N개 보관. 중지 버튼은 `taskkill /PID <pid> /T /F` 로 프로세스 트리 종료.
- 실행 bat 은 `where node` → `%ProgramFiles%\nodejs\node.exe` 순서로 Node 를 찾고, 이미 켜져 있으면 브라우저만 연다.
