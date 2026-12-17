#!/usr/bin/env node
// unreal-automation-testing 스킬 설치기
//   npx unreal-automation-testing             → ~/.claude/skills 에 설치 (모든 프로젝트)
//   npx unreal-automation-testing --project   → ./.claude/skills 에 설치 (현재 프로젝트만)
//   --force      이미 설치돼 있으면 덮어쓰기
//   --uninstall  설치된 스킬 삭제
//   --no-setup   현재 폴더가 언리얼 프로젝트여도 자동 세팅을 하지 않음
//   --setup      스킬 설치 없이 현재 폴더 프로젝트 세팅만
//   --update     스킬을 새 버전으로 바꾸고, 현재 폴더 프로젝트의 CLAUDE.md 작업 규칙도 최신으로
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const SKILL = 'unreal-automation-testing';
const args = new Set(process.argv.slice(2));

if (args.has('-h') || args.has('--help')) {
  console.log(`사용법: npx ${SKILL} [--project] [--force] [--uninstall] [--no-setup] [--setup] [--update]
  (옵션 없음)   ~/.claude/skills/${SKILL} 에 설치 (모든 프로젝트에서 사용)
                현재 폴더에 .uproject 가 있으면 프로젝트 자동 세팅까지 함
                (BuildAndTest.bat, 스모크 테스트, CLAUDE.md 작업 규칙)
  --project     현재 폴더의 .claude/skills/${SKILL} 에 설치 (이 프로젝트에서만 사용)
  --force       이미 있으면 덮어쓰기
  --uninstall   설치된 스킬 삭제
  --no-setup    프로젝트 자동 세팅을 하지 않음
  --setup       스킬은 설치하지 않고 현재 폴더 프로젝트 세팅만
  --update      스킬을 새 버전으로 바꾸고 (= --force), 현재 폴더 프로젝트의
                CLAUDE.md 작업 규칙 블록도 최신 내용으로 다시 씀`);
  process.exit(0);
}

const base = args.has('--project')
  ? path.join(process.cwd(), '.claude', 'skills')
  : path.join(os.homedir(), '.claude', 'skills');
const dest = path.join(base, SKILL);
const src = path.join(__dirname, '..', 'skills', SKILL);
const { setup, update, report } = require(path.join(src, 'scripts', 'setup.js'));

// 현재 폴더가 언리얼 프로젝트면 BuildAndTest.bat / 스모크 테스트 / CLAUDE.md 규칙을 만든다
function setupProject() {
  const root = process.cwd();
  const r = setup(root);
  if (r.skipped) {
    if (args.has('--setup')) console.log(`자동 세팅 건너뜀: ${r.skipped}`);
    else console.log('(현재 폴더에 .uproject 가 없어 프로젝트 세팅은 건너뜀. 프로젝트 폴더에서 다시 실행하거나, Claude 에게 "언리얼 테스트 세팅해줘" 라고 하면 됩니다.)');
    return;
  }
  console.log('');
  console.log(report(r, root));
}

function updateProject() {
  const u = update(process.cwd());
  if (u.skipped) { console.log(`(작업 규칙 업데이트 건너뜀: ${u.skipped})`); return false; }
  console.log(u.changed ? 'CLAUDE.md 작업 규칙을 최신 내용으로 바꿨습니다.' : 'CLAUDE.md 작업 규칙이 이미 최신입니다.');
  return true;
}

if (args.has('--setup')) { setupProject(); process.exit(0); }
if (args.has('--update')) args.add('--force');

if (args.has('--uninstall')) {
  if (!fs.existsSync(dest)) { console.log(`설치된 스킬이 없습니다: ${dest}`); process.exit(0); }
  fs.rmSync(dest, { recursive: true, force: true });
  console.log(`삭제했습니다: ${dest}`);
  process.exit(0);
}

if (!fs.existsSync(path.join(src, 'SKILL.md'))) {
  console.error(`[오류] 패키지 안에서 스킬 파일을 찾지 못했습니다: ${src}`);
  process.exit(1);
}

if (fs.existsSync(dest)) {
  if (!args.has('--force')) {
    console.log(`이미 설치돼 있습니다: ${dest} (새 버전으로 바꾸려면 --force)`);
  } else {
    fs.rmSync(dest, { recursive: true, force: true });
  }
}

if (!fs.existsSync(dest)) {
  fs.mkdirSync(base, { recursive: true });
  fs.cpSync(src, dest, { recursive: true });
  console.log(`설치했습니다: ${dest}`);
  console.log('Claude Code 를 다시 시작하면 스킬이 보입니다.');
}

if (args.has('--update')) {
  // 세팅된 프로젝트면 규칙만 갱신, 아니면 평소처럼 세팅
  if (!updateProject() && !args.has('--no-setup')) setupProject();
} else if (!args.has('--no-setup')) {
  setupProject();
}
