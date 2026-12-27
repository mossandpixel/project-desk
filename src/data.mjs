// Pure data shaping: Orca's raw answers in, what the panel draws out. No host calls here.

export const DAY = 86400000;
const STATUS_ORDER = { you: 0, working: 1, done: 2, idle: 3 };

/** Workspace status from workspace.list (includeStatus) → you | working | done | idle. */
export function taskStatus(status) {
  if (!status) return 'idle';
  if (status.state === 'permission') return 'you';
  if (status.state === 'working') return 'working';
  if (status.state === 'done' && status.unread) return 'done';
  return 'idle';
}

/** A bot's own folder (`~/.orca/bots/<name>`): it belongs on the Bots page, not among projects. */
export function isBotHome(path) {
  return /[\\/]\.orca[\\/]bots[\\/][^\\/]+[\\/]?$/.test(String(path || ''));
}

export function isLocalHost(hostId) {
  return hostId == null || hostId === 'local';
}

/**
 * Builds the project page.
 * @param {object} input
 * @param {{id:string,name:string,hidden?:boolean}[]} input.projects  project.list rows
 * @param {object[]} input.workspaces  workspace.list rows (with status)
 * @param {Record<string, object[]>} input.sessionsByWs  agent.listSessions rows per workspace id
 * @param {Record<string, number>} input.marks  row key → time the person marked it done. A mark holds
 *   until the row changes again: new activity in the workspace, or a newer file in the task.
 */
export function buildProjects({ projects = [], workspaces = [], sessionsByWs = {}, marks = {}, now, rangeDays = 14, showPaired = false, showTitles = true, tasksByProject = null, showEnded = false }) {
  const markHolds = (key, changedAt) => { const at = marks[key]; if (typeof at !== 'number') return false; if ((changedAt || 0) <= at + MARK_SLACK) return true; expiredMarks.push(key); return false; };
  const expiredMarks = [];
  let markedRows = 0;
  const rangeStart = startOfDay(now) - (rangeDays - 1) * DAY;
  const names = new Map(projects.map(p => [p.id, p.name]));
  const hiddenProjects = new Set(projects.filter(p => p.hidden || isBotHome(p.path)).map(p => p.id));
  const groups = new Map();
  for (const ws of workspaces) {
    if (!showPaired && !isLocalHost(ws.hostId)) continue;
    if (ws.projectId && hiddenProjects.has(ws.projectId)) continue;
    if (isBotHome(ws.path)) continue;
    const status = taskStatus(ws.status);
    const sessions = [...(sessionsByWs[ws.id] || [])].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    const active = status !== 'idle';
    // An idle row shows when the workspace itself last moved. Sessions can be newer when an agent
    // from elsewhere (a bot's chat) works in the same folder, which made idle rows read "just now".
    const lastActivityAt = (active ? Math.max(ws.status?.lastActivityAt || 0, sessions[0]?.updatedAt || 0) : ws.status?.lastActivityAt || sessions[0]?.updatedAt || 0) || null;
    if (!active && (!lastActivityAt || lastActivityAt < rangeStart)) continue;
    // Marked done by the person: kept done until the workspace itself has new activity.
    const marked = markHolds(ws.id, ws.status?.lastActivityAt);
    if (marked) { markedRows++; if (!showEnded) continue; }
    const created = sessions.map(s => s.createdAt).filter(Boolean);
    const start = created.length ? Math.min(...created) : null;
    const live = status === 'working' || status === 'you';
    const task = {
      id: ws.id,
      name: ws.name || ws.branch || ws.path?.split('/').pop() || '—',
      branch: ws.branch || null,
      kind: ws.kind,
      status,
      start,
      end: live ? now : lastActivityAt,
      lastActivityAt,
      live,
      marked,
      sessions: sessions.slice(0, 3).map(s => ({ title: showTitles ? s.title || '' : '', agent: s.agent || '', updatedAt: s.updatedAt || null }))
    };
    const key = ws.projectId || `name:${ws.project || task.name}`;
    if (!groups.has(key)) groups.set(key, { id: key, name: names.get(ws.projectId) || ws.project || task.name, tasks: [] });
    groups.get(key).tasks.push(task);
  }
  // Task folders (opt-in): a project with tasks lists them instead of its workspaces. Its
  // workspaces still tell whether an agent waits on the person (counted once, as an agent).
  if (tasksByProject) {
    for (const p of projects) {
      const found = tasksByProject[p.id];
      if (!found?.tasks?.length) continue;
      if (!groups.has(p.id)) groups.set(p.id, { id: p.id, name: p.name, tasks: [] });
      const group = groups.get(p.id);
      const all = found.tasks;
      group.taskMode = true;
      group.folders = found.folders;
      group.agentsYou = group.tasks.filter(t => t.status === 'you' && !t.marked);
      group.agentsWorking = group.tasks.filter(t => t.status === 'working' && !t.marked).length;
      group.tasks = [];
      // A task the person marked done counts as done until one of its files changes again.
      for (const t of all) {
        if (!markHolds(taskKey(p.id, t.key), t.end)) continue;
        t.marked = true;
        t.basis = { code: 'marked', at: marks[taskKey(p.id, t.key)], prev: t.status };
        t.status = 'ended';
      }
      group.endedInRange = all.filter(t => t.status === 'ended' && t.end >= rangeStart).length;
      group.earlier = all.filter(t => t.end < rangeStart).length;
      group.latestTaskEnd = Math.max(0, ...all.map(t => t.end || 0)) || null;
      group.recentDone = all.filter(t => t.status === 'ended' && t.end >= rangeStart).sort((a, b) => b.end - a.end).slice(0, 2);
      group.folderTasks = all.filter(t => t.end >= rangeStart && (showEnded || t.status !== 'ended'))
        .sort((a, b) => TASK_ORDER[a.status] - TASK_ORDER[b.status] || b.end - a.end);
    }
  }
  const list = [...groups.values()].filter(g => g.tasks.length || g.taskMode || g.agentsYou?.length).map(group => {
    group.tasks.sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || (b.lastActivityAt || 0) - (a.lastActivityAt || 0));
    const times = [...group.tasks.map(t => t.lastActivityAt || 0), group.latestTaskEnd || 0, ...(group.agentsYou || []).map(t => t.lastActivityAt || 0)];
    group.lastActivityAt = Math.max(0, ...times) || null;
    const ranks = [...group.tasks.map(t => STATUS_ORDER[t.status]), ...(group.agentsYou?.length ? [0] : []), ...(group.folderTasks || []).map(t => TASK_RANK[t.status])];
    group.rank = ranks.length ? Math.min(...ranks) : 3;
    return group;
  }).sort((a, b) => a.rank - b.rank || (b.lastActivityAt || 0) - (a.lastActivityAt || 0));
  const rows = list.flatMap(g => g.tasks).filter(t => !t.marked);
  const folderTasks = list.flatMap(g => g.folderTasks || []);
  const agentsYou = list.flatMap(g => g.agentsYou || []);
  return {
    now, rangeStart, rangeDays, expiredMarks,
    endedCount: markedRows + list.reduce((n, g) => n + (g.endedInRange || 0), 0),
    taskMode: list.some(g => g.taskMode),
    // One number per thing: agents waiting (rows or inside task projects), work in progress
    // (workspace rows, or tasks in a task project), and things to look at (finished rows, tasks
    // waiting for review).
    counts: {
      you: count(rows, 'you') + agentsYou.length,
      working: count(rows, 'working') + folderTasks.filter(t => t.status === 'working').length,
      done: count(rows, 'done') + folderTasks.filter(t => t.status === 'review').length,
      idle: count(rows, 'idle')
    },
    projects: list.map(({ rank, ...group }) => group)
  };
}

