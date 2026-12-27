// All data here is invented.
import { assert, test } from 'orca/testing';
import { askOf, buildBots, buildProjects, isBotHome, startOfWeek, taskStatus, DAY } from './data.mjs';
import { cliCandidates } from './cli.mjs';
import { STRINGS, when, duration } from './i18n.mjs';

const NOW = new Date(2026, 11, 27, 14, 30).getTime(); // a Sunday
const ago = (days, hours = 0) => NOW - days * DAY - hours * 3600000;

test('maps workspace status to the four task states', () => {
  assert.equal(taskStatus({ state: 'permission' }), 'you');
  assert.equal(taskStatus({ state: 'working' }), 'working');
  assert.equal(taskStatus({ state: 'done', unread: true }), 'done');
  assert.equal(taskStatus({ state: 'done', unread: false }), 'idle');
  assert.equal(taskStatus({ state: 'inactive' }), 'idle');
  assert.equal(taskStatus(undefined), 'idle');
});

const projects = [{ id: 'p-atlas', name: 'Atlas website' }, { id: 'p-nova', name: 'Nova app' }, { id: 'p-old', name: 'Old', hidden: true }];
const workspaces = [
  { id: 'w-login', kind: 'worktree', name: 'Fix login', branch: 'fix/login', projectId: 'p-atlas', hostId: 'local', status: { state: 'permission', unread: false, terminalCount: 1, lastActivityAt: ago(0, 1) } },
  { id: 'w-home', kind: 'worktree', name: 'Home page', branch: 'feature/home', projectId: 'p-atlas', hostId: 'local', status: { state: 'inactive', unread: false, terminalCount: 0, lastActivityAt: ago(2) } },
  { id: 'w-push', kind: 'worktree', name: 'Push', branch: 'feature/push', projectId: 'p-nova', hostId: null, status: { state: 'working', unread: false, terminalCount: 1, lastActivityAt: ago(0) } },
  { id: 'w-ancient', kind: 'folder', name: 'Ancient', projectId: 'p-nova', hostId: 'local', status: { state: 'inactive', unread: false, terminalCount: 0, lastActivityAt: ago(40) } },
  { id: 'w-remote', kind: 'worktree', name: 'Remote', projectId: 'p-nova', hostId: 'ssh:box', status: { state: 'working', unread: false, terminalCount: 1, lastActivityAt: ago(0) } },
  { id: 'w-bot-home', kind: 'folder', name: 'Report writer', path: '/home/someone/.orca/bots/helper-one', projectId: null, project: 'Report writer', hostId: null, status: { state: 'working', unread: false, terminalCount: 1, lastActivityAt: ago(0) } },
  { id: 'w-hidden-project', kind: 'folder', name: 'In hidden project', projectId: 'p-old', hostId: 'local', status: { state: 'working', unread: false, terminalCount: 1, lastActivityAt: ago(0) } }
];
const sessionsByWs = {
  'w-login': [{ sessionId: 's1', agent: 'claude', title: 'Check the login form', createdAt: ago(4), updatedAt: ago(0, 1), messageCount: 10, totalTokens: 2000 },
    { sessionId: 's2', agent: 'codex', title: 'Plan the fix', createdAt: ago(5), updatedAt: ago(3), messageCount: 4, totalTokens: 500 }],
  'w-push': [{ sessionId: 's3', agent: 'claude', title: 'Wire push', createdAt: ago(20), updatedAt: ago(0), messageCount: 2, totalTokens: 100 }]
};

test('builds projects: local only, in range, start from the first session', () => {
  const r = buildProjects({ projects, workspaces, sessionsByWs, now: NOW, rangeDays: 14 });
  assert.deepEqual(r.projects.map(p => p.name), ['Atlas website', 'Nova app']);
  assert.deepEqual(r.projects[0].tasks.map(t => t.id), ['w-login', 'w-home']);
  assert.deepEqual(r.projects[1].tasks.map(t => t.id), ['w-push']);
  const login = r.projects[0].tasks[0];
  assert.equal(login.status, 'you');
  assert.equal(login.start, ago(5));
  assert.equal(login.end, NOW);
  assert.equal(login.usage, undefined); // usage is neither computed nor shown
  assert.equal(login.sessions[0].title, 'Check the login form');
  assert.equal(r.projects[0].tasks[1].start, null);
  assert.deepEqual(r.counts, { you: 1, working: 1, done: 0, idle: 1 });
});

test('bot home folders stay off the project page', () => {
  const r = buildProjects({ projects, workspaces, sessionsByWs, now: NOW });
  assert.ok(!r.projects.some(p => p.tasks.some(t => t.id === 'w-bot-home')));
  assert.ok(!r.projects.some(p => p.name === 'Report writer'));
  assert.ok(isBotHome('C:\\Users\\someone\\.orca\\bots\\helper'));
  assert.ok(!isBotHome('/home/someone/.orca/bots/helper-one/progress'));
});

