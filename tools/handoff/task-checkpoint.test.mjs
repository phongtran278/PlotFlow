import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { validateRecord, saveCheckpoint, checkPr } from './task-checkpoint.mjs';

const id = 'PF-TEST-01';
const record = 'context/tasks/' + id + '.md';
const run = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'plotflow-handoff-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  run(dir, 'init', '-b', 'main');
  run(dir, 'config', 'user.name', 'Test');
  run(dir, 'config', 'user.email', 'test@example.invalid');
  mkdirSync(join(dir, 'app'));
  mkdirSync(join(dir, 'context/tasks'), { recursive: true });
  writeFileSync(join(dir, 'app/example.js'), 'export const x = 1;\n');
  run(dir, 'add', '.');
  run(dir, 'commit', '-m', 'base');
  return { dir, base: run(dir, 'rev-parse', 'HEAD') };
}
function task(sha, branch = 'task/PF-TEST-01') {
  return '# ' + id + ' — Test\n\n' + Object.entries({
    Status: 'IN_PROGRESS', Updated: '2026-12-25T00:00:00Z', Branch: branch,
    'Source commit': sha, PR: 'Not opened', Goal: 'Fixture', Completed: 'Code',
    Remaining: 'QA', 'Changed files': 'app/example.js', Tests: 'Not run',
    Staging: 'Not verified', Production: 'Not verified', Blockers: 'None',
    Dependencies: 'None', 'Next action': 'Run tests',
  }).map(([k,v]) => '- ' + k + ': ' + v).join('\n') + '\n';
}
function editCode(dir) {
  writeFileSync(join(dir, 'app/example.js'), 'export const x = 2;\n');
  run(dir, 'add', 'app/example.js');
  run(dir, 'commit', '-m', 'code');
  return run(dir, 'rev-parse', 'HEAD');
}
test('validates fields, rejects missing, duplicate and invalid statuses', () => {
  const doc = task('a'.repeat(40));
  assert.equal(validateRecord(doc, id).Status, 'IN_PROGRESS');
  assert.throws(() => validateRecord(doc.replace('- Next action: Run tests\n', ''), id), /Next action/);
  assert.throws(() => validateRecord(doc + '- Goal: Duplicate\n', id), /Goal/);
  assert.throws(() => validateRecord(doc.replace('IN_PROGRESS', 'FINISHED'), id), /Status/);
});
test('source PR requires a checkpoint covering the final source revision', t => {
  const {dir, base} = fixture(t);
  run(dir, 'switch', '-c', 'task/PF-TEST-01');
  const code = editCode(dir);
  assert.throws(() => checkPr(dir, base, code, 'task/PF-TEST-01'), /without a current/);
  writeFileSync(join(dir, record), task(base));
  const saved = saveCheckpoint(dir, id, '--local');
  assert.equal(validateRecord(readFileSync(join(dir, record), 'utf8'), id)['Source commit'], code);
  checkPr(dir, base, saved, 'task/PF-TEST-01');
  assert.throws(() => checkPr(dir, base, saved, 'feat/wrong'), /without a current/);
  writeFileSync(join(dir, 'app/example.js'), 'export const x = 3;\n');
  run(dir, 'add', 'app/example.js');
  run(dir, 'commit', '-m', 'later code');
  assert.throws(() => checkPr(dir, base, run(dir, 'rev-parse', 'HEAD'), 'task/PF-TEST-01'), /without a current/);
});
test('protected and detached branches, unrelated changes, and wrong remote refuse save', t => {
  const {dir, base} = fixture(t);
  writeFileSync(join(dir, record), task(base));
  assert.throws(() => saveCheckpoint(dir, id, '--local'), /approved task/);
  run(dir, 'switch', '-c', 'task/PF-TEST-01');
  writeFileSync(join(dir, 'app/dirty.js'), 'dirty');
  assert.throws(() => saveCheckpoint(dir, id, '--local'), /Other worktree changes/);
  run(dir, 'add', 'app/dirty.js');
  assert.throws(() => saveCheckpoint(dir, id, '--local'), /Index is not clean/);
  run(dir, 'remote', 'add', 'origin', 'https://github.com/other/repo.git');
  assert.throws(() => saveCheckpoint(dir, id, '--push'), /Origin must point/);
  run(dir, 'switch', '--detach', base);
  assert.throws(() => saveCheckpoint(dir, id, '--local'), /approved task/);
});
test('docs-only PR needs no record; malformed changed record is rejected', t => {
  const {dir, base} = fixture(t);
  run(dir, 'switch', '-c', 'docs/test');
  writeFileSync(join(dir, 'README.md'), '# Test');
  run(dir, 'add', 'README.md');
  run(dir, 'commit', '-m', 'docs');
  checkPr(dir, base, run(dir, 'rev-parse', 'HEAD'), 'docs/test');
  writeFileSync(join(dir, record), '# invalid');
  run(dir, 'add', record);
  run(dir, 'commit', '-m', 'invalid');
  assert.throws(() => checkPr(dir, base, run(dir, 'rev-parse', 'HEAD'), 'docs/test'), /Task heading/);
});
