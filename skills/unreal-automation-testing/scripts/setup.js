#!/usr/bin/env node
// 언리얼 프로젝트 자동 세팅 (unreal-automation-testing 스킬)
//
//   node setup.js [폴더]           폴더(기본: 현재 폴더)를 세팅. .uproject 가 바로 아래 하위 폴더에
//                                  하나만 있으면 (예: Game/MyGame.uproject) 그 프로젝트를 쓴다
//   node setup.js --update [폴더]  CLAUDE.md 의 작업 규칙 블록을 지금 스킬 내용으로 다시 쓴다
//   node setup.js --hook           Claude Code SessionStart 훅용: 언리얼 프로젝트가 아니거나
//                                  이미 세팅됐으면 아무것도 출력하지 않고, 항상 종료코드 0
//
// 하는 일 (이미 있는 파일은 건드리지 않음):
//   1. templates/BuildAndTest.bat 을 .uproject 옆에 복사 (UTF-8 BOM 없음, CRLF 로 맞춤)
//   2. Source/<모듈>/DevelopTest/<Project>SmokeTest.cpp 스모크 테스트 생성
//   3. SKILL.md 1장의 작업 규칙을 CLAUDE.md (시작 폴더) 에 표시 블록으로 추가
// CLAUDE.md 에 표시 블록이 있으면 "세팅 완료" 로 보고 다시 하지 않는다.
'use strict';

const fs = require('fs');
const path = require('path');

const SKILL_DIR = path.join(__dirname, '..');
const MARK_BEGIN = '<!-- unreal-automation-testing:begin -->';
const MARK_END = '<!-- unreal-automation-testing:end -->';
const FAIL_ENV = 'UAT_SMOKE_EXPECT_FAIL';

// 하위 폴더를 찾을 때 건너뛰는 폴더 (언리얼 생성물, 패키지, 숨김 폴더)
const SKIP_DIRS = new Set(['binaries', 'intermediate', 'saved', 'deriveddatacache', 'node_modules', 'content', 'config', 'source', 'plugins']);

function uprojectsIn(dir) {
  try { return fs.readdirSync(dir).filter((n) => n.toLowerCase().endsWith('.uproject')); } catch { return []; }
}

// start 폴더 또는 바로 아래 하위 폴더에서 .uproject 를 찾는다
function findUproject(start) {
  let found = uprojectsIn(start).map((n) => path.join(start, n));
  if (found.length === 0) {
    let subs = [];
    try {
      subs = fs.readdirSync(start, { withFileTypes: true })
        .filter((d) => d.isDirectory() && !d.name.startsWith('.') && !SKIP_DIRS.has(d.name.toLowerCase()))
        .map((d) => d.name).sort();
    } catch { return { error: `폴더를 읽지 못했습니다: ${start}` }; }
    for (const d of subs) found.push(...uprojectsIn(path.join(start, d)).map((n) => path.join(start, d, n)));
  }
  if (found.length === 0) return { none: true };
  if (found.length > 1) {
    const list = found.map((f) => path.relative(start, f)).join(', ');
    return { error: `.uproject 가 여러 개입니다 (${list}). 세팅할 프로젝트 폴더에서 다시 실행하세요.` };
  }
  const file = found[0];
  return { file, root: path.dirname(file), name: path.basename(file, path.extname(file)) };
}

function readText(file) {
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
}

function isSetUp(start) {
  const cur = readText(path.join(start, 'CLAUDE.md'));
  return cur !== null && cur.includes(MARK_BEGIN);
}

// 기존 파일 줄바꿈(CRLF/LF)에 맞춘다
function matchEol(text, like) {
  const lf = text.replace(/\r\n/g, '\n');
  return like && like.includes('\r\n') ? lf.replace(/\n/g, '\r\n') : lf;
}

function rulesBlock(project, batRel) {
  const bat = batRel === 'BuildAndTest.bat' ? 'BuildAndTest.bat' : batRel.split(path.sep).join('\\');
  return [
    MARK_BEGIN,
    '## 언리얼 빌드 + 자동화 테스트 (unreal-automation-testing 스킬)',
    '',
    `- 빌드+테스트: 에디터를 닫고 \`${bat} [필터] [NOBUILD]\` (기본 필터 \`${project}\`). 종료코드 0 성공 / 1 테스트 실패·0개 / 2 에디터 실행 중 / 3 리포트 없음 / 4 경로 감지 실패.`,
    '',
    rulesFromSkill(project),
    MARK_END,
  ].join('\n');
}

