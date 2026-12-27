// All data here is invented.
import { assert, mockHost, mountWorker, test } from 'orca/testing';
import { createWorker } from './worker.mjs';

const NOW = new Date(2026, 11, 27, 14, 30).getTime();
const CAPS = ['workspace:read', 'workspace:write', 'history:read', 'agent:read', 'storage:own', 'settings:own'];

const results = {
  'project.list': { projects: [{ id: 'p1', name: 'Atlas website', kind: 'git', hostId: 'local', path: '/work/atlas' }], truncated: false },
  'workspace.list': { workspaces: [
    { id: 'w1', kind: 'worktree', name: 'Fix login', path: '/work/atlas-login', project: 'Atlas website', projectId: 'p1', branch: 'fix/login', hostId: 'local', status: { state: 'working', unread: false, terminalCount: 1, lastActivityAt: NOW - 60000 } }
  ], truncated: false },
  'agent.listSessions': { sessions: [{ sessionId: 's1', agent: 'claude', title: 'Check the form', workspaceId: 'w1', hostId: 'local', branch: 'fix/login', createdAt: NOW - 3 * 86400000, updatedAt: NOW - 60000, messageCount: 5, totalTokens: 900, running: true }], truncated: false },
  'agents.list': { agents: [{ terminalId: 't1', title: 'claude', agent: 'claude', state: 'blocked', stateStartedAt: NOW - 1000 }] },
  'workspace.open': { opened: true },
  'terminal.focus': { focused: true }
};

const fakeCli = calls => async args => {
  calls.push(args.join(' '));
  if (args[0] === 'bot' && args[1] === 'list') return { bots: [{ id: 'b1', name: 'Report writer', paused: false }] };
  if (args[0] === 'automations') return { automations: [] };
  if (args[0] === 'bot' && args[1] === 'item') return { items: [{ uid: 'u1', number: 3, title: 'Week report', status: 'needs_you', createdAt: NOW - 7200000, updatedAt: NOW - 7200000, lastActivityAt: NOW - 7200000, chat: { id: 'c1', kind: 'chat', title: 'Main' }, question: { eventId: 'e', text: 'Which metric?', gist: 'Which metric?' } }] };
  if (args[0] === 'bot' && args[1] === 'chats' && args[2] === 'open') return { opened: true };
  throw new Error('unexpected');
};

test('projects.read shapes workspaces and sessions into project cards', async () => {
  const host = mockHost({ capabilities: CAPS, results });
  const worker = await mountWorker({ default: createWorker({ now: () => NOW, cli: fakeCli([]) }) }, { host });
  const r = await worker.request('projects.read', {});
  assert.equal(r.projects.length, 1);
  assert.equal(r.projects[0].tasks[0].status, 'working');
  assert.equal(r.projects[0].tasks[0].start, NOW - 3 * 86400000);
  assert.equal(r.rangeDays, 14);
  assert.deepEqual(host.callsOf('agent.listSessions'), [{ workspaceId: 'w1', limit: 200 }]);
  // Second read reuses the cached sessions while the workspace has not moved.
  await worker.request('projects.read', {});
  assert.equal(host.callsOf('agent.listSessions').length, 1);
  assert.deepEqual(worker.refusals, []);
  await worker.deactivate();
});

test('bots.read reads through the CLI, and a failing CLI only fails the bot page', async () => {
  const calls = [];
  const host = mockHost({ capabilities: CAPS, results });
  const worker = await mountWorker({ default: createWorker({ now: () => NOW, cli: fakeCli(calls) }) }, { host });
  const r = await worker.request('bots.read', {});
  assert.equal(r.ok, true);
  assert.equal(r.totals.questions, 1);
  assert.ok(calls.includes('bot item list --bot b1 --all --limit 100'));
  await worker.deactivate();

  const broken = await mountWorker({ default: createWorker({ now: () => NOW, cli: async () => { throw Object.assign(new Error('orca command not found'), { code: 'cli_missing' }); } }) }, { host: mockHost({ capabilities: CAPS, results }) });
  const failed = await broken.request('bots.read', {});
  assert.deepEqual(failed, { ok: false, error: 'orca command not found', code: 'cli_missing' });
  const projects = await broken.request('projects.read', {});
  assert.equal(projects.projects.length, 1);
  await broken.deactivate();
});