test('paired hosts, marked rows and session titles follow the settings', () => {
  const paired = buildProjects({ projects, workspaces, sessionsByWs, now: NOW, showPaired: true });
  assert.ok(paired.projects[1].tasks.some(t => t.id === 'w-remote'));
  const marked = buildProjects({ projects, workspaces, sessionsByWs, now: NOW, marks: { 'w-home': ago(1) } });
  assert.equal(marked.endedCount, 1);
  assert.ok(!marked.projects[0].tasks.some(t => t.id === 'w-home'));
  const shown = buildProjects({ projects, workspaces, sessionsByWs, now: NOW, marks: { 'w-home': ago(1) }, showEnded: true });
  assert.ok(shown.projects[0].tasks.find(t => t.id === 'w-home').marked);
  // Marked before the workspace's latest activity: the mark no longer holds.
  const back = buildProjects({ projects, workspaces, sessionsByWs, now: NOW, marks: { 'w-home': ago(3) } });
  assert.ok(back.projects[0].tasks.some(t => t.id === 'w-home' && !t.marked));
  assert.deepEqual(back.expiredMarks, ['w-home']);
  const noTitles = buildProjects({ projects, workspaces, sessionsByWs, now: NOW, showTitles: false });
  assert.equal(noTitles.projects[0].tasks[0].sessions[0].title, '');
});

const item = (status, extra = {}) => ({ uid: Math.random().toString(36), number: 1, title: `${status} item`, status, createdAt: ago(3), updatedAt: ago(1), lastActivityAt: ago(1), closedAt: null, chat: { id: 'chat-1', kind: 'chat', title: 'Main' }, question: null, ...extra });

test('builds bots: groups, questions, weekly numbers and schedules', () => {
  const week = startOfWeek(NOW);
  const r = buildBots({
    now: NOW,
    bots: [{ id: 'b-writer', name: 'Report writer', paused: false }, { id: 'b-review', name: 'Reviewer', paused: false }, { id: 'b-sleep', name: 'Sleeper', paused: true }, { id: 'b-quiet', name: 'Quiet', paused: false }],
    itemsByBot: {
      'b-writer': [item('needs_you', { title: 'Week report', question: { eventId: 'e', text: 'Which metric should the report use?', gist: 'Which metric?' }, chat: { id: 'chat-q', kind: 'chat', title: 'Q' } }),
        item('in_progress', { title: 'Collect numbers' }),
        item('done', { closedAt: week + 3600000, createdAt: week - DAY + 3600000 }),
        item('done', { closedAt: week - 2 * DAY, createdAt: week - 3 * DAY }),
        item('canceled', { closedAt: ago(2) })],
      'b-review': [item('waiting', { title: 'Nightly build' })],
      'b-quiet': [item('planned', { title: 'Monday sum-up' })]
    },
    automations: [{ id: 'a1', bot: { botId: 'b-writer' }, enabled: true, nextRunAt: NOW + DAY }, { id: 'a2', bot: { botId: 'b-writer' }, enabled: false, nextRunAt: NOW + 3600000 }]
  });
  assert.deepEqual(r.bots.map(b => [b.name, b.group, b.state]), [['Report writer', 'you', 'you'], ['Reviewer', 'busy', 'waiting'], ['Quiet', 'idle', 'planned'], ['Sleeper', 'idle', 'paused']]);
  const writer = r.bots[0];
  assert.deepEqual(writer.questions, [{ title: 'Week report', text: 'Which metric should the report use?', more: 0, chatId: 'chat-q', since: ago(1) }]);
  assert.equal(writer.doing.title, 'Collect numbers');
  assert.equal(writer.weekDone, 1);
  assert.equal(writer.lastWeekDone, 1);
  assert.equal(writer.avgDays, 1);
  assert.equal(writer.canceled30, 1);
  assert.deepEqual(writer.schedules, { count: 1, nextRunAt: NOW + DAY });
  assert.equal(writer.spark.length, 7);
  assert.equal(writer.spark.reduce((a, b) => a + b, 0), 1); // the older one is 8 days back
  assert.deepEqual(r.totals, { questions: 1, youBots: 1, busy: 1, idle: 2, weekDone: 1, lastWeekDone: 1, idleBreakdown: { planned: 1, idle: 0, paused: 1 } });
});

test('finds the CLI where Orca installs it, orca-ide on Linux', () => {
  const mac = cliCandidates({ env: { PATH: '/bin' }, platform: 'darwin', home: '/home/x' });
  assert.equal(mac[0], '/Applications/Orca.app/Contents/Resources/bin/orca');
  assert.ok(cliCandidates({ env: { PATH: '/usr/bin' }, platform: 'linux', home: '/home/x' }).every(p => p.endsWith('orca-ide')));
  assert.equal(cliCandidates({ env: { ORCA_CLI_COMMAND: '/opt/orca', PATH: '' }, platform: 'darwin', home: '/h' })[0], '/opt/orca');
});

test('formats times in both languages', () => {
  assert.equal(when(STRINGS.zh, NOW - 5 * 60000, NOW), '5 分钟前');
  assert.equal(when(STRINGS.en, NOW - 3 * 3600000, NOW), '3 h ago');
  assert.equal(duration(STRINGS.zh, 2 * 3600000), '2 小时');
  assert.equal(duration(STRINGS.en, DAY), '1 day');
});

test('a bot item shows its real question first, then its message', () => {
  assert.deepEqual(askOf({ question: { decisions: [{ question: 'Which plan?' }, { question: 'When?' }], text: 'Some context. Which plan?' } }), { question: 'Which plan?', moreAsks: 1 });
  assert.deepEqual(askOf({ question: { gist: 'Context first.', text: 'Context first.\n\nWhich one is live? And which is the main one?' } }), { question: 'Which one is live?', moreAsks: 1 });
  assert.deepEqual(askOf({ question: { gist: '先说明背景。', text: '先说明背景。\n\n用新版还是旧版？' } }), { question: '用新版还是旧版？', moreAsks: 0 });
  assert.deepEqual(askOf({ question: { gist: 'Only a note, no question.', text: 'Only a note, no question.' } }), { question: 'Only a note, no question.', moreAsks: 0 });
});
