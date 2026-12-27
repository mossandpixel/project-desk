// All data here is invented.
import { assert, test } from 'orca/testing';
import { mkdtemp, mkdir, writeFile, symlink, utimes, rm, readdir, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { conclusionLines, judgeConclusion, readVerdict, planOverride, planStatus, taskStatus, taskConfig, safeFolder, safePattern, scanProject, readTaskFile } from './tasks.mjs';
import { buildProjects } from './data.mjs';

const DAY = 86400000;
const NOW = new Date(2026, 11, 27, 12, 0).getTime();

// ---------- rule 3: reading conclusions ----------

test('a pass, a fail and plain rework wording', () => {
  assert.equal(judgeConclusion('通过。'), 'pass');
  assert.equal(judgeConclusion('**通过**（用户已确认）'), 'pass');
  assert.equal(judgeConclusion('不通过，需返工一轮。'), 'rework');
  assert.equal(judgeConclusion('未通过：两处要改'), 'rework');
  assert.equal(judgeConclusion('第 1 轮核对通过，但用户看成品后要求返工'), 'rework');
  assert.equal(judgeConclusion('Passed.'), 'pass');
  assert.equal(judgeConclusion('Failed: the export is empty'), 'rework');
});

test('negated rework is not rework', () => {
  assert.equal(judgeConclusion('按方案验收通过，无需返工。'), 'pass');
  assert.equal(judgeConclusion('通过，不用返工'), 'pass');
  assert.equal(judgeConclusion('通过，不需要返工'), 'pass');
  assert.equal(judgeConclusion('Approved, no rework needed'), 'pass');
  assert.equal(judgeConclusion('没做完，不是验收不通过，是中途停了'), 'unclear');
});

test('past rework is history: the conclusion still passes', () => {
  for (const text of ['通过（2026-11-02，返工 1 轮后）', '经返工后通过', '第 2 轮返工后通过', '返工两轮之后通过', '通过，之前返工过一次', 'Passed after 1 rework round', 'Approved after rework'])
    assert.equal(judgeConclusion(text), 'pass', text);
});

test('rework asked for now is never read as a pass', () => {
  assert.equal(judgeConclusion('第 1 轮通过，第 2 轮需返工'), 'rework');
  assert.equal(judgeConclusion('通过一部分，其余返工'), 'rework');
  assert.equal(judgeConclusion('不通过，需返工一轮后再验收'), 'rework');
  assert.equal(judgeConclusion('返工后再提交验收'), 'rework');
  assert.equal(judgeConclusion('Needs rework after the review'), 'rework');
  // A pass written after a rework that is not marked as past: unclear, not a guess either way.
  assert.equal(judgeConclusion('第 1 轮返工，第 2 轮通过'), 'unclear');
  assert.equal(judgeConclusion('第 1 轮不通过，返工后通过'), 'unclear');
  assert.equal(judgeConclusion('通过一部分'), 'unclear');
  // A pass of something else does not soften a fail.
  assert.equal(judgeConclusion('不通过。脚本检查全部通过，但第 2 条没有做到'), 'rework');
  assert.equal(judgeConclusion('Failed. The unit tests passed, but the export is empty'), 'rework');
});

test('partial, conditional, waiting or stopped wording is never guessed', () => {
  for (const text of ['部分通过。三条里有一条没做', '基本通过，两处小问题下一轮改', '有条件通过：后台一条待补测', '通过（等用户确认）',
    '代码通过，上线后再核对', '本任务由新任务撤换，不返工，到此关闭', '不通过。这条路停掉', 'Partially passed', 'Approved, pending sign-off'])
    assert.equal(judgeConclusion(text), 'unclear', text);
  assert.equal(judgeConclusion('功能没问题，但另开一个任务'), 'unclear');
});

test('the last conclusion counts, unless a final verdict is marked', () => {
  const rounds = ['# 验收', '- 结论：**不通过**，两处要改', '', '## 第 2 轮', '结论：通过。'].join('\n');
  assert.equal(readVerdict(rounds).verdict, 'pass');
  assert.equal(readVerdict(rounds).line, 5);
  assert.equal(readVerdict(rounds).count, 2);
  const finalFirst = ['- 最终结论：**通过**（第 2 轮复验）', '- 第 1 轮结论：部分通过', '', '## 第 2 轮', '结论：部分通过'].join('\n');
  assert.equal(readVerdict(finalFirst).verdict, 'pass');
  assert.equal(readVerdict(finalFirst).line, 1);
  const reopened = ['结论：通过', '', '## 用户看成品后', '结论更新：不通过，返工'].join('\n');
  assert.equal(readVerdict(reopened).verdict, 'rework');
});

test('table rows, quotes of other tasks and code blocks are not conclusions', () => {
  const text = ['| 前提 | ✅ | 另一个任务的结论为「通过」 |', '```', '结论：通过', '```', '另一个评估的结论里写过：要从真实入口进入', '## 逐条结论', '- 结论：部分通过'].join('\n');
  assert.deepEqual(conclusionLines(text).map(l => l.line), [7]);
  assert.equal(readVerdict(text).verdict, 'unclear');
  assert.equal(readVerdict('# 验收\n没有结论行'), null);
});

test('a plan may state its own status; only unambiguous values count', () => {
  assert.equal(planOverride('---\nstatus: in progress\n---\n# Plan'), 'working');
  assert.equal(planOverride('---\n状态: 搁置\n---'), 'stale');
  assert.equal(planOverride('# 方案：示例\n\n- 状态：已结束（2026-11-02）。第 1 轮验收不通过，改走别的路'), 'ended');
  assert.equal(planOverride('# 方案\n- **状态**：已取代（被另一个任务替换）'), 'ended');
  assert.equal(planOverride('# Plan\n- Status: done'), 'ended');
  // Approved is not "in progress", and waiting or prose changes nothing.
  assert.equal(planOverride('# 方案\n- 状态：已批准（2026-12-01）'), null);
  assert.equal(planStatus('# 方案\n- 状态：已批准（2026-12-01）').note, '已批准（2026-12-01）');
  assert.equal(planOverride('# 方案\n- 状态：完成待验收'), null);
  assert.equal(planOverride('# 方案\n- 状态：第 1–3 轮已执行，第 4 轮已批准'), null);
  assert.equal(planOverride('---\nstatus: waiting for the owner\n---'), null);
  assert.equal(planOverride('# 方案\n' + 'x\n'.repeat(20) + '- 状态：已结束'), null);
});

test('status: an ended plan wins; an approved plan alone stays "has plan" and says why', () => {
  const ended = taskStatus({ files: [f('plan', '01-plan.md', 30), f('review', '03-review.md', 30)], end: NOW - 30 * DAY, verdict: { verdict: 'rework', line: 5, text: '不通过' }, override: 'ended', planNote: '已结束（2026-11-22）', now: NOW });
  assert.equal(ended.status, 'ended');
  assert.equal(ended.basis.value, '已结束（2026-11-22）');
  const approved = taskStatus({ files: [f('plan', '01-plan.md', 1)], end: NOW - DAY, planNote: '已批准', now: NOW });
  assert.deepEqual([approved.status, approved.basis.note], ['planned', '已批准']);
});

const f = (kind, name, daysAgo) => ({ kind, name, mtime: NOW - daysAgo * DAY });

test('status: report newer than the review is waiting for review', () => {
  const r = taskStatus({ files: [f('plan', '01-plan.md', 5), f('review', '03-review.md', 3), f('report', '02-report-2.md', 1)], end: NOW - DAY, verdict: { verdict: 'rework', line: 4, text: '不通过' }, now: NOW });
  assert.equal(r.status, 'review');
  assert.equal(r.basis.code, 'reportNewer');
  assert.equal(r.basis.report, '02-report-2.md');
});

test('status: a plan alone is "has plan", not "in progress"', () => {
  assert.equal(taskStatus({ files: [f('plan', '01-plan.md', 1)], end: NOW - DAY, now: NOW }).status, 'planned');
  const working = taskStatus({ files: [f('plan', '01-plan.md', 3)], newestOther: NOW - DAY, end: NOW - DAY, now: NOW });
  assert.equal(working.status, 'working');
  assert.equal(working.basis.code, 'filesAfterPlan');
});

test('status: unclear and missing conclusions show as "has review"', () => {
  assert.equal(taskStatus({ files: [f('review', '03-review.md', 1)], end: NOW - DAY, verdict: { verdict: 'unclear', line: 2, text: '部分通过' }, now: NOW }).status, 'reviewed');
  assert.equal(taskStatus({ files: [f('review', '03-review.md', 1)], end: NOW - DAY, verdict: null, now: NOW }).basis.code, 'noVerdict');
  assert.equal(taskStatus({ files: [f('review', '03-review.md', 1)], end: NOW - DAY, verdict: { verdict: 'pass', line: 2, text: '通过' }, now: NOW }).status, 'ended');
});

test('status: stalled is inferred from idle days and says so', () => {
  const r = taskStatus({ files: [f('plan', '01-plan.md', 12), f('report', '02-report.md', 9)], end: NOW - 9 * DAY, now: NOW, staleDays: 7 });
  assert.equal(r.status, 'stale');
  assert.deepEqual(r.basis.stale, { days: 9, prev: 'review' });
  // Done and unclear tasks are never relabelled as stalled.
  assert.equal(taskStatus({ files: [f('review', '03-review.md', 30)], end: NOW - 30 * DAY, verdict: { verdict: 'pass', line: 1, text: '通过' }, now: NOW }).status, 'ended');
  assert.equal(taskStatus({ files: [f('review', '03-review.md', 30)], end: NOW - 30 * DAY, verdict: { verdict: 'unclear', line: 1, text: '部分通过' }, now: NOW }).status, 'reviewed');
});

// ---------- rule 4: only the configured folders ----------

test('settings: absolute paths, ~, .. and folder patterns are refused', () => {
  for (const bad of ['/etc', 'C:\\work', '~/notes', '../sibling', 'a/../../b', '..', '', '.']) assert.equal(safeFolder(bad), null, bad);
  assert.equal(safeFolder('knowledge-base/tasks/'), 'knowledge-base/tasks');
  assert.equal(safeFolder('./tasks'), 'tasks');
  for (const bad of ['../x.md', 'a/b.md', 'a\\b.md', '']) assert.equal(safePattern(bad), null, bad);
  assert.deepEqual(taskConfig({ taskFolders: '/abs, ../up, tasks, ~/x' }).folders, ['tasks']);
});

async function fixture() {
  const base = await mkdtemp(join(tmpdir(), 'pt-tasks-'));
  const project = join(base, 'demo-project'), outside = join(base, 'outside');
  await mkdir(join(project, 'tasks'), { recursive: true });
  await mkdir(outside, { recursive: true });
  await writeFile(join(outside, 'secret.md'), '结论：通过\nsecret-marker');
  await mkdir(join(outside, '2026-12-01-leaked'), { recursive: true });
  await writeFile(join(outside, '2026-12-01-leaked', '01-plan.md'), 'secret-marker');
  const task = async (name, files) => {
    const dir = join(project, 'tasks', name);
    await mkdir(dir, { recursive: true });
    for (const [file, text, daysAgo] of files) {
      await writeFile(join(dir, file), text);
      const t = (NOW - daysAgo * DAY) / 1000;
      await utimes(join(dir, file), t, t);
    }
    return dir;
  };
  await task('2026-12-20-alpha', [['01-plan.md', '# Plan', 7], ['02-report.md', '# Report', 6], ['03-review.md', '- 结论：不通过\n\n## 第 2 轮\n结论：通过', 5]]);
  await task('2026-12-22-beta', [['01-plan.md', '# Plan', 3], ['03-review.md', '结论：不通过，返工', 2], ['02-report-2.md', '# Round 2', 1]]);
  await task('2026-12-25-gamma', [['01-plan.md', '# Plan', 1]]);
  const linked = await task('2026-12-26-delta', [['01-plan.md', '# Plan', 1]]);
  await symlink(join(outside, 'secret.md'), join(linked, '03-review.md'));
  await symlink(join(outside, '2026-12-01-leaked'), join(project, 'tasks', '2026-12-01-leaked'));
  await symlink(outside, join(project, 'docs-link'));
  return { base, project, outside };
}

test('scanning reads only real folders inside the project and never follows links out', async () => {
  const { base, project } = await fixture();
  try {
    const cfg = taskConfig({ taskFolders: 'tasks, docs-link, ../outside, ' + join(base, 'outside') });
    const { folders, tasks } = await scanProject(project, cfg, NOW);
    assert.deepEqual(folders, ['tasks']);
    const by = Object.fromEntries(tasks.map(t => [t.dir, t]));
    assert.deepEqual(Object.keys(by).sort(), ['2026-12-20-alpha', '2026-12-22-beta', '2026-12-25-gamma', '2026-12-26-delta']);
    assert.equal(by['2026-12-20-alpha'].status, 'ended');
    assert.equal(by['2026-12-22-beta'].status, 'review');
    assert.equal(by['2026-12-25-gamma'].status, 'planned');
    // The linked review file is skipped: delta is just "has plan", and nothing from outside is read.
    assert.equal(by['2026-12-26-delta'].status, 'planned');
    assert.deepEqual(by['2026-12-26-delta'].files.map(x => x.name), ['01-plan.md']);
    assert.equal(by['2026-12-20-alpha'].start, new Date(2026, 11, 20).getTime());
    assert.ok(!JSON.stringify(tasks).includes('secret-marker'));
  } finally { await rm(base, { recursive: true, force: true }); }
});

test('the preview reads listed files only, and nothing through links', async () => {
  const { base, project } = await fixture();
  try {
    const cfg = taskConfig({});
    const ok = await readTaskFile(project, cfg, 'tasks/2026-12-20-alpha', '03-review.md');
    assert.equal(ok.ok, true);
    assert.ok(ok.content.includes('第 2 轮'));
    for (const [key, file] of [['tasks/2026-12-26-delta', '03-review.md'], ['tasks/2026-12-01-leaked', '01-plan.md'], ['tasks/../outside', 'secret.md'],
      ['tasks/2026-12-20-alpha', '../../../outside/secret.md'], ['tasks/2026-12-20-alpha', 'notes.txt'], ['elsewhere/2026-12-20-alpha', '01-plan.md'], ['tasks/2026-12-20-alpha', '0*.md']]) {
      const r = await readTaskFile(project, cfg, key, file);
      assert.equal(r.ok, false, `${key} ${file}`);
    }
  } finally { await rm(base, { recursive: true, force: true }); }
});

test('scanning never writes: the project folder is byte-for-byte the same', async () => {
  const { base, project } = await fixture();
  try {
    const snapshot = async dir => JSON.stringify(await Promise.all((await readdir(dir, { recursive: true })).sort().map(async p => [p, await readFile(join(dir, p)).then(String, () => 'dir')])));
    const before = await snapshot(join(project, 'tasks'));
    await scanProject(project, taskConfig({}), NOW);
    await readTaskFile(project, taskConfig({}), 'tasks/2026-12-20-alpha', '01-plan.md');
    assert.equal(await snapshot(join(project, 'tasks')), before);
  } finally { await rm(base, { recursive: true, force: true }); }
});

// ---------- rule 6: one number per thing ----------

test('a task project lists tasks, counts its waiting agents once, and hides done tasks by default', () => {
  const projects = [{ id: 'p1', name: 'Demo', path: '/w/demo' }, { id: 'p2', name: 'Plain', path: '/w/plain' }];
  const ws = (id, pid, state, unread = false) => ({ id, kind: 'worktree', name: id, projectId: pid, hostId: 'local', path: `/w/${id}`, status: { state, unread, terminalCount: 1, lastActivityAt: NOW - 3600000 } });
  const workspaces = [ws('w-a', 'p1', 'permission'), ws('w-b', 'p1', 'working'), ws('w-c', 'p2', 'working'), ws('w-d', 'p2', 'done', true)];
  const t = (key, status, daysAgo) => ({ key: `tasks/${key}`, name: key, dir: key, status, basis: {}, idleDays: daysAgo, start: NOW - (daysAgo + 2) * DAY, end: NOW - daysAgo * DAY, files: [] });
  const tasksByProject = { p1: { folders: ['tasks'], tasks: [t('a', 'working', 0), t('b', 'review', 1), t('c', 'ended', 2), t('d', 'stale', 9), t('old', 'planned', 40)] } };
  const r = buildProjects({ projects, workspaces, now: NOW, tasksByProject });
  const demo = r.projects.find(p => p.id === 'p1');
  assert.equal(demo.taskMode, true);
  assert.deepEqual(demo.tasks, []);
  assert.deepEqual(demo.folderTasks.map(x => x.key), ['tasks/a', 'tasks/b', 'tasks/d']);
  assert.equal(demo.endedInRange, 1);
  assert.equal(demo.earlier, 1);
  assert.deepEqual(demo.agentsYou.map(x => x.id), ['w-a']);
  // you: one waiting agent; working: Plain's workspace + Demo's task (not Demo's workspace); done: Plain's finished row + Demo's review task.
  assert.deepEqual(r.counts, { you: 1, working: 2, done: 2, idle: 0 });
  const shown = buildProjects({ projects, workspaces, now: NOW, tasksByProject, showEnded: true });
  assert.ok(shown.projects.find(p => p.id === 'p1').folderTasks.some(x => x.key === 'tasks/c'));
  const off = buildProjects({ projects, workspaces, now: NOW });
  assert.equal(off.taskMode, false);
  assert.deepEqual(off.counts, { you: 1, working: 2, done: 1, idle: 0 });
});

test('an idle workspace shows its own last activity, not a newer session from elsewhere', () => {
  const workspaces = [{ id: 'w1', kind: 'folder', name: 'Folder', projectId: 'p1', hostId: 'local', path: '/w/folder', status: { state: 'inactive', unread: false, terminalCount: 0, lastActivityAt: NOW - 5 * DAY } }];
  const sessionsByWs = { w1: [{ title: 'Elsewhere', agent: 'claude', createdAt: NOW - 6 * DAY, updatedAt: NOW - 60000 }] };
  const r = buildProjects({ projects: [{ id: 'p1', name: 'P' }], workspaces, sessionsByWs, now: NOW });
  assert.equal(r.projects[0].tasks[0].lastActivityAt, NOW - 5 * DAY);
});

test('a task marked done leaves the list and the count, and comes back after a new change', () => {
  const projects = [{ id: 'p1', name: 'Demo', path: '/w/demo' }];
  const t = (key, status) => ({ key: `tasks/${key}`, name: key, dir: key, status, basis: {}, idleDays: 0, start: NOW - 2 * DAY, end: NOW - DAY, files: [] });
  const tasks = () => ({ p1: { folders: ['tasks'], tasks: [t('a', 'review'), t('b', 'review'), t('c', 'working')] } });
  const marks = { 'task:p1:tasks/a': NOW - 3600000 };
  const r = buildProjects({ projects, workspaces: [], now: NOW, tasksByProject: tasks(), marks });
  assert.deepEqual(r.projects[0].folderTasks.map(x => x.key), ['tasks/c', 'tasks/b']);
  assert.equal(r.counts.done, 1);
  assert.equal(r.endedCount, 1);
  const shown = buildProjects({ projects, workspaces: [], now: NOW, tasksByProject: tasks(), marks, showEnded: true });
  const a = shown.projects[0].folderTasks.find(x => x.key === 'tasks/a');
  assert.deepEqual([a.status, a.marked, a.basis.code, a.basis.prev], ['ended', true, 'marked', 'review']);
  assert.equal(shown.counts.done, 1);
  // A file changed after the mark: back to its own status, and the old mark is dropped.
  const back = buildProjects({ projects, workspaces: [], now: NOW, tasksByProject: tasks(), marks: { 'task:p1:tasks/a': NOW - 2 * DAY } });
  assert.ok(back.projects[0].folderTasks.some(x => x.key === 'tasks/a' && x.status === 'review' && !x.marked));
  assert.equal(back.counts.done, 2);
  assert.deepEqual(back.expiredMarks, ['task:p1:tasks/a']);
});
