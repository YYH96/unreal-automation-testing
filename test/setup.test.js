// scripts/setup.js 와 bin/install.js 테스트 (node --test)
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const REPO = path.join(__dirname, '..');
const SKILL = path.join(REPO, 'skills', 'unreal-automation-testing');
const SETUP = path.join(SKILL, 'scripts', 'setup.js');
const INSTALL = path.join(REPO, 'bin', 'install.js');
const { setup, update, MARK_BEGIN, MARK_END } = require(SETUP);

function tmp() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'uat test '));
}

// 언리얼 프로젝트 흉내: <dir>/<name>.uproject (+ Source/<name>/<name>.Build.cs)
function makeProject(dir, name, { cpp = true } = {}) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${name}.uproject`), '{"EngineAssociation":"5.5"}');
  if (cpp) {
    fs.mkdirSync(path.join(dir, 'Source', name), { recursive: true });
    fs.writeFileSync(path.join(dir, 'Source', name, `${name}.Build.cs`), '');
  }
  return dir;
}

const read = (f) => fs.readFileSync(f, 'utf8');
const count = (s, sub) => s.split(sub).length - 1;
const hasLoneLf = (s) => /(^|[^\r])\n/.test(s);

function run(script, args, opts = {}) {
  return spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', ...opts });
}

test('새 프로젝트: bat, 스모크 테스트, CLAUDE.md 를 만든다', () => {
  const root = makeProject(tmp(), 'MyGame');
  const r = setup(root);
  assert.equal(r.project, 'MyGame');
  assert.equal(r.hasModule, true);

  const bat = fs.readFileSync(path.join(root, 'BuildAndTest.bat'));
  assert.notDeepEqual([...bat.subarray(0, 3)], [0xef, 0xbb, 0xbf], 'BOM 이 없어야 함');
  const batText = bat.toString('utf8');
  assert.ok(!hasLoneLf(batText), 'bat 은 CRLF 여야 함');
  const tpl = read(path.join(SKILL, 'templates', 'BuildAndTest.bat')).replace(/\r\n/g, '\n');
  assert.equal(batText.replace(/\r\n/g, '\n'), tpl, '템플릿과 같은 내용');

  const cpp = read(path.join(root, 'Source', 'MyGame', 'DevelopTest', 'MyGameSmokeTest.cpp'));
  assert.match(cpp, /"MyGame\.Smoke\.Setup"/);
  assert.match(cpp, /UAT_SMOKE_EXPECT_FAIL/);
  assert.ok(!hasLoneLf(cpp), 'cpp 는 CRLF');

  const md = read(path.join(root, 'CLAUDE.md'));
  assert.equal(count(md, MARK_BEGIN), 1);
  assert.equal(count(md, MARK_END), 1);
  assert.match(md, /Source\/MyGame\/DevelopTest/);
  assert.ok(!md.includes('<Project>'), '<Project> 가 실제 이름으로 바뀌어야 함');
});

test('다시 실행해도 아무것도 바꾸지 않는다', () => {
  const root = makeProject(tmp(), 'MyGame');
  setup(root);
  const before = read(path.join(root, 'CLAUDE.md'));
  const r = setup(root);
  assert.deepEqual(r.done, []);
  assert.equal(r.kept.length, 3);
  assert.equal(read(path.join(root, 'CLAUDE.md')), before);
});

test('기존 CLAUDE.md 내용을 지키고 CRLF 줄바꿈에 맞춘다', () => {
  const root = makeProject(tmp(), 'MyGame');
  fs.writeFileSync(path.join(root, 'CLAUDE.md'), '# Mine\r\n\r\nkeep me\r\n');
  setup(root);
  const md = read(path.join(root, 'CLAUDE.md'));
  assert.ok(md.startsWith('# Mine\r\n\r\nkeep me\r\n'));
  assert.ok(md.includes(MARK_BEGIN));
  assert.ok(!hasLoneLf(md), 'LF 가 섞이면 안 됨');
});

test('기존 bat 과 스모크 테스트는 덮어쓰지 않는다', () => {
  const root = makeProject(tmp(), 'MyGame');
  fs.writeFileSync(path.join(root, 'BuildAndTest.bat'), 'mine');
  setup(root);
  assert.equal(read(path.join(root, 'BuildAndTest.bat')), 'mine');
});

test('하위 폴더의 .uproject 를 찾는다 (bat 은 프로젝트 옆, CLAUDE.md 는 시작 폴더)', () => {
  const repo = tmp();
  fs.mkdirSync(path.join(repo, '.git'));
  makeProject(path.join(repo, 'Game'), 'MyGame');
  const r = setup(repo);
  assert.equal(r.project, 'MyGame');
  assert.ok(fs.existsSync(path.join(repo, 'Game', 'BuildAndTest.bat')));
  assert.ok(!fs.existsSync(path.join(repo, 'BuildAndTest.bat')));
  assert.ok(fs.existsSync(path.join(repo, 'Game', 'Source', 'MyGame', 'DevelopTest', 'MyGameSmokeTest.cpp')));
  assert.ok(!fs.existsSync(path.join(repo, 'Game', 'CLAUDE.md')));
  const md = read(path.join(repo, 'CLAUDE.md'));
  assert.ok(md.includes('`Game\\BuildAndTest.bat [필터] [NOBUILD]`'), md);
  assert.equal(r.batCmd, 'Game\\BuildAndTest.bat');
});

test('.uproject 가 여러 개면 건너뛴다', () => {
  const repo = tmp();
  makeProject(path.join(repo, 'A'), 'A');
  makeProject(path.join(repo, 'B'), 'B');
  const r = setup(repo);
  assert.match(r.skipped, /여러 개/);
  assert.deepEqual(fs.readdirSync(repo).sort(), ['A', 'B']);
});

test('블루프린트 전용 프로젝트는 스모크 테스트 없이 세팅한다', () => {
  const root = makeProject(tmp(), 'BP', { cpp: false });
  const r = setup(root);
  assert.equal(r.hasModule, false);
  assert.ok(fs.existsSync(path.join(root, 'BuildAndTest.bat')));
  assert.ok(!fs.existsSync(path.join(root, 'Source')));
  assert.equal(r.notes.length, 1);
});

test('언리얼 프로젝트가 아니면 아무것도 만들지 않는다', () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, 'README.md'), 'x');
  assert.ok(setup(dir).skipped);
  assert.deepEqual(fs.readdirSync(dir), ['README.md']);
});

test('--update 는 표시 블록 안만 최신으로 바꾼다', () => {
  const root = makeProject(tmp(), 'MyGame');
  fs.writeFileSync(path.join(root, 'CLAUDE.md'), '# Top\n');
  setup(root);
  const md = path.join(root, 'CLAUDE.md');
  const fresh = read(md);
  const b = fresh.indexOf(MARK_BEGIN);
  const e = fresh.indexOf(MARK_END) + MARK_END.length;
  fs.writeFileSync(md, `${fresh.slice(0, b)}${MARK_BEGIN}\nold rules\n${MARK_END}${fresh.slice(e)}\n\n## After\n`);

  const u = update(root);
  assert.equal(u.changed, true);
  const after = read(md);
  assert.ok(after.startsWith('# Top\n'));
  assert.ok(after.endsWith('## After\n'));
  assert.ok(!after.includes('old rules'));
  assert.ok(after.includes(fresh.slice(b, e)));

  assert.equal(update(root).changed, false, '두 번째는 바뀔 게 없음');
});