/** A mark made before the row's latest change by less than this still counts (clock skew, saves). */
export const MARK_SLACK = 60000;

/** Storage key of a task row's mark. */
export const taskKey = (projectId, key) => `task:${projectId}:${key}`;

const TASK_ORDER = { rework: 0, working: 1, review: 2, reviewed: 3, planned: 4, files: 5, stale: 6, ended: 7 };
const TASK_RANK = { rework: 1, working: 1, review: 2, reviewed: 3, planned: 3, files: 3, stale: 3, ended: 3 };

const count = (tasks, status) => tasks.filter(t => t.status === status).length;

export function startOfDay(ms) {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Monday 00:00 (local time) of the week that holds `ms`. */
export function startOfWeek(ms) {
  const d = new Date(startOfDay(ms));
  return d.getTime() - ((d.getDay() + 6) % 7) * DAY;
}

/**
 * What a bot actually asks: the first of its decisions, else the first sentence of its question
 * that ends in "？/?", else the start of its message. `moreAsks` counts the other questions.
 */
export function askOf(item) {
  const q = item?.question || {};
  const decisions = Array.isArray(q.decisions) ? q.decisions.map(d => String(d?.question || '').trim()).filter(Boolean) : [];
  if (decisions.length) return { question: decisions[0], moreAsks: decisions.length - 1 };
  const text = String(q.text || '');
  const asks = text.split(/\n+/).flatMap(line => line.match(/[^。！？!?\n]*[？?]/g) || []).map(s => s.replace(/^[\s\-*•\d.、）)]+/, '').trim()).filter(s => s.length > 1);
  if (asks.length) return { question: asks[0], moreAsks: asks.length - 1 };
  return { question: String(q.gist || text.split(/\n\n/)[0] || item?.description || '').trim(), moreAsks: 0 };
}

