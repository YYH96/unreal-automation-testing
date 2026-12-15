#!/usr/bin/env node
// 언리얼 프로젝트 자동 세팅 (unreal-automation-testing 스킬)
//
//   node setup.js [프로젝트폴더]   프로젝트 폴더(기본: 현재 폴더)를 세팅
//   node setup.js --hook           Claude Code SessionStart 훅용: 언리얼 프로젝트가 아니거나
//                                  이미 세팅됐으면 아무것도 출력하지 않고, 항상 종료코드 0
//
// 하는 일 (이미 있는 파일은 건드리지 않음):
//   1. templates/BuildAndTest.bat 을 .uproject 옆에 복사 (UTF-8 BOM 없음, CRLF 로 맞춤)
//   2. Source/<모듈>/DevelopTest/<Project>SmokeTest.cpp 스모크 테스트 생성
//   3. SKILL.md 1장의 작업 규칙을 CLAUDE.md 에 표시 블록으로 추가
// CLAUDE.md 에 표시 블록이 있으면 "세팅 완료" 로 보고 다시 하지 않는다.
'use strict';

const fs = require('fs');
const path = require('path');

const SKILL_DIR = path.join(__dirname, '..');
const MARK_BEGIN = '<!-- unreal-automation-testing:begin -->';
const MARK_END = '<!-- unreal-automation-testing:end -->';
const FAIL_ENV = 'UAT_SMOKE_EXPECT_FAIL';

function findUproject(dir) {
  let names;
  try { names = fs.readdirSync(dir); } catch { return { error: `폴더를 읽지 못했습니다: ${dir}` }; }
  const found = names.filter((n) => n.toLowerCase().endsWith('.uproject'));
  if (found.length === 0) return { none: true };
  if (found.length > 1) return { error: `.uproject 가 여러 개입니다 (${found.join(', ')}). 자동 세팅을 건너뜁니다.` };
  return { file: path.join(dir, found[0]), name: path.basename(found[0], path.extname(found[0])) };
}

function isSetUp(root) {
  const md = path.join(root, 'CLAUDE.md');
  return fs.existsSync(md) && fs.readFileSync(md, 'utf8').includes(MARK_BEGIN);
}

