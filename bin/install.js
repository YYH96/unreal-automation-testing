#!/usr/bin/env node
// unreal-automation-testing 스킬 설치기
//   npx unreal-automation-testing             → ~/.claude/skills 에 설치 (모든 프로젝트)
//   npx unreal-automation-testing --project   → ./.claude/skills 에 설치 (현재 프로젝트만)
//   --force      이미 설치돼 있으면 덮어쓰기
//   --uninstall  설치된 스킬 삭제
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const SKILL = 'unreal-automation-testing';
const args = new Set(process.argv.slice(2));

if (args.has('-h') || args.has('--help')) {
  console.log(`사용법: npx ${SKILL} [--project] [--force] [--uninstall]
  (옵션 없음)   ~/.claude/skills/${SKILL} 에 설치 (모든 프로젝트에서 사용)
  --project     현재 폴더의 .claude/skills/${SKILL} 에 설치 (이 프로젝트에서만 사용)
  --force       이미 있으면 덮어쓰기
  --uninstall   설치된 스킬 삭제`);
  process.exit(0);
}

const base = args.has('--project')
  ? path.join(process.cwd(), '.claude', 'skills')
  : path.join(os.homedir(), '.claude', 'skills');
const dest = path.join(base, SKILL);
const src = path.join(__dirname, '..', 'skills', SKILL);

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
    console.error(`이미 설치돼 있습니다: ${dest}\n새 버전으로 바꾸려면 --force 를 붙여 다시 실행하세요.`);
    process.exit(1);
  }
  fs.rmSync(dest, { recursive: true, force: true });
}

fs.mkdirSync(base, { recursive: true });
fs.cpSync(src, dest, { recursive: true });
console.log(`설치했습니다: ${dest}`);
console.log('Claude Code 를 다시 시작하면 스킬이 보입니다. 템플릿: templates/BuildAndTest.bat');