test('handlers accept a missing or null input', async () => {
  const host = mockHost({ capabilities: CAPS, results });
  const worker = await mountWorker({ default: createWorker({ now: () => NOW, cli: fakeCli([]) }) }, { host });
  assert.equal((await worker.request('projects.read', null)).projects.length, 1);
  assert.equal((await worker.request('projects.read')).projects.length, 1);
  assert.equal((await worker.request('bots.read', null)).ok, true);
  assert.deepEqual(await worker.request('task.hide', null), { ok: false, reason: 'workspaceId is required' });
  assert.deepEqual(await worker.request('workspace.go', null), { ok: false, reason: 'workspaceId is required' });
  assert.deepEqual(await worker.request('bot.openChat', null), { opened: false, reason: 'botId is required' });
  await worker.deactivate();
});

test('mark done and restore keep the choice in plugin storage only', async () => {
  const host = mockHost({ capabilities: CAPS, results });
  const worker = await mountWorker({ default: createWorker({ now: () => NOW, cli: fakeCli([]) }) }, { host });
  await worker.request('task.markDone', { workspaceId: 'w1' });
  assert.deepEqual(host.data().storage.marked, { w1: NOW });
  const r = await worker.request('projects.read', {});
  assert.equal(r.endedCount, 1);
  assert.equal(r.projects.length, 0);
  await worker.request('task.restore', { workspaceId: 'w1' });
  assert.deepEqual(host.data().storage.marked, {});
  await worker.deactivate();
});

test('workspace.go shows the workspace and focuses a waiting agent; bot.openChat uses the item chat', async () => {
  const calls = [];
  const host = mockHost({ capabilities: CAPS, results });
  const worker = await mountWorker({ default: createWorker({ now: () => NOW, cli: fakeCli(calls) }) }, { host });
  assert.deepEqual(await worker.request('workspace.go', { workspaceId: 'w1' }), { opened: true });
  assert.deepEqual(host.callsOf('workspace.open'), [{ workspaceId: 'w1' }]);
  assert.deepEqual(host.callsOf('terminal.focus'), [{ terminalId: 't1' }]);
  assert.deepEqual(await worker.request('bot.openChat', { botId: 'b1', chatId: 'c1' }), { opened: true });
  assert.ok(calls.includes('bot chats open c1 --bot b1 --focus'));
  await worker.deactivate();
});

test('task folders are read only when the setting is on', async () => {
  const { mkdtemp, mkdir, writeFile, rm } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const base = await mkdtemp(join(tmpdir(), 'pt-worker-'));
  try {
    await mkdir(join(base, 'tasks', '2026-12-26-sample'), { recursive: true });
    await writeFile(join(base, 'tasks', '2026-12-26-sample', '01-plan.md'), '# Plan');
    await writeFile(join(base, 'tasks', '2026-12-26-sample', '02-report.md'), '# Report');
    const withPath = { ...results, 'project.list': { projects: [{ id: 'p1', name: 'Atlas website', kind: 'git', hostId: 'local', path: base }], truncated: false } };
    const off = await mountWorker({ default: createWorker({ now: () => Date.now(), cli: fakeCli([]) }) }, { host: mockHost({ capabilities: CAPS, results: withPath }) });
    const r1 = await off.request('projects.read', {});
    assert.equal(r1.taskMode, false);
    assert.deepEqual(await off.request('task.file', { projectId: 'p1', key: 'tasks/2026-12-26-sample', file: '01-plan.md' }), { ok: false, reason: 'task_folders_off' });
    await off.deactivate();
    const on = await mountWorker({ default: createWorker({ now: () => Date.now(), cli: fakeCli([]) }) }, { host: mockHost({ capabilities: CAPS, results: withPath, settings: { readTaskFolders: true } }) });
    const r2 = await on.request('projects.read', {});
    assert.equal(r2.taskMode, true);
    assert.deepEqual(r2.projects[0].folderTasks.map(t => [t.name, t.status]), [['sample', 'review']]);
    const file = await on.request('task.file', { projectId: 'p1', key: 'tasks/2026-12-26-sample', file: '02-report.md' });
    assert.equal(file.ok, true);
    assert.equal(file.content, '# Report');
    assert.equal(file.path, undefined);
    assert.deepEqual(on.refusals, []);
    await on.deactivate();
  } finally { await rm(base, { recursive: true, force: true }); }
});