// 게임 모듈 폴더: Source/<Project> 가 있으면 그것, 없으면 *.Build.cs 가 있는 첫 폴더
function findModuleDir(root, project) {
  const source = path.join(root, 'Source');
  if (!fs.existsSync(source)) return null;
  const preferred = path.join(source, project);
  if (fs.existsSync(path.join(preferred, `${project}.Build.cs`))) return preferred;
  const dirs = fs.readdirSync(source, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
  for (const d of dirs) {
    if (fs.existsSync(path.join(source, d, `${d}.Build.cs`))) return path.join(source, d);
  }
  return null;
}

function rulesFromSkill(project) {
  const skill = fs.readFileSync(path.join(SKILL_DIR, 'SKILL.md'), 'utf8');
  const m = skill.match(/## 1\.[^\n]*\n+```text\n([\s\S]*?)```/);
  if (!m) throw new Error('SKILL.md 에서 1장 작업 규칙 블록을 찾지 못했습니다.');
  return m[1].trimEnd().split('<Project>').join(project);
}

function smokeTestSource(project) {
  const ident = project.replace(/[^A-Za-z0-9_]/g, '_');
  return `// Setup smoke test created by the unreal-automation-testing skill.
// Normal run passes. With environment variable ${FAIL_ENV}=1 it fails on purpose,
// so you can check that BuildAndTest.bat returns 1 on failure without editing code:
//   cmd /c "set ${FAIL_ENV}=1&& BuildAndTest.bat ${project}.Smoke NOBUILD"
#include "Misc/AutomationTest.h"
#include "HAL/PlatformMisc.h"

#if WITH_DEV_AUTOMATION_TESTS

IMPLEMENT_SIMPLE_AUTOMATION_TEST(F${ident}SmokeSetupTest, "${project}.Smoke.Setup",
	EAutomationTestFlags::EditorContext | EAutomationTestFlags::SmokeFilter)

bool F${ident}SmokeSetupTest::RunTest(const FString& Parameters)
{
	TestEqual(TEXT("1 + 1 == 2"), 1 + 1, 2);

	if (FPlatformMisc::GetEnvironmentVariable(TEXT("${FAIL_ENV}")).TrimStartAndEnd() == TEXT("1"))
	{
		AddError(TEXT("${FAIL_ENV}=1: failing on purpose to check the failure path."));
	}
	return true;
}

#endif // WITH_DEV_AUTOMATION_TESTS
`.replace(/\r?\n/g, '\r\n');
}

function setup(root) {
  const up = findUproject(root);
  if (up.none) return { skipped: `.uproject 가 없습니다: ${root}` };
  if (up.error) return { skipped: up.error };
  const project = up.name;
  const done = [];
  const kept = [];
  const notes = [];

  // 1. BuildAndTest.bat
  const bat = path.join(root, 'BuildAndTest.bat');
  if (fs.existsSync(bat)) {
    kept.push('BuildAndTest.bat (이미 있음)');
  } else {
    let text = fs.readFileSync(path.join(SKILL_DIR, 'templates', 'BuildAndTest.bat'), 'utf8');
    text = text.replace(/^﻿/, '').replace(/\r?\n/g, '\r\n');
    fs.writeFileSync(bat, text, 'utf8');
    done.push('BuildAndTest.bat');
  }

  // 2. 스모크 테스트
  const moduleDir = findModuleDir(root, project);
  if (!moduleDir) {
    notes.push('Source 폴더(게임 모듈)가 없어 스모크 테스트를 만들지 않았습니다. 블루프린트 전용 프로젝트라면 에디터에서 C++ 클래스를 하나 추가한 뒤, Claude 에게 "언리얼 테스트 세팅해줘" 라고 하거나 `npx unreal-automation-testing --setup` 을 다시 실행하세요.');
  } else {
    const testDir = path.join(moduleDir, 'DevelopTest');
    const testFile = path.join(testDir, `${project}SmokeTest.cpp`);
    const rel = path.relative(root, testFile);
    if (fs.existsSync(testFile)) {
      kept.push(`${rel} (이미 있음)`);
    } else {
      fs.mkdirSync(testDir, { recursive: true });
      fs.writeFileSync(testFile, smokeTestSource(project), 'utf8');
      done.push(rel);
    }
  }

  // 3. CLAUDE.md 작업 규칙 (마지막에 써야 중간 실패 시 다음에 다시 시도됨)
  const md = path.join(root, 'CLAUDE.md');
  const block = [
    MARK_BEGIN,
    '## 언리얼 빌드 + 자동화 테스트 (unreal-automation-testing 스킬)',
    '',
    `- 빌드+테스트: 에디터를 닫고 \`BuildAndTest.bat [필터] [NOBUILD]\` (기본 필터 \`${project}\`). 종료코드 0 성공 / 1 테스트 실패·0개 / 2 에디터 실행 중 / 3 리포트 없음 / 4 경로 감지 실패.`,
    '',
    rulesFromSkill(project),
    MARK_END,
    '',
  ].join('\n');
  if (!fs.existsSync(md)) {
    fs.writeFileSync(md, `# ${project}\n\n${block}`, 'utf8');
    done.push('CLAUDE.md (새로 만듦)');
  } else {
    const cur = fs.readFileSync(md, 'utf8');
    if (cur.includes(MARK_BEGIN)) {
      kept.push('CLAUDE.md 작업 규칙 (이미 있음)');
    } else {
      fs.writeFileSync(md, `${cur.replace(/\s*$/, '')}\n\n${block}`, 'utf8');
      done.push('CLAUDE.md (작업 규칙 추가)');
    }
  }

  return { project, uproject: up.file, done, kept, notes, hasModule: !!moduleDir };
}

function report(r, root) {
  const lines = [];
  lines.push(`[unreal-automation-testing] 언리얼 프로젝트 자동 세팅: ${r.project} (${root})`);
  if (r.done.length) lines.push(`  만든 것   : ${r.done.join(', ')}`);
  if (r.kept.length) lines.push(`  그대로 둠 : ${r.kept.join(', ')}`);
  for (const n of r.notes) lines.push(`  참고      : ${n}`);
  if (!r.hasModule) return lines.join('\n');
  lines.push('  확인 방법 (에디터를 닫은 상태에서):');
  lines.push(`    1) BuildAndTest.bat   → 처음 세 줄의 프로젝트/엔진/타깃 확인, 결과 0`);
  lines.push(`    2) cmd /c "set ${FAIL_ENV}=1&& BuildAndTest.bat ${r.project}.Smoke NOBUILD"   → 결과 1 (실패 경로 확인)`);
  return lines.join('\n');
}

function main() {
  const argv = process.argv.slice(2);
  const hook = argv.includes('--hook');
  const dirArg = argv.find((a) => !a.startsWith('-'));
  const root = path.resolve(dirArg || process.env.CLAUDE_PROJECT_DIR || process.cwd());

  if (hook) {
    try {
      const up = findUproject(root);
      if (up.none || up.error || isSetUp(root)) return;
      const r = setup(root);
      if (r.skipped) return;
      console.log(report(r, root));
      console.log('  → 사용자에게 위 세팅 결과를 알리고, 사용자가 원하면 위 확인 방법을 진행하세요.');
    } catch (e) {
      console.log(`[unreal-automation-testing] 자동 세팅 중 오류: ${e.message}`);
    }
    return;
  }

  const r = setup(root);
  if (r.skipped) { console.log(`자동 세팅 건너뜀: ${r.skipped}`); return; }
  console.log(report(r, root));
}

if (require.main === module) main();
module.exports = { setup, report, findUproject };
