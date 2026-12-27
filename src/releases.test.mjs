// All data here is invented.
import { assert, mockHost, mountWorker, test } from 'orca/testing';
import { botFolderOf, matchProject, needsYou, normalizeReleases, parseAt, readReleaseFile, resolveListPath, safeUrl } from './releases.mjs';
import { createWorker, deactivate } from './worker.mjs';

const LIST = {
  updated: '2027-03-18 16:20',
  nextRoundup: '2027-03-20（周四）10:00 weekly release',
  sites: [
    { project: 'Old Game', url: '', liveVersion: 'taken down', liveAt: '2027-03-18', note: 'Repos made private' },
    { project: 'Northwind Store site', url: 'https://shop.example.com', liveVersion: 'a41c9e2', liveAt: '2027-03-18 11:05', githubVersion: 'b77d001', note: 'Tue and Thu' },
    { project: 'Lumen Mobile', url: 'javascript:alert(1)', liveVersion: '#12 + #14', liveAt: '2027-03-12 09:30 merged by someone', githubVersion: '' }
  ],
  pending: [
    { project: 'Northwind Store site', title: 'Gift cards', status: 'ready', statusText: 'QA passed; 等主人 pick a day', ref: 'PR #212', added: '2027-03-17' },
    { project: 'Lumen Mobile', title: 'Push alerts', status: 'wip', statusText: 'Waiting for store review', added: '2027-03-16', link: 'file:///etc/passwd' },
    { project: 'Atlas Docs', title: 'Quick start', status: 'ask', statusText: '' }
  ],
  releases: [
    { at: '2027-03-12 09:30', project: 'Lumen Mobile', version: '#12 + #14', items: ['Dark mode'], by: 'Someone', check: 'ok' },
    { at: '2027-03-18 11:05', project: 'Northwind Store site', version: 'a41c9e2', items: ['<img src=x onerror=alert(1)>', 'Faster images'], by: 'Release bot', files: 12, check: 'ok', checkText: 'Checked', link: 'https://shop.example.com/cart' },
    { at: '2027-03-15', project: 'Northwind Store site', version: 'v2.3.0', items: 'One line only', check: 'problem' },
    { at: 'sometime', project: 'Atlas Docs', version: 'draft', check: 'none' }
  ],
  extra: { unknown: true }
};
const PROJECTS = [{ id: 'p1', name: 'Northwind Store' }, { id: 'p2', name: 'Northwind' }, { id: 'p3', name: 'Lumen Mobile' }, { id: 'home', name: '~' }];

test('paths: ~ means the home folder, quotes are dropped, relative paths are refused', () => {
  assert.deepEqual(resolveListPath('~/lists/release.json', '/home/someone'), { ok: true, path: '/home/someone/lists/release.json' });
  assert.deepEqual(resolveListPath('  "/data/release.json" ', '/home/someone'), { ok: true, path: '/data/release.json' });
  assert.equal(resolveListPath('', '/h').reason, 'not_set');
  assert.equal(resolveListPath(undefined, '/h').reason, 'not_set');
  assert.equal(resolveListPath('lists/release.json', '/h').reason, 'not_absolute');
  assert.equal(resolveListPath('~other/release.json', '/h').reason, 'not_absolute');
});

test('only http and https links survive', () => {
  assert.equal(safeUrl('https://example.com/a'), 'https://example.com/a');
  assert.equal(safeUrl('http://example.com'), 'http://example.com/');
  for (const bad of ['javascript:alert(1)', 'file:///etc/passwd', 'data:text/html,hi', 'mailto:a@example.com', 'example.com', '', null, 42]) assert.equal(safeUrl(bad), null);
});

test('dates: leading date and time, the rest kept as words', () => {
  const a = parseAt('2027-03-12 09:30 merged by someone');
  assert.equal(a.ms, new Date(2027, 2, 12, 9, 30).getTime());
  assert.equal(a.hasTime, true);
  assert.equal(a.rest, 'merged by someone');
  assert.equal(parseAt('2027-03-12').hasTime, false);
  assert.equal(parseAt('2027-02-30'), null);
  assert.equal(parseAt('sometime'), null);
});

test('needs you: status ask, waitingOn you, or words that say so', () => {
  assert.equal(needsYou({ status: 'ask' }), true);
  assert.equal(needsYou({ status: 'ready', waitingOn: 'you' }), true);
  assert.equal(needsYou({ status: 'ready', statusText: '测试通过；等主人转给运维' }), true);
  assert.equal(needsYou({ status: 'wip', statusText: 'waiting on you to upload the video' }), true);
  assert.equal(needsYou({ status: 'wip', statusText: '等上架后主人给链接' }), false);
  assert.equal(needsYou({ status: 'ready', statusText: 'In review' }), false);
});

