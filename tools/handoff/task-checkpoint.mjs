#!/usr/bin/env node
// Portable, dependency-free checkpoint tool. No AI/chat logs or deployment access.
import { execFileSync } from 'node:child_process';
import { lstatSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ID = /^PF-[A-Z0-9]+(?:-[A-Z0-9]+)*$/;
const SHA = /^[0-9a-f]{40}$/;
const STATUSES = new Set(['TODO', 'IN_PROGRESS', 'BLOCKED', 'VERIFY', 'DONE', 'CANCELLED']);
const FIELDS = ['Status', 'Updated', 'Branch', 'Source commit', 'PR', 'Goal',
  'Completed', 'Remaining', 'Changed files', 'Tests', 'Staging', 'Production',
  'Blockers', 'Dependencies', 'Next action'];
const TASK_BRANCH = /^(?:task|agent|ai|feat|fix|docs|chore|refactor|test)\/[A-Za-z0-9][A-Za-z0-9._/-]*$/;
const SOURCE_PATHS = ['app/', 'services/', 'assets/', 'masterplan/', '.gitattributes'];
const ORIGINS = new Set([
  'https://github.com/phongtran278/PlotFlow.git',
  'https://github.com/phongtran278/PlotFlow',
  'git@github.com:phongtran278/PlotFlow.git',
  'git@github.com:phongtran278/PlotFlow',
  'ssh://git@github.com/phongtran278/PlotFlow.git',
  'ssh://git@github.com/phongtran278/PlotFlow',
]);

function fail(message) { throw new Error(message); }
function git(cwd, args) {
  try {
    return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 16 * 1024 * 1024 });
  } catch {
    // Do not echo remote URLs, raw logs, or credentials in the checkpoint output.
    fail('Git command failed: git ' + args[0] + '. Inspect locally; do not publish raw logs.');
  }
}
function lines(value) { return value.trim().split(/\r?\n/).filter(Boolean); }
function paths(value) { return value.split('\0').filter(Boolean); }
function recordPath(id) {
  if (!ID.test(id)) fail('Expected a task ID such as PF-CMS-06B.');
  return 'context/tasks/' + id + '.md';
}

export function validateRecord(text, id) {
  if (!ID.test(id) || !text.startsWith('# ' + id + ' — ')) fail('Task heading must begin with # ' + id + ' — .');
  const values = {};
  for (const field of FIELDS) {
    const prefix = '- ' + field + ': ';
    const matching = text.split(/\r?\n/).filter(line => line.startsWith(prefix));
    if (matching.length !== 1 || !matching[0].slice(prefix.length).trim()) fail(id + ': missing, empty or duplicate field: ' + field);
    values[field] = matching[0].slice(prefix.length).trim();
  }
  if (!STATUSES.has(values.Status)) fail(id + ': invalid Status.');
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?(?:Z|[+-]\d{2}:\d{2})$/.test(values.Updated) ||
      !Number.isFinite(Date.parse(values.Updated))) fail(id + ': Updated must be an ISO datetime with timezone.');
  if (!SHA.test(values['Source commit'])) fail(id + ': Source commit must be a full Git SHA.');
  if (!/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(values.Branch)) fail(id + ': invalid Branch.');
  return values;
}

function refresh(text, fields) {
  for (const [field, value] of Object.entries(fields)) {
    const prefix = '- ' + field + ': ';
    const matching = text.split(/\r?\n/).filter(line => line.startsWith(prefix));
    if (matching.length !== 1) fail('Expected one ' + field + ' line.');
    text = text.split(/\r?\n/).map(line => line.startsWith(prefix) ? prefix + value : line).join('\n');
  }
  return text;
}