// CLAUDE.md 표시 블록 사이를 지금 스킬 내용으로 바꾼다
function update(start) {
  start = path.resolve(start);
  const up = findUproject(start);
  if (up.none) return { skipped: `.uproject 가 없습니다: ${start}` };
  if (up.error) return { skipped: up.error };
  const md = path.join(start, 'CLAUDE.md');
  const cur = readText(md);
  const b = cur === null ? -1 : cur.indexOf(MARK_BEGIN);
  const e = cur === null ? -1 : cur.indexOf(MARK_END, b);
  if (b < 0 || e < 0) return { skipped: 'CLAUDE.md 에 작업 규칙 블록이 없습니다. 먼저 세팅하세요.' };
  const block = matchEol(rulesBlock(up.name, path.relative(start, path.join(up.root, 'BuildAndTest.bat'))), cur);
  const next = cur.slice(0, b) + block + cur.slice(e + MARK_END.length);
  if (next === cur) return { project: up.name, changed: false };
  fs.writeFileSync(md, next, 'utf8');
  return { project: up.name, changed: true };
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

function setup(start) {
  start = path.resolve(start);
  const up = findUproject(start);
  if (up.none) return { skipped: `.uproject 가 없습니다: ${start}` };
  if (up.error) return { skipped: up.error };
  const project = up.name;
  const root = up.root;
  const done = [];
  const kept = [];
  const notes = [];

  // 1. BuildAndTest.bat
  const bat = path.join(root, 'BuildAndTest.bat');
  if (fs.existsSync(bat)) {
    kept.push(`${path.relative(start, bat)} (이미 있음)`);
  } else {
    let text = fs.readFileSync(path.join(SKILL_DIR, 'templates', 'BuildAndTest.bat'), 'utf8');
    text = text.replace(/^\uFEFF/, '').replace(/\r?\n/g, '\r\n');
    fs.writeFileSync(bat, text, 'utf8');
    done.push(path.relative(start, bat));
  }

  // 2. 스모크 테스트
  const moduleDir = findModuleDir(root, project);
  if (!moduleDir) {
    notes.push('Source 폴더(게임 모듈)가 없어 스모크 테스트를 만들지 않았습니다. 블루프린트 전용 프로젝트라면 에디터에서 C++ 클래스를 하나 추가한 뒤, Claude 에게 "언리얼 테스트 세팅해줘" 라고 하거나 `npx unreal-automation-testing --setup` 을 다시 실행하세요.');
  } else {
    const testDir = path.join(moduleDir, 'DevelopTest');
    const testFile = path.join(testDir, `${project}SmokeTest.cpp`);
    const rel = path.relative(start, testFile);
    if (fs.existsSync(testFile)) {
      kept.push(`${rel} (이미 있음)`);
    } else {
      fs.mkdirSync(testDir, { recursive: true });
      fs.writeFileSync(testFile, smokeTestSource(project), 'utf8');
      done.push(rel);
    }
  }

  // 3. CLAUDE.md 작업 규칙 (시작 폴더에 둠. 마지막에 써야 중간 실패 시 다음에 다시 시도됨)
  const md = path.join(start, 'CLAUDE.md');
  const block = rulesBlock(project, path.relative(start, bat));
  const cur = readText(md);
  if (cur === null) {
    fs.writeFileSync(md, `# ${project}\n\n${block}\n`, 'utf8');
    done.push('CLAUDE.md (새로 만듦)');
  } else if (cur.includes(MARK_BEGIN)) {
    kept.push('CLAUDE.md 작업 규칙 (이미 있음)');
  } else {
    fs.writeFileSync(md, matchEol(`${cur.replace(/\s*$/, '')}\n\n${block}\n`, cur), 'utf8');
    done.push('CLAUDE.md (작업 규칙 추가)');
  }

  const batCmd = path.relative(start, bat).split(path.sep).join('\\');
  return { project, root, uproject: up.file, batCmd, done, kept, notes, hasModule: !!moduleDir };
}

function report(r, root) {
  const lines = [];
  lines.push(`[unreal-automation-testing] 언리얼 프로젝트 자동 세팅: ${r.project} (${r.root || root})`);
  if (r.done.length) lines.push(`  만든 것   : ${r.done.join(', ')}`);
  if (r.kept.length) lines.push(`  그대로 둠 : ${r.kept.join(', ')}`);
  for (const n of r.notes) lines.push(`  참고      : ${n}`);
  if (!r.hasModule) return lines.join('\n');
  lines.push('  확인 방법 (에디터를 닫은 상태에서):');
  lines.push(`    1) ${r.batCmd}   → 처음 세 줄의 프로젝트/엔진/타깃 확인, 결과 0`);
  lines.push(`    2) cmd /c "set ${FAIL_ENV}=1&& ${r.batCmd} ${r.project}.Smoke NOBUILD"   → 결과 1 (실패 경로 확인)`);
  return lines.join('\n');
}

function main() {
  const argv = process.argv.slice(2);
  const hook = argv.includes('--hook');
  const doUpdate = argv.includes('--update');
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

  if (doUpdate) {
    const u = update(root);
    if (u.skipped) console.log(`업데이트 건너뜀: ${u.skipped}`);
    else console.log(u.changed ? 'CLAUDE.md 작업 규칙을 최신 내용으로 바꿨습니다.' : 'CLAUDE.md 작업 규칙이 이미 최신입니다.');
    return;
  }

  const r = setup(root);
  if (r.skipped) { console.log(`자동 세팅 건너뜀: ${r.skipped}`); return; }
  console.log(report(r, root));
}

if (require.main === module) main();
module.exports = { setup, update, report, findUproject, isSetUp, MARK_BEGIN, MARK_END, FAIL_ENV };