test('--update 는 세팅 안 된 프로젝트를 건드리지 않는다', () => {
  const root = makeProject(tmp(), 'MyGame');
  assert.ok(update(root).skipped);
  assert.ok(!fs.existsSync(path.join(root, 'CLAUDE.md')));
});

test('--hook: 처음엔 세팅 결과를 출력, 세팅된 뒤와 언리얼 아닌 폴더에선 조용히 0', () => {
  const root = makeProject(tmp(), 'MyGame');
  const env = { ...process.env, CLAUDE_PROJECT_DIR: root };
  const first = run(SETUP, ['--hook'], { env });
  assert.equal(first.status, 0);
  assert.match(first.stdout, /자동 세팅: MyGame/);

  const second = run(SETUP, ['--hook'], { env });
  assert.equal(second.status, 0);
  assert.equal(second.stdout, '');

  const other = tmp();
  const none = run(SETUP, ['--hook'], { env: { ...process.env, CLAUDE_PROJECT_DIR: other } });
  assert.equal(none.status, 0);
  assert.equal(none.stdout, '');
  assert.deepEqual(fs.readdirSync(other), []);
});

test('npx 설치기: 설치 + 세팅, 다시 실행해도 성공, --update 로 규칙 갱신', () => {
  const home = tmp();
  const root = makeProject(tmp(), 'MyGame');
  const env = { ...process.env, HOME: home, USERPROFILE: home };
  const opts = { cwd: root, env };

  const first = run(INSTALL, [], opts);
  assert.equal(first.status, 0, first.stderr);
  assert.ok(fs.existsSync(path.join(home, '.claude', 'skills', 'unreal-automation-testing', 'scripts', 'setup.js')));
  assert.ok(fs.existsSync(path.join(root, 'BuildAndTest.bat')));

  const again = run(INSTALL, [], opts);
  assert.equal(again.status, 0, again.stderr);
  assert.match(again.stdout, /이미 설치돼 있습니다/);

  const md = path.join(root, 'CLAUDE.md');
  fs.writeFileSync(md, read(md).replace(/- 작업 중 발견한[^\n]*\n/, ''));
  const up = run(INSTALL, ['--update'], opts);
  assert.equal(up.status, 0, up.stderr);
  assert.match(up.stdout, /최신 내용으로 바꿨습니다/);
  assert.match(read(md), /- 작업 중 발견한/);
});

test('npx 설치기 --no-setup 은 프로젝트를 건드리지 않는다', () => {
  const home = tmp();
  const root = makeProject(tmp(), 'MyGame');
  const r = run(INSTALL, ['--no-setup'], { cwd: root, env: { ...process.env, HOME: home, USERPROFILE: home } });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(!fs.existsSync(path.join(root, 'BuildAndTest.bat')));
});
