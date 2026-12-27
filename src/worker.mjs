import { buildBots, buildProjects, isBotHome, startOfDay, DAY } from './data.mjs';
import { createCli, mapLimit } from './cli.mjs';
import { readTaskFile, scanProject, taskConfig, TASK_DEFAULTS } from './tasks.mjs';
import { isAbsolute, relative } from 'node:path';
import { botAvatarFields, createMascots, projectIcon } from './avatars.mjs';
import { botIdOf, fileName, normalizeReleases, readReleaseFile, resolveListPath } from './releases.mjs';
import { watch } from 'node:fs';
import { basename, dirname } from 'node:path';

/** Panel input may be missing or null (`orca plugin dev request` without --data sends null). */
const obj = value => (value && typeof value === 'object' && !Array.isArray(value) ? value : {});

const SETTINGS = { rangeDays: 14, showSessionTitles: true, showPairedHosts: false, language: 'auto', readTaskFolders: false, releaseFile: '', showReleasesTab: true, ...TASK_DEFAULTS };
let state;

/** Test seam: `createWorker({ cli, now })` returns an activate with stand-ins. */
export function createWorker(deps = {}) {
  return orca => activateWith(orca, deps);
}

export default function activate(orca) {
  return activateWith(orca, {});
}

function activateWith(orca, deps) {
  const cli = deps.cli || createCli();
  const now = deps.now || (() => Date.now());
  // Sessions per workspace, reused while the workspace's latest activity has not moved.
  const sessionCache = new Map();
  let botCache = null;
  state = { sessionCache, releaseWatch: null };

  const settings = async () => {
    try { return { ...SETTINGS, ...(await orca.host.call('settings.get')).settings }; }
    catch { return { ...SETTINGS }; }
  };
  const call = async (method, params, attempt = 0) => {
    try { return await orca.host.call(method, params); }
    catch (error) {
      if (error?.code === 'rate_limited' && attempt < 3) {
        await new Promise(resolve => setTimeout(resolve, Math.min(error.retryAfterMs || 500, 3000)));
        return call(method, params, attempt + 1);
      }
      throw error;
    }
  };
  const isMap = v => v && typeof v === 'object' && !Array.isArray(v);
  // Rows marked done, kept in the plugin's own storage. Earlier versions kept "hidden" rows under
  // another key; those carry over as marked done, once.
  const marksMap = async () => {
    try {
      const { value } = await orca.host.call('storage.get', { key: 'marked' });
      if (isMap(value)) return value;
      const legacy = (await orca.host.call('storage.get', { key: 'hidden' })).value;
      if (isMap(legacy)) {
        await orca.host.call('storage.set', { key: 'marked', value: legacy });
        await orca.host.call('storage.delete', { key: 'hidden' });
        return legacy;
      }
      return {};
    } catch { return {}; }
  };

  orca.panels.handle('projects.read', async raw => {
    const input = obj(raw);
    const s = await settings();
    const rangeDays = [7, 14, 30].includes(Number(s.rangeDays)) ? Number(s.rangeDays) : 14;
    const t = now();
    const rangeStart = startOfDay(t) - (rangeDays - 1) * DAY;
    const [{ projects }, { workspaces, truncated }, marks] = await Promise.all([
      call('project.list'), call('workspace.list', { includeStatus: true }), marksMap()
    ]);
    // Task folders are read only when the person turned the setting on.
    let tasksByProject = null;
    if (s.readTaskFolders === true) {
      const cfg = taskConfig(s);
      tasksByProject = {};
      await mapLimit(localProjects(projects), 3, async p => {
        try { tasksByProject[p.id] = await scanProject(p.path, cfg, t); } catch { /* unreadable project: keep its workspaces */ }
      });
    }
    const taskProjects = new Set(Object.entries(tasksByProject || {}).filter(([, v]) => v?.tasks?.length).map(([id]) => id));
    // Sessions give a workspace row its start time and latest sessions. Ask only for rows the page
    // draws: not for projects shown by task folder, and from cache while a workspace has not moved.
    const wanted = workspaces.filter(w => !isBotHome(w.path) && !taskProjects.has(w.projectId) && (s.showPairedHosts || w.hostId == null || w.hostId === 'local')
      && ((w.status?.state && !['active', 'inactive'].includes(w.status.state)) || (w.status?.lastActivityAt || 0) >= rangeStart || w.status?.lastActivityAt == null));
    const sessionsByWs = {};
    let sessionErrors = 0;
    await mapLimit(wanted, 4, async w => {
      const stamp = w.status?.lastActivityAt || 0;
      const cached = sessionCache.get(w.id);
      if (cached && cached.stamp === stamp && !input.force) { sessionsByWs[w.id] = cached.sessions; return; }
      try {
        const { sessions } = await call('agent.listSessions', { workspaceId: w.id, limit: 200 });
        sessionCache.set(w.id, { stamp, sessions });
        sessionsByWs[w.id] = sessions;
      } catch { sessionErrors++; }
    });
    const result = buildProjects({
      projects, workspaces, sessionsByWs, marks, now: t, rangeDays,
      showPaired: Boolean(s.showPairedHosts), showTitles: s.showSessionTitles !== false,
      tasksByProject, showEnded: Boolean(input.showEnded)
    });
    // Marks that no longer hold (the row changed since) are dropped from storage.
    if (result.expiredMarks.length) {
      for (const key of result.expiredMarks) delete marks[key];
      try { await orca.host.call('storage.set', { key: 'marked', value: marks }); } catch { /* next read retries */ }
    }
    const { expiredMarks, ...rest } = result;
    return { ...rest, truncated: Boolean(truncated), sessionErrors };
  });

  // Pictures for the cards: read once, cached for ten minutes, sent only when the panel asks.
  const mascot = deps.mascot || createMascots();
  const readBotFields = deps.botAvatarFields || botAvatarFields;
  let avatarCache = null;
  orca.panels.handle('avatars.read', async raw => {
    const t = now();
    if (avatarCache && !obj(raw).force && t - avatarCache.at < 600000) return avatarCache.value;
    const projects = {}, bots = {};
    try {
      const { repos = [] } = await cli(['repo', 'list']);
      for (const r of repos) projects[r.id] = { color: typeof r.badgeColor === 'string' ? r.badgeColor : null, src: projectIcon(r.repoIcon) };
    } catch { /* letter tiles only */ }
    for (const b of await readBotFields().catch(() => [])) bots[b.id] = { src: await mascot(b.avatar).catch(() => null), key: b.avatar || b.id };
    avatarCache = { at: t, value: { projects, bots } };
    return avatarCache.value;
  });

  orca.panels.handle('bots.read', async raw => {
    const input = obj(raw);
    const t = now();
    if (botCache && !input.force && t - botCache.at < 20000) return botCache.value;
    try {
      const [{ bots = [] }, autos] = await Promise.all([cli(['bot', 'list']), cli(['automations', 'list']).catch(() => ({ automations: [] }))]);
      const itemsByBot = {};
      await mapLimit(bots, 4, async bot => {
        const { items = [] } = await cli(['bot', 'item', 'list', '--bot', bot.id, '--all', '--limit', '100']);
        itemsByBot[bot.id] = items;
      });
      const value = { ok: true, ...buildBots({ bots, itemsByBot, automations: autos.automations || [], now: t }) };
      botCache = { at: t, value };
      return value;
    } catch (error) {
      return { ok: false, error: error?.message || String(error), code: error?.code || 'cli_failed' };
    }
  });

  // ---------- Releases tab ----------
  // One file, the path the person set. It is watched while the worker runs, so the tab redraws
  // when the list changes; the panel also asks again now and then in case the worker restarted.
  const readList = deps.readReleaseFile || readReleaseFile;
  const watchDir = deps.watch || watch;
  let releaseCache = null, botNames = null;
  const stopWatch = () => { try { state.releaseWatch?.watcher.close(); } catch {} clearTimeout(state.releaseWatch?.timer); state.releaseWatch = null; };
  const startWatch = path => {
    if (state.releaseWatch?.path === path) return;
    stopWatch();
    try {
      const entry = { path, timer: null, watcher: null };
      entry.watcher = watchDir(dirname(path), (_, file) => {
        if (file && String(file) !== basename(path)) return;
        clearTimeout(entry.timer);
        entry.timer = setTimeout(() => { try { orca.panels.post('releases.changed', {}); } catch {} }, 150);
      });
      entry.watcher.on?.('error', () => { if (state.releaseWatch === entry) stopWatch(); });
      entry.watcher.unref?.(); // never the reason the worker stays up
      state.releaseWatch = entry;
    } catch { /* the panel's own re-reads still pick changes up */ }
  };
  const botName = async id => {
    const t = now();
    if (!botNames || t - botNames.at > 600000) {
      try { const { bots = [] } = await cli(['bot', 'list']); botNames = { at: t, map: Object.fromEntries(bots.map(b => [b.id, b.name])) }; }
      catch { botNames = { at: t, map: {} }; }
    }
    return botNames.map[id] || null;
  };
  orca.panels.handle('releases.read', async raw => {
    const s = await settings();
    const input = typeof s.releaseFile === 'string' ? s.releaseFile.trim() : '';
    const where = resolveListPath(input);
    if (!where.ok) { stopWatch(); releaseCache = null; return { ok: false, reason: where.reason, input }; }
    startWatch(where.path);
    const file = await readList(where.path);
    if (!file.ok) { releaseCache = null; return { ok: false, reason: file.reason, detail: file.detail || '', input }; }
    const stamp = `${where.path}|${file.mtimeMs}|${file.size}`;
    if (releaseCache?.stamp === stamp && !obj(raw).force) return { ...releaseCache.value, now: now() };
    let projects = [];
    try { projects = (await call('project.list')).projects.filter(p => !p.hidden); } catch { /* letter tiles only */ }
    const data = normalizeReleases(file.raw, { projects });
    let bot = null;
    const botId = await (deps.botIdOf || botIdOf)(where.path).catch(() => null);
    if (botId) bot = { id: botId, name: await botName(botId) };
    const value = { ok: true, ...data, bot, file: fileName(where.path), input };
    releaseCache = { stamp, value };
    return { ...value, now: now() };
  });

  // Mark done / restore: only the plugin's storage changes; no file is touched, no chat closed.
  const markDone = async raw => {
    const id = hideKey(raw);
    if (!id) return { ok: false, reason: 'workspaceId is required' };
    const marks = await marksMap();
    marks[id] = now();
    await orca.host.call('storage.set', { key: 'marked', value: marks });
    return { ok: true };
  };
  const restore = async raw => {
    const id = hideKey(raw);
    if (!id) return { ok: false, reason: 'workspaceId is required' };
    const marks = await marksMap();
    delete marks[id];
    await orca.host.call('storage.set', { key: 'marked', value: marks });
    return { ok: true };
  };
  orca.panels.handle('task.markDone', markDone);
  orca.panels.handle('task.restore', restore);
  // Old names, kept so an open panel from the previous version still works.
  orca.panels.handle('task.hide', markDone);
  orca.panels.handle('task.unhide', restore);

  // A row is marked by its workspace id, or a task row by "task:<project id>:<folder>/<task>".
  const hideKey = raw => {
    const { workspaceId, taskId } = obj(raw);
    if (typeof taskId === 'string' && /^task:[^:]+:.+/.test(taskId) && taskId.length < 600) return taskId;
    return typeof workspaceId === 'string' && workspaceId ? workspaceId : null;
  };
  const localProjects = projects => projects.filter(p => !p.hidden && (p.hostId == null || p.hostId === 'local') && p.path && !isBotHome(p.path));
  const findTaskFile = async raw => {
    const { projectId, key, file } = obj(raw);
    const s = await settings();
    if (s.readTaskFolders !== true) return { ok: false, reason: 'task_folders_off' };
    const { projects } = await call('project.list');
    const project = localProjects(projects).find(p => p.id === projectId);
    if (!project) return { ok: false, reason: 'project_missing' };
    return readTaskFile(project.path, taskConfig(s), key, file);
  };

  // A listed plan, report or review file, for the preview. Nothing outside the task folders.
  orca.panels.handle('task.file', async raw => {
    const r = await findTaskFile(raw);
    if (!r.ok) return r;
    const { path, ...rest } = r;
    return rest;
  });

  // Opens a listed task file in Orca's editor, in the workspace that holds it.
  orca.panels.handle('task.openFile', async raw => {
    const r = await findTaskFile(raw);
    if (!r.ok) return { opened: false, reason: r.reason };
    const { workspaces } = await call('workspace.list');
    const holder = workspaces.filter(w => w.path && (w.hostId == null || w.hostId === 'local'))
      .filter(w => { const rel = relative(w.path, r.path); return rel && !rel.startsWith('..') && !isAbsolute(rel); })
      .sort((a, b) => b.path.length - a.path.length)[0];
    if (!holder) return { opened: false, reason: 'no_workspace' };
    await orca.host.call('workspace.open', { workspaceId: holder.id });
    await orca.host.call('editor.open', { workspaceId: holder.id, path: relative(holder.path, r.path) });
    return { opened: true };
  });

  // 去继续 / 去处理: show the workspace; if an agent there waits on the person, focus its terminal.
  orca.panels.handle('workspace.go', async raw => {
    const { workspaceId } = obj(raw);
    if (!workspaceId) return { ok: false, reason: 'workspaceId is required' };
    await orca.host.call('workspace.open', { workspaceId });
    try {
      const { agents } = await orca.host.call('agents.list', { workspaceId });
      const waiting = agents.find(a => (a.state === 'blocked' || a.state === 'waiting') && a.terminalId);
      if (waiting && orca.host.has('terminal.focus')) await orca.host.call('terminal.focus', { terminalId: waiting.terminalId });
    } catch { /* showing the workspace is enough */ }
    return { opened: true };
  });

  // 打开对话: the item's own chat when known, else the bot's home chat.
  orca.panels.handle('bot.openChat', async raw => {
    const { botId, chatId } = obj(raw);
    if (!botId) return { opened: false, reason: 'botId is required' };
    try {
      let id = chatId;
      if (!id) {
        const { chats = [] } = await cli(['bot', 'chats', '--bot', botId]);
        id = (chats.find(c => c.home) || chats.find(c => !c.closed) || chats[0])?.id;
      }
      if (!id) return { opened: false, reason: 'no_chat' };
      await cli(['bot', 'chats', 'open', id, '--bot', botId, '--focus']);
      return { opened: true };
    } catch (error) {
      return { opened: false, reason: error?.message || String(error) };
    }
  });

}

export function deactivate() {
  state?.sessionCache?.clear();
  try { state?.releaseWatch?.watcher.close(); } catch {}
  clearTimeout(state?.releaseWatch?.timer);
}