test('a list name finds the Orca project with the longest matching name', () => {
  assert.deepEqual(matchProject('Northwind Store site', PROJECTS), { id: 'p1', name: 'Northwind Store' });
  assert.deepEqual(matchProject('lumen mobile', PROJECTS), { id: 'p3', name: 'Lumen Mobile' });
  assert.equal(matchProject('Atlas Docs', PROJECTS), null);
  assert.equal(matchProject('', PROJECTS), null);
});

test('normalizes the list: order, links, checks, offline sites and plain text', () => {
  const r = normalizeReleases(LIST, { projects: PROJECTS });
  assert.deepEqual(r.releases.map(x => x.version), ['a41c9e2', 'v2.3.0', '#12 + #14', 'draft']);
  const top = r.releases[0];
  assert.equal(top.items[0], '<img src=x onerror=alert(1)>', 'text is kept as text, never turned into markup');
  assert.equal(top.files, '12');
  assert.equal(top.link, 'https://shop.example.com/cart');
  assert.equal(r.releases[1].check, 'fail');
  assert.deepEqual(r.releases[1].items, ['One line only']);
  assert.equal(r.releases[3].atMs, null);
  // Sites: the offline one goes last; a newer GitHub version shows as not live yet.
  assert.deepEqual(r.sites.map(s => s.project), ['Northwind Store site', 'Lumen Mobile', 'Old Game']);
  assert.equal(r.sites[0].ahead, true);
  assert.equal(r.sites[0].lastCheck, 'ok');
  assert.equal(r.sites[0].versionLike, true);
  assert.equal(r.sites[1].url, null, 'javascript: is dropped');
  assert.equal(r.sites[1].liveAtRest, 'merged by someone');
  assert.equal(r.sites[2].offline, true);
  assert.equal(r.sites[2].ahead, false);
  // Pending
  assert.deepEqual(r.pending.map(p => p.needsYou), [true, false, true]);
  assert.equal(r.pending[1].link, null);
  assert.equal(r.next.ms, new Date(2027, 2, 20).getTime());
  assert.equal(r.next.rest, '（周四）10:00 weekly release');
  assert.deepEqual(r.projects['Northwind Store site'], { id: 'p1', name: 'Northwind Store' });
  assert.equal(r.projects['Atlas Docs'], undefined);
});

test('a missing or odd list never throws', () => {
  for (const raw of [null, {}, { sites: 'x', pending: [1, null, []], releases: {} }]) {
    const r = normalizeReleases(raw);
    assert.deepEqual([r.sites.length, r.pending.length, r.releases.length], [0, 0, 0]);
    assert.equal(r.next, null);
  }
});

test('reading: missing, not a file, too large and not JSON each have a reason', async () => {
  const fs = files => ({
    stat: async p => { if (!(p in files)) throw Object.assign(new Error('nope'), { code: 'ENOENT' }); const f = files[p]; return { isFile: () => f !== 'DIR', size: f === 'BIG' ? 3 * 1024 * 1024 : String(f).length, mtimeMs: 1 }; },
    readFile: async p => files[p]
  });
  const files = { '/a.json': '\uFEFF{"sites":[]}', '/bad.json': '{not json', '/arr.json': '[1]', '/dir': 'DIR', '/big.json': 'BIG' };
  assert.equal((await readReleaseFile('/a.json', fs(files))).ok, true);
  assert.equal((await readReleaseFile('/none.json', fs(files))).reason, 'missing');
  assert.equal((await readReleaseFile('/bad.json', fs(files))).reason, 'not_json');
  assert.equal((await readReleaseFile('/arr.json', fs(files))).reason, 'not_json');
  assert.equal((await readReleaseFile('/dir', fs(files))).reason, 'not_file');
  assert.equal((await readReleaseFile('/big.json', fs(files))).reason, 'too_large');
});

test('a list inside a bot folder names that bot folder', () => {
  assert.equal(botFolderOf('/home/someone/.orca/bots/helper-two/list.json', '/home/someone/.orca/bots'), '/home/someone/.orca/bots/helper-two');
  assert.equal(botFolderOf('/home/someone/.orca/bots/helper-two/sub/list.json', '/home/someone/.orca/bots'), '/home/someone/.orca/bots/helper-two');
  assert.equal(botFolderOf('/home/someone/lists/list.json', '/home/someone/.orca/bots'), null);
  assert.equal(botFolderOf('/home/someone/.orca/bots/list.json', '/home/someone/.orca/bots'), null);
});