export function saveCheckpoint(cwd, id, mode) {
  if (!['--push', '--local'].includes(mode)) fail('Use save <ID> --push (publish) or --local (commit only).');
  const root = git(cwd, ['rev-parse', '--show-toplevel']).trim();
  const path = recordPath(id);
  const branch = git(root, ['branch', '--show-current']).trim();
  if (!TASK_BRANCH.test(branch)) fail('Use an approved task/feature/docs branch; never main, staging, release, or detached HEAD.');
  if (mode === '--push') {
    const fetchUrls = lines(git(root, ['remote', 'get-url', '--all', 'origin']));
    const pushUrls = lines(git(root, ['remote', 'get-url', '--push', '--all', 'origin']));
    if (fetchUrls.length !== 1 || pushUrls.length !== 1 || !ORIGINS.has(fetchUrls[0]) || !ORIGINS.has(pushUrls[0])) {
      fail('Origin must point only to phongtran278/PlotFlow on GitHub.');
    }
  }
  if (git(root, ['diff', '--cached', '--name-only', '-z'])) fail('Index is not clean. Review/commit staged changes separately first.');
  if (git(root, ['status', '--porcelain=v1', '--untracked-files=all', '--', '.', ':(exclude)' + path])) {
    fail('Other worktree changes exist. Review and save authorized code separately; do not lose or auto-commit them.');
  }
  const file = resolve(root, path);
  if (!lstatSync(file).isFile()) fail('Task file must be a regular file.');
  const source = git(root, ['rev-parse', 'HEAD']).trim();
  const text = refresh(readFileSync(file, 'utf8'), { Updated: new Date().toISOString(), Branch: branch, 'Source commit': source });
  validateRecord(text, id);
  writeFileSync(file, text, 'utf8');
  git(root, ['add', '--', path]);
  git(root, ['commit', '-m', 'docs(handoff): checkpoint ' + id, '--', path]);
  const commit = git(root, ['rev-parse', 'HEAD']).trim();
  console.log('Checkpoint committed locally: ' + commit);
  if (mode === '--push') {
    try {
      // Git rejects non-fast-forward updates. No force, merge, or deployment ref.
      git(root, ['push', '--no-follow-tags', '--recurse-submodules=no', 'origin', 'HEAD:refs/heads/' + branch]);
      const remote = git(root, ['ls-remote', '--exit-code', 'origin', 'refs/heads/' + branch]).trim().split(/\s+/)[0];
      if (remote !== commit) fail('Remote HEAD differs from saved checkpoint; recheck before retrying.');
    } catch {
      fail('Remote checkpoint not verified; local commit ' + commit + ' remains. Inspect GitHub/remote before retrying; never force-push.');
    }
    console.log('Checkpoint verified on GitHub branch: ' + branch);
  } else console.log('Local only; not available to another remote AI until pushed.');
  return commit;
}

export function checkPr(cwd, base, head, headBranch) {
  if (!SHA.test(base) || !SHA.test(head) || !headBranch) fail('Expected base/head full commit SHAs and head branch.');
  const mergeBase = git(cwd, ['merge-base', base, head]).trim();
  const changed = paths(git(cwd, ['diff', '--name-only', '-z', '--no-renames', mergeBase, head]));
  const sourceChanged = changed.some(path => SOURCE_PATHS.some(prefix => prefix.endsWith('/') ? path.startsWith(prefix) : path === prefix));
  const records = changed.filter(path => /^context\/tasks\/PF-[A-Z0-9]+(?:-[A-Z0-9]+)*\.md$/.test(path));
  let coversSource = false;
  for (const path of records) {
    const id = path.slice('context/tasks/'.length, -3);
    const text = git(cwd, ['show', head + ':' + path]);
    const values = validateRecord(text, id);
    if (!sourceChanged || values.Branch !== headBranch) continue;
    const source = values['Source commit'];
    try {
      if (git(cwd, ['merge-base', source, head]).trim() !== source) continue;
      const diff = git(cwd, ['diff', '--name-only', '-z', source, head, '--', ...SOURCE_PATHS]);
      if (!diff) coversSource = true;
    } catch { /* A snapshot of a different ref cannot cover this PR. */ }
  }
  if (sourceChanged && !coversSource) fail('Source changed without a current task checkpoint. Update a task record, commit the source first, then run save <ID> --push.');
  console.log('Task checkpoint check passed (' + records.length + ' changed record(s); source changed: ' + sourceChanged + ').');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [command, ...args] = process.argv.slice(2);
    if (command === 'save' && args.length === 2) saveCheckpoint(process.cwd(), ...args);
    else if (command === 'check-pr' && args.length === 3) checkPr(process.cwd(), ...args);
    else fail('Usage: node tools/handoff/task-checkpoint.mjs save <ID> --push|--local OR check-pr <base-sha> <head-sha> <head-branch>');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