const BOT_STATUS = { needs_you: 'you', in_progress: 'working', waiting: 'waiting', planned: 'planned' };
const OPEN_ORDER = { you: 0, working: 1, waiting: 2, planned: 3 };

/**
 * Builds the bot page.
 * @param {object[]} input.bots  `orca bot list` rows
 * @param {Record<string, object[]>} input.itemsByBot  `orca bot item list --all` rows per bot id
 * @param {object[]} input.automations  `orca automations list` rows
 */
export function buildBots({ bots = [], itemsByBot = {}, automations = [], now }) {
  const week = startOfWeek(now);
  const lastWeek = week - 7 * DAY;
  const today = startOfDay(now);
  const out = bots.map(bot => {
    const items = itemsByBot[bot.id] || [];
    const open = items.filter(i => BOT_STATUS[i.status])
      .map(i => ({ status: BOT_STATUS[i.status], title: i.title || '', at: i.lastActivityAt || i.updatedAt || i.createdAt || null, chatId: i.chat?.id || null, ...askOf(i), number: i.number }))
      .sort((a, b) => OPEN_ORDER[a.status] - OPEN_ORDER[b.status] || (b.at || 0) - (a.at || 0));
    const done = items.filter(i => i.status === 'done' && i.closedAt).sort((a, b) => b.closedAt - a.closedAt);
    const recent30 = done.filter(i => i.closedAt >= now - 30 * DAY);
    const avgMs = recent30.length ? recent30.reduce((n, i) => n + Math.max(0, i.closedAt - (i.createdAt || i.closedAt)), 0) / recent30.length : null;
    const spark = Array.from({ length: 7 }, (_, k) => {
      const from = today - (6 - k) * DAY;
      return done.filter(i => i.closedAt >= from && i.closedAt < from + DAY).length;
    });
    const schedules = automations.filter(a => a.bot?.botId === bot.id && a.enabled !== false);
    const next = schedules.map(a => a.nextRunAt).filter(t => t && t > now).sort((a, b) => a - b)[0] || null;
    const states = new Set(open.map(o => o.status));
    const state = bot.paused ? 'paused' : states.has('you') ? 'you' : states.has('working') ? 'working' : states.has('waiting') ? 'waiting' : states.has('planned') ? 'planned' : 'idle';
    const group = state === 'you' ? 'you' : state === 'working' || state === 'waiting' ? 'busy' : 'idle';
    const doing = open.find(o => o.status !== 'you') || null;
    return {
      id: bot.id,
      name: bot.name || '—',
      state, group,
      questions: open.filter(o => o.status === 'you').map(o => ({ title: o.title, text: o.question, more: o.moreAsks, chatId: o.chatId, since: o.at })),
      doing,
      open,
      weekDone: done.filter(i => i.closedAt >= week).length,
      lastWeekDone: done.filter(i => i.closedAt >= lastWeek && i.closedAt < week).length,
      spark,
      avgDays: avgMs == null ? null : Math.round(avgMs / DAY * 10) / 10,
      avgMs: avgMs == null ? null : Math.round(avgMs),
      canceled30: items.filter(i => i.status === 'canceled' && (i.closedAt || 0) >= now - 30 * DAY).length,
      recentDone: done.slice(0, 3).map(i => ({ title: i.title || '', closedAt: i.closedAt })),
      schedules: { count: schedules.length, nextRunAt: next },
      lastActivityAt: Math.max(0, ...items.map(i => i.lastActivityAt || i.updatedAt || 0)) || null
    };
  });
  const order = { you: 0, busy: 1, idle: 2 };
  out.sort((a, b) => order[a.group] - order[b.group] || (b.lastActivityAt || 0) - (a.lastActivityAt || 0) || a.name.localeCompare(b.name));
  return {
    now,
    bots: out,
    totals: {
      questions: out.reduce((n, b) => n + b.questions.length, 0),
      youBots: out.filter(b => b.group === 'you').length,
      busy: out.filter(b => b.group === 'busy').length,
      idle: out.filter(b => b.group === 'idle').length,
      weekDone: out.reduce((n, b) => n + b.weekDone, 0),
      lastWeekDone: out.reduce((n, b) => n + b.lastWeekDone, 0),
      idleBreakdown: {
        planned: out.filter(b => b.state === 'planned').length,
        idle: out.filter(b => b.state === 'idle').length,
        paused: out.filter(b => b.state === 'paused').length
      }
    }
  };
}
