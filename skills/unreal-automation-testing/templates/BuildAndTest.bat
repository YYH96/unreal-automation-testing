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
