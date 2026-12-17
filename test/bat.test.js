// templates/BuildAndTest.bat 을 실제 cmd 로 실행해 보는 테스트 (Windows 에서만)
// 언리얼 엔진 없이 확인할 수 있는 것: 감지 실패 코드, 빌드 실패 코드 전달, 경로의 공백
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const TEMPLATE = path.join(__dirname, '..', 'skills', 'unreal-automation-testing', 'templates', 'BuildAndTest.bat');
const skip = process.platform !== 'win32' && 'Windows 에서만 실행';

function project(name, { engine = '' } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uat bat '));
  fs.writeFileSync(path.join(dir, `${name}.uproject`), '{"EngineAssociation":"9.9-not-installed"}');
  let bat = fs.readFileSync(TEMPLATE, 'utf8');
  if (engine) bat = bat.replace('set "ENGINE="', `set "ENGINE=${engine}"`);
  fs.writeFileSync(path.join(dir, 'BuildAndTest.bat'), bat);
  return dir;
}

function runBat(dir, args = '') {
  const bat = path.join(dir, 'BuildAndTest.bat');
  return spawnSync('cmd.exe', ['/d', '/s', '/c', `""${bat}" ${args}"`], {
    cwd: dir, encoding: 'utf8', windowsVerbatimArguments: true,
  });
}

test('엔진을 못 찾으면 코드 4', { skip }, () => {
  const r = runBat(project('MyGame'));
  assert.equal(r.status, 4, r.stdout + r.stderr);
  assert.match(r.stdout, /9\.9-not-installed/);
});

test('.uproject 가 여러 개면 코드 4', { skip }, () => {
  const dir = project('MyGame');
  fs.writeFileSync(path.join(dir, 'Other.uproject'), '{}');
  const r = runBat(dir);
  assert.equal(r.status, 4, r.stdout + r.stderr);
  assert.match(r.stdout, /여러 개/);
});

test('빌드 실패 코드를 그대로 돌려주고, 처음 세 줄에 프로젝트/엔진/타깃을 보여 준다', { skip }, () => {
  const engine = fs.mkdtempSync(path.join(os.tmpdir(), 'fake engine '));
  const batchDir = path.join(engine, 'Engine', 'Build', 'BatchFiles');
  fs.mkdirSync(batchDir, { recursive: true });
  fs.writeFileSync(path.join(batchDir, 'Build.bat'), '@echo off\r\necho FAKE BUILD %*\r\nexit /b 7\r\n');

  const dir = project('MyGame', { engine });
  const r = runBat(dir);
  assert.equal(r.status, 7, r.stdout + r.stderr);
  const lines = r.stdout.split(/\r?\n/);
  assert.match(lines[0], /MyGame\.uproject/);
  assert.ok(lines[1].includes(engine), lines[1]);
  assert.match(lines[2], /MyGameEditor Win64 Development/);
  assert.match(r.stdout, /FAKE BUILD MyGameEditor Win64 Development -Project=/);
});

test('NOBUILD 에서 에디터 실행 파일이 없으면 성공(0)으로 끝나지 않는다', { skip }, () => {
  const engine = fs.mkdtempSync(path.join(os.tmpdir(), 'fake engine '));
  fs.mkdirSync(path.join(engine, 'Engine', 'Build', 'BatchFiles'), { recursive: true });
  fs.writeFileSync(path.join(engine, 'Engine', 'Build', 'BatchFiles', 'Build.bat'), '@exit /b 0\r\n');

  const r = runBat(project('MyGame', { engine }), 'MyGame NOBUILD');
  assert.notEqual(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /빌드 생략/);
});