const CAPS = ['workspace:read', 'workspace:write', 'history:read', 'agent:read', 'storage:own', 'settings:own'];
const NOW = new Date(2027, 2, 18, 16, 30).getTime();

test('releases.read: not set, wrong path, then a list with its bot; changes are watched', async () => {
  const watched = [];
  const host = mockHost({ capabilities: CAPS, settings: { releaseFile: '' }, results: {
    'project.list': { projects: [{ id: 'p1', name: 'Northwind Store', kind: 'git', hostId: 'local', path: '/work/nw' }], truncated: false }
  } });
  const files = { '/lists/release.json': LIST };
  const worker = await mountWorker({ default: createWorker({
    now: () => NOW,
    cli: async args => (args[0] === 'bot' && args[1] === 'list' ? { bots: [{ id: 'b-7', name: 'Release helper' }] } : { automations: [] }),
    readReleaseFile: async path => (path in files ? { ok: true, raw: files[path], mtimeMs: 5, size: 100 } : { ok: false, reason: 'missing' }),
    botIdOf: async path => (path === '/lists/release.json' ? 'b-7' : null),
    watch: (dir, fn) => { watched.push(dir); return { close() {}, on() {} }; }
  }) }, { host });

  assert.deepEqual(await worker.request('releases.read', {}), { ok: false, reason: 'not_set', input: '' });
  host.respond('settings.get', { settings: { releaseFile: '/lists/other.json' } });
  const missing = await worker.request('releases.read', {});
  assert.equal(missing.reason, 'missing');
  assert.equal(missing.input, '/lists/other.json');
  host.respond('settings.get', { settings: { releaseFile: '/lists/release.json' } });
  const r = await worker.request('releases.read', {});
  assert.equal(r.ok, true);
  assert.equal(r.releases.length, 4);
  assert.deepEqual(r.bot, { id: 'b-7', name: 'Release helper' });
  assert.deepEqual(r.projects['Northwind Store site'], { id: 'p1', name: 'Northwind Store' });
  assert.equal(r.now, NOW);
  assert.ok(watched.includes('/lists'));
  assert.deepEqual(worker.refusals, []);
  await worker.deactivate();
});

test('with real files: ~ paths, the three problems, and a change to the list is posted', async () => {
  const { mkdtemp, writeFile, rm } = await import('node:fs/promises');
  const { tmpdir, homedir } = await import('node:os');
  const { join, relative } = await import('node:path');
  const dir = await mkdtemp(join(tmpdir(), 'desk-releases-'));
  const good = join(dir, 'release-list.json'), bad = join(dir, 'broken.json');
  await writeFile(good, JSON.stringify({ releases: [{ at: '2027-03-18 11:05', project: 'Atlas Docs', version: 'a41c9e2', items: ['First'] }] }));
  await writeFile(bad, '{ this is not json');
  const host = mockHost({ capabilities: CAPS, settings: { releaseFile: '' }, results: { 'project.list': { projects: [], truncated: false } } });
  const worker = await mountWorker({ default: createWorker({ now: () => NOW, cli: async () => ({ bots: [] }) }), deactivate }, { host });
  const read = async releaseFile => { host.respond('settings.get', { settings: { releaseFile } }); return worker.request('releases.read', {}); };
  try {
    assert.equal((await read('')).reason, 'not_set');
    assert.equal((await read(join(dir, 'nothing-here.json'))).reason, 'missing');
    assert.equal((await read(bad)).reason, 'not_json');
    assert.equal((await read('relative/list.json')).reason, 'not_absolute');
    const rel = relative(homedir(), good);
    if (!rel.startsWith('..')) assert.equal((await read(`~/${rel}`)).ok, true, '~ paths resolve to the home folder');
    const first = await read(good);
    assert.equal(first.releases[0].items[0], 'First');
    await new Promise(resolve => setTimeout(resolve, 100));
    await writeFile(good, JSON.stringify({ releases: [{ at: '2027-03-18 12:00', project: 'Atlas Docs', version: 'b0c1d2e', items: ['Second'] }] }));
    const until = Date.now() + 3000;
    while (!worker.posts.some(p => p.event === 'releases.changed') && Date.now() < until) await new Promise(resolve => setTimeout(resolve, 50));
    assert.ok(worker.posts.some(p => p.event === 'releases.changed'), 'a change to the file is posted to the panel');
    const second = await worker.request('releases.read', {});
    assert.equal(second.releases[0].items[0], 'Second');
  } finally {
    await worker.deactivate();
    await rm(dir, { recursive: true, force: true });
  }
});
