// End to end: the hook as Claude Code runs it, in a stamped host layout (.squad/checks, .squad/state).
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, cpSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { spawnSync, execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const CHECKS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let host, squad, stateFile;

const STATE = `build:               demo
mode:                greenfield
started:             2026-11-25T22:00
stage-1.5-figure-check: pending
stage-2-designer:    pending
stage-3-engineer:    running
standing:            none
waived:              none
escalations:         none
`;

before(() => {
  host = mkdtempSync(path.join(tmpdir(), 'squad-host-'));
  squad = path.join(host, '.squad');
  mkdirSync(path.join(squad, 'state'), { recursive: true });
  mkdirSync(path.join(squad, 'builds', 'demo'), { recursive: true });
  cpSync(CHECKS, path.join(squad, 'checks'), { recursive: true });
  stateFile = path.join(squad, 'state', 'demo.md');
  writeFileSync(stateFile, STATE);
  writeFileSync(path.join(squad, 'state', 'tasks.md'), 'template, never linted as live state\n');
  writeFileSync(path.join(squad, 'builds', 'demo', 'copy.md'), 'no marks\n');
  execFileSync('git', ['init', '-q', '-b', 'feature'], { cwd: host });
});

function hook(call) {
  const r = spawnSync('node', [path.join(squad, 'checks', 'hook.mjs')], { input: JSON.stringify({ cwd: host, ...call }), encoding: 'utf8' });
  return { code: r.status, err: r.stderr };
}

test('an unrelated tool call passes', () => {
  assert.equal(hook({ tool_name: 'Read', tool_input: { file_path: stateFile } }).code, 0);
  assert.equal(hook({ tool_name: 'Bash', tool_input: { command: 'ls' } }).code, 0);
});

test('an Edit that breaks the state file is blocked with exit 2', () => {
  const r = hook({ tool_name: 'Edit', tool_input: { file_path: stateFile, old_string: 'stage-2-designer:    pending', new_string: 'stage-2-designer: done' } });
  assert.equal(r.code, 2);
  assert.match(r.err, /\[state-lint\]/);
});

test('starting the Designer before the figure check is blocked', () => {
  const r = hook({ tool_name: 'Edit', tool_input: { file_path: stateFile, old_string: 'stage-2-designer:    pending', new_string: 'stage-2-designer: running' } });
  assert.equal(r.code, 2);
  assert.match(r.err, /\[figure-gate\]/);
});

test('editing tasks.md is never linted', () => {
  const r = hook({ tool_name: 'Write', tool_input: { file_path: path.join(squad, 'state', 'tasks.md'), content: 'anything: at all\n' } });
  assert.equal(r.code, 0);
});

test('an agent Write that adds a waiver is blocked', () => {
  const r = hook({ tool_name: 'Write', tool_input: { file_path: stateFile, content: STATE.replace('waived:              none', 'waived: figure-gate because') } });
  assert.equal(r.code, 2);
  assert.match(r.err, /\[waiver-guard\]/);
});

test('a commit under the running Engineer is blocked unless the Engineer declares it', () => {
  assert.equal(hook({ tool_name: 'Bash', tool_input: { command: 'git add a.ts && git commit -m "checkpoint"' } }).code, 2);
  assert.equal(hook({ tool_name: 'Bash', tool_input: { command: 'git add a.ts && SQUAD_STAGE=stage-3-engineer git commit -m "x"' } }).code, 0);
});

test('a waiver Joel wrote lifts its check', () => {
  writeFileSync(stateFile, STATE.replace('waived:              none', 'waived: figure-gate the deck regex misreads a table'));
  const r = hook({ tool_name: 'Edit', tool_input: { file_path: stateFile, old_string: 'stage-2-designer:    pending', new_string: 'stage-2-designer: running' } });
  assert.equal(r.code, 0, r.err);
  writeFileSync(stateFile, STATE);
});

// Preflight's liveness probe (agents/preflight.md, *Prove the checks are live*). Preflight runs
// exactly this command and counts the refusal as the pass, so the lint must always refuse it.
test('the Preflight liveness probe is refused', () => {
  const r = hook({ tool_name: 'Bash', tool_input: { command: 'test -f .squad/state/demo.md > /dev/null' } });
  assert.equal(r.code, 2);
  assert.match(r.err, /\[state-lint\]/);
});

// Stage 0: the kickoff interview's gate, end to end, in its own build.
test('Preflight cannot start in a host until the intake is finished', () => {
  const kick = path.join(squad, 'state', 'kick.md');
  mkdirSync(path.join(squad, 'builds', 'kick'), { recursive: true });
  const state = 'build: kick\nmode: greenfield\nformat: —\nstage-0-intake: running\nstage-0.5-preflight: pending\nwaived: none\n';
  writeFileSync(kick, state);
  const done = { tool_name: 'Edit', tool_input: { file_path: kick, old_string: 'stage-0-intake: running', new_string: 'stage-0-intake: done (/builds/kick/intake.md, 28 asked, 0 read, 0 drafted)' } };
  let r = hook(done);
  assert.equal(r.code, 2);
  assert.match(r.err, /\[intake-gate\] stage-0-intake cannot be done: intake.md is missing/);
  writeFileSync(path.join(squad, 'builds', 'kick', 'intake.md'), readFileSync(path.join(CHECKS, '..', 'builds', '_template', 'intake.md'), 'utf8'));
  r = hook({ tool_name: 'Edit', tool_input: { file_path: kick, old_string: 'stage-0.5-preflight: pending', new_string: 'stage-0.5-preflight: running' } });
  assert.equal(r.code, 2);
  assert.match(r.err, /\[intake-gate\] stage-0.5-preflight cannot start: .*P1 is not answered/s);
  assert.match(r.err, /stage-0-intake is "running", not done/);
  rmSync(kick);
});

// recipe-gate end to end: QA cannot finish until the verify skill it names is committed in the host.
test('QA cannot be done until its verify recipe is committed', () => {
  const qa = path.join(squad, 'state', 'qa.md');
  const dir = path.join(squad, 'builds', 'qa');
  const rel = 'app/.claude/skills/verify/SKILL.md';
  const git = (...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd: host });
  mkdirSync(path.join(dir, 'contract'), { recursive: true });
  mkdirSync(path.join(host, path.dirname(rel)), { recursive: true });
  writeFileSync(path.join(dir, 'contract', 'platform.md'), 'BUILD-AND-SERVE:  npm run build && npm start\n');
  writeFileSync(path.join(dir, 'test-results.md'), 'VERIFY RECIPE: \nRECIPE RUN COLD: \n');
  writeFileSync(qa, 'build: qa\nstage-4-qa: running\nwaived: none\n');
  const done = () => hook({ tool_name: 'Edit', tool_input: { file_path: qa, old_string: 'stage-4-qa: running', new_string: 'stage-4-qa: done (/builds/qa/test-results.md)' } });

  let r = done();
  assert.equal(r.code, 2);
  assert.match(r.err, /\[recipe-gate\] .*no VERIFY RECIPE path/);

  writeFileSync(path.join(dir, 'test-results.md'), `VERIFY RECIPE: ${rel}\n`);
  assert.match(done().err, /does not exist/);

  const recipe = '---\nname: verify\ndescription: Check a change.\n---\nRun `npm run build && npm start`.\n';
  writeFileSync(path.join(host, rel), recipe);
  assert.match(done().err, /is not committed/);

  // An ignored file never shows in git status, so a clean status alone would let it pass.
  writeFileSync(path.join(host, '.gitignore'), '.claude/\n');
  assert.match(done().err, /is not committed/, 'ignored is not committed');
  rmSync(path.join(host, '.gitignore'));

  git('add', rel);
  assert.match(done().err, /is not committed/, 'staged is not committed');
  git('commit', '-q', '-m', 'recipe', '--', rel);
  r = done();
  assert.equal(r.code, 0, r.err);

  writeFileSync(path.join(host, rel), recipe + 'edited since\n');
  assert.match(done().err, /is not committed/);
  rmSync(qa);
});