test('marking a task row done is stored, survives a reload and can be undone', async () => {
  const { mkdtemp, mkdir, writeFile, rm } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const base = await mkdtemp(join(tmpdir(), 'pt-hide-'));
  try {
    for (const name of ['2026-12-26-one', '2026-12-26-two']) {
      await mkdir(join(base, 'tasks', name), { recursive: true });
      await writeFile(join(base, 'tasks', name, '02-report.md'), '# Report');
    }
    const withPath = { ...results, 'project.list': { projects: [{ id: 'p1', name: 'Atlas website', kind: 'git', hostId: 'local', path: base }], truncated: false } };
    const host = mockHost({ capabilities: CAPS, results: withPath, settings: { readTaskFolders: true } });
    const first = await mountWorker({ default: createWorker({ now: () => Date.now(), cli: fakeCli([]) }) }, { host });
    assert.equal((await first.request('projects.read', {})).counts.done, 2);
    assert.deepEqual(await first.request('task.markDone', { taskId: 'task:p1:tasks/2026-12-26-one' }), { ok: true });
    assert.deepEqual(await first.request('task.markDone', { taskId: 'not-a-task-key' }), { ok: false, reason: 'workspaceId is required' });
    await first.deactivate();
    // A fresh worker on the same storage: still marked done.
    const second = await mountWorker({ default: createWorker({ now: () => Date.now(), cli: fakeCli([]) }) }, { host });
    const r = await second.request('projects.read', {});
    assert.equal(r.counts.done, 1);
    assert.equal(r.endedCount, 1);
    assert.deepEqual(r.projects[0].folderTasks.map(t => t.name), ['two']);
    const shown = await second.request('projects.read', { showEnded: true });
    assert.deepEqual(shown.projects[0].folderTasks.filter(t => t.marked).map(t => t.name), ['one']);
    await second.request('task.restore', { taskId: 'task:p1:tasks/2026-12-26-one' });
    assert.equal((await second.request('projects.read', {})).counts.done, 2);
    assert.deepEqual(host.data().storage.marked, {});
    await second.deactivate();
  } finally { await rm(base, { recursive: true, force: true }); }
});

test('a project shown by task folder does not ask for its sessions', async () => {
  const { mkdtemp, mkdir, writeFile, rm } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const base = await mkdtemp(join(tmpdir(), 'pt-sessions-'));
  try {
    await mkdir(join(base, 'tasks', '2026-12-26-sample'), { recursive: true });
    await writeFile(join(base, 'tasks', '2026-12-26-sample', '01-plan.md'), '# Plan');
    const withPath = { ...results, 'project.list': { projects: [{ id: 'p1', name: 'Atlas website', kind: 'git', hostId: 'local', path: base }], truncated: false } };
    const off = mockHost({ capabilities: CAPS, results: withPath });
    const w1 = await mountWorker({ default: createWorker({ now: () => NOW, cli: fakeCli([]) }) }, { host: off });
    await w1.request('projects.read', {});
    assert.equal(off.callsOf('agent.listSessions').length, 1);
    await w1.deactivate();
    const on = mockHost({ capabilities: CAPS, results: withPath, settings: { readTaskFolders: true } });
    const w2 = await mountWorker({ default: createWorker({ now: () => NOW, cli: fakeCli([]) }) }, { host: on });
    const r = await w2.request('projects.read', {});
    assert.equal(r.taskMode, true);
    assert.equal(on.callsOf('agent.listSessions').length, 0);
    await w2.deactivate();
  } finally { await rm(base, { recursive: true, force: true }); }
});

test('rows hidden by an earlier version carry over as marked done', async () => {
  const host = mockHost({ capabilities: CAPS, results, storage: { hidden: { w1: NOW } } });
  const worker = await mountWorker({ default: createWorker({ now: () => NOW, cli: fakeCli([]) }) }, { host });
  const r = await worker.request('projects.read', {});
  assert.equal(r.endedCount, 1);
  assert.deepEqual(host.data().storage.marked, { w1: NOW });
  assert.equal(host.data().storage.hidden, undefined);
  await worker.deactivate();
});
