import { STRINGS, pickLang, when, duration, upcoming, md, hm } from './i18n.mjs';
import { renderMarkdown } from './markdown.mjs';
import { initials, tileColor, botFallbackSvg } from './faces.mjs';

const ICON = { you: '!', working: '▶', done: '✓', idle: '', waiting: '…', planned: '◇', paused: 'Ⅱ',
  't-working': '▶', 't-review': '✓', 't-rework': '↺', 't-stale': 'Ⅱ', 't-ended': '✓', 't-reviewed': '≡', 't-planned': '◇', 't-files': '·' };
const RING = new Set(['idle', 't-ended', 't-files']);
const LOOK_MAX = 4, DOING_MAX = 3;
const GENERIC = /^(main|master|develop|dev|trunk)$/i;
const SVGNS = 'http://www.w3.org/2000/svg';
// Small line icons (24×24 paths) for buttons.
const PATHS = {
  plan: 'M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6',
  report: 'M5 4h14v16H5zM9 9h6M9 13h6M9 17h3',
  review: 'M8 12l3 3 5-6M4 4h16v16H4z',
  go: 'M9 6l6 6-6 6',
  chat: 'M4 5h16v11H9l-5 4z',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 100 6 3 3 0 000-6z'
};

export async function startDesk(orca, document) {
  const window = document.defaultView;
  const $ = id => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined && text !== null) e.textContent = String(text); return e; };
  const svgIcon = name => {
    const s = document.createElementNS(SVGNS, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'i'); s.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS(SVGNS, 'path'); p.setAttribute('d', PATHS[name]); s.append(p); return s;
  };
  const ico = st => el('span', `ico s-${st}${RING.has(st) ? ' ring' : ''}`, ICON[st]);
  const chip = (st, label) => { const c = el('span', `chip s-${st}`); c.append(ico(st), el('span', '', label ?? T.st[st])); return c; };
  const button = (cls, label, onClick, icon) => {
    const b = el('button', cls); b.type = 'button';
    if (icon) b.append(svgIcon(icon));
    if (label) b.append(el('span', '', label));
    b.addEventListener('click', event => { event.stopPropagation(); onClick(b); });
    return b;
  };
  const clickable = (node, onActivate) => {
    node.tabIndex = 0; node.setAttribute('role', 'button');
    node.addEventListener('click', onActivate);
    node.addEventListener('keydown', event => {
      if (event.target !== node || (event.key !== 'Enter' && event.key !== ' ')) return;
      event.preventDefault(); onActivate();
    });
  };

  // ---------- state ----------
  let settings = {};
  try { settings = (await orca.host.call('settings.get')).settings || {}; } catch {}
  let lang = pickLang(settings.language, orca.locale);
  let T = STRINGS[lang];
  let view = 'projects';
  try { const { value } = await orca.host.call('storage.get', { key: 'view' }); if (value === 'bots') view = 'bots'; } catch {}
  let projects = null, projectsError = null, bots = null, avatars = { projects: {}, bots: {} };
  let showEnded = false, tipDismissed = false, quietOpen = false, idleOpen = false;
  try { const { value } = await orca.host.call('storage.get', { key: 'taskTipDismissed' }); tipDismissed = value === true; } catch {}
  const expanded = new Set(), opened = new Set(), expandedBots = new Set();
  let lastLoaded = null, loadingProjects = false, loadingBots = false;

  document.body.insertAdjacentHTML('afterbegin', '<header><h1 id="h1"></h1><span id="updated" class="updated"></span></header><nav class="tabs" role="tablist"><button id="t-projects" role="tab" type="button"></button><button id="t-bots" role="tab" type="button"></button></nav><div id="root"></div>');
  const root = $('root');
  const toast = text => { const t = el('div', 'toast', text); t.setAttribute('role', 'status'); document.body.append(t); setTimeout(() => t.remove(), 4000); };

  // ---------- loading ----------
  const loadProjects = async (force = false) => {
    loadingProjects = true;
    try { projects = await orca.plugin.request('projects.read', { showEnded, force }, { timeoutMs: 90000 }); projectsError = null; }
    catch (error) { projectsError = error?.message || String(error); }
    loadingProjects = false; lastLoaded = Date.now(); render();
  };
  const loadBots = async (force = false) => {
    loadingBots = true;
    try { bots = await orca.plugin.request('bots.read', { force }, { timeoutMs: 90000 }); }
    catch (error) { bots = { ok: false, error: error?.message || String(error) }; }
    loadingBots = false; lastLoaded = Date.now(); render();
  };
  const loadAvatars = async () => {
    try { avatars = (await orca.plugin.request('avatars.read', {}, { timeoutMs: 60000 })) || avatars; render(); } catch {}
  };
  const refreshAll = force => Promise.all([loadProjects(force), loadBots(force)]);

  // ---------- pictures ----------
  const displayName = name => (name === '~' ? T.personalFolder : name);
  function projectAvatar(p, size = 'md') {
    const a = avatars.projects?.[p.id] || {};
    const box = el('span', `avatar ${size}`);
    if (a.src) { const img = el('img'); img.alt = ''; img.src = a.src; box.append(img); }
    else { box.classList.add('tile'); box.style.setProperty('--tile', tileColor(p.name, a.color)); box.textContent = initials(displayName(p.name)); }
    return box;
  }
  const accentOf = p => tileColor(p.name, avatars.projects?.[p.id]?.color);
  function botAvatar(b, size = 'md') {
    const a = avatars.bots?.[b.id] || {};
    const box = el('span', `avatar round ${size}`);
    const img = el('img'); img.alt = '';
    img.src = a.src || `data:image/svg+xml;utf8,${encodeURIComponent(botFallbackSvg(a.key || b.id || b.name))}`;
    box.append(img);
    return box;
  }

  // ---------- shared pieces ----------
  const stats = items => {
    const s = el('div', 'stats');
    for (const [value, label, cls, small] of items) {
      const d = el('div', 'stat' + (cls && value > 0 ? ` ${cls}` : '') + (value === 0 ? ' zero' : ''));
      d.append(el('strong', '', value), el('span', '', label));
      if (small) d.append(el('small', '', small));
      s.append(d);
    }
    return s;
  };
  const secTitle = (title, aside) => { const h = el('div', 'sec-title'); h.append(el('h2', '', title)); if (aside) h.append(aside); return h; };
  const spark = (values, cls = '') => {
    const s = el('span', `spark ${cls}`.trim()); const max = Math.max(2, ...values);
    values.forEach(v => { const i = el('i', v ? '' : 'z'); if (v) i.style.height = `${Math.max(15, v / max * 100)}%`; s.append(i); });
    return s;
  };
  const go = async (b, workspaceId) => {
    b.disabled = true;
    try { await orca.plugin.request('workspace.go', { workspaceId }); } catch (error) { toast(T.openFailed(error?.message || error)); }
    finally { b.disabled = false; }
  };
  const openChat = async (b, botId, chatId) => {
    b.disabled = true;
    try { const r = await orca.plugin.request('bot.openChat', { botId, chatId }, { timeoutMs: 30000 }); if (!r?.opened) toast(T.openFailed(r?.reason || '—')); }
    catch (error) { toast(T.openFailed(error?.message || error)); }
    finally { b.disabled = false; }
  };
  const askText = q => (q.text || q.title) + (q.more ? `（${T.moreAsks(q.more)}）` : '');
  const toggle = (set, key) => { if (set.has(key)) set.delete(key); else set.add(key); render(); };

  // ---------- project page ----------
  /** Rows of one project, in the shape the cards draw. */
  function model(p) {
    const rows = [];
    if (p.taskMode) {
      for (const t of p.folderTasks) rows.push({ kind: 'task', p, t, st: `t-${t.status}`, key: `task:${p.id}:${t.key}`, name: t.name, status: t.status, marked: t.marked });
      for (const w of p.agentsYou || []) rows.push(wsRow(p, w));
    } else for (const w of p.tasks) rows.push(wsRow(p, w));
    const ended = rows.filter(r => r.marked || r.status === 'ended');
    const look = rows.filter(r => ['you', 'done', 't-review'].includes(r.st) && !ended.includes(r));
    const doing = rows.filter(r => ['working', 't-working', 't-rework'].includes(r.st) && !ended.includes(r));
    const quiet = rows.filter(r => !look.includes(r) && !doing.includes(r) && !ended.includes(r));
    return { rows, look, doing, quiet, ended, recent: p.recentDone || [] };
  }
  function wsRow(p, w) {
    const title = w.sessions?.[0]?.title;
    const generic = GENERIC.test(w.name) || w.name === '~' || w.name === p.name || /^[a-z0-9]+(?:[-_][a-z0-9]+)+-?$/i.test(w.name);
    const where = w.name === '~' ? T.personalFolder : GENERIC.test(w.name) ? T.branchNote(w.name) : w.kind === 'folder' ? T.folderNote(w.name) : T.branchNote(w.branch || w.name);
    const name = generic && title ? title : displayName(w.name);
    return { kind: 'ws', p, w, st: w.marked ? 't-ended' : w.status, key: w.id, name, where: generic && title ? where : '', status: w.status, marked: w.marked };
  }

  function renderProjects() {
    if (!projects && projectsError) { root.append(notice(T.projError, projectsError)); return; }
    if (!projects) { root.append(el('p', 'loading', T.loading)); return; }
    const botsLoading = bots === null;
    const questions = bots?.ok ? bots.bots.flatMap(b => b.questions.map(q => ({ b, q }))) : [];
    const youTotal = projects.counts.you + questions.length;
    const allEmpty = !projects.projects.length && !(bots?.ok && bots.bots.length);
    const youCard = botsLoading && !youTotal ? '…' : youTotal;
    const youSmall = botsLoading ? T.botsLoading : questions.length ? T.inclBots(questions.length) : '';
    root.append(stats([[youCard, T.pStats[0], 'you', youSmall], [projects.counts.working, T.pStats[1]], [projects.counts.done, projects.taskMode ? T.reviewCard : T.pStats[2]]]));
    if (allEmpty && !projects.endedCount && !botsLoading) { root.append(empty()); return; }
    // 等你处理: every waiting agent and every bot question, one line each, same total as the card.
    if (youTotal || botsLoading) {
      const box = el('section', 'attn');
      const head = el('div', 'attn-head'); head.append(ico('you'), el('span', '', T.attnP(youTotal))); box.append(head);
      for (const p of projects.projects) for (const w of [...p.tasks, ...(p.agentsYou || [])]) {
        if (w.status !== 'you' || w.marked) continue;
        box.append(attnItem(projectAvatar(p, 'sm'), displayName(w.name), T.agentWaits, `${displayName(p.name)} · ${when(T, w.lastActivityAt, projects.now)}`, button('btn you', T.go, b => go(b, w.id))));
      }
      for (const { b, q } of questions) box.append(attnItem(botAvatar(b, 'sm'), b.name, askText(q), q.since ? T.waited(duration(T, bots.now - q.since)) : '', button('btn you', T.openChat, btn => openChat(btn, b.id, q.chatId), 'chat')));
      if (botsLoading) box.append(attnItem(el('span', 'avatar sm ghost'), T.botsLoadingRow, '', '', el('span')));
      root.append(box);
    }
    if (settings.readTaskFolders !== true && !tipDismissed) root.append(taskTip());
    // controls
    const aside = el('div', 'aside');
    const range = el('select', 'select');
    for (const n of [7, 14, 30]) { const o = el('option', '', T.range(n)); o.value = String(n); o.selected = n === projects.rangeDays; range.append(o); }
    range.addEventListener('change', async () => { try { await orca.host.call('settings.set', { key: 'rangeDays', value: Number(range.value) }); } catch {} loadProjects(); });
    const check = (label, value, onChange) => { const l = el('label', 'check'); const c = el('input'); c.type = 'checkbox'; c.checked = value; c.addEventListener('change', () => onChange(c.checked)); l.append(c, label); return l; };
    aside.append(range, check(T.showEnded(projects.endedCount || 0), showEnded, v => { showEnded = v; loadProjects(); }));
    root.append(secTitle(T.progress, aside));
    const models = projects.projects.map(p => ({ p, m: model(p) }));
    const active = models.filter(x => x.m.look.length || x.m.doing.length || (showEnded && x.m.ended.length))
      .sort((a, b) => b.m.look.length - a.m.look.length || (b.p.lastActivityAt || 0) - (a.p.lastActivityAt || 0));
    const quiet = models.filter(x => !active.includes(x));
    const shown = [...active, ...(quietOpen ? quiet : [])];
    if (shown.length) {
      // Two columns when wide: each card goes to the shorter column, so no column is left empty.
      const cards = el('div', 'cards');
      const cols = document.body.classList.contains('wide') ? [el('div', 'col'), el('div', 'col')] : [cards];
      const heights = cols.map(() => 0);
      for (const x of shown) {
        const i = heights.indexOf(Math.min(...heights));
        cols[i].append(projectCard(x.p, x.m));
        heights[i] += 110 + 52 * (Math.min(x.m.look.length, LOOK_MAX) + Math.min(x.m.doing.length, DOING_MAX) + (x.m.recent || []).length) + (expandedIn(x) ? 120 : 0);
      }
      // The quiet projects' strip fills the shorter column instead of a row of its own.
      if (quiet.length && cols.length > 1) cols[heights.indexOf(Math.min(...heights))].append(quietStrip(quiet));
      if (cols.length > 1) cards.append(...cols);
      root.append(cards);
      if (quiet.length && cols.length === 1) root.append(quietStrip(quiet));
    } else if (quiet.length) root.append(quietStrip(quiet));
    root.append(el('div', 'foot-note', projects.taskMode ? T.taskLegend : T.legend));
    if (projects.truncated) root.append(el('div', 'foot-note', T.truncated));
  }

  const expandedIn = x => x.m.rows.some(r => expanded.has(r.key));

  function attnItem(avatar, who, what, meta, action) {
    const r = el('div', 'attn-item');
    const m = el('div', 'attn-main');
    const line = el('div', 'attn-who'); line.append(el('strong', '', who)); if (meta) line.append(el('span', 'attn-meta', meta));
    m.append(line); if (what) m.append(el('div', 'attn-what', what));
    r.append(avatar, m, action);
    return r;
  }

  function projectCard(p, m) {
    const card = el('article', 'card');
    card.style.setProperty('--accent', accentOf(p));
    const head = el('header', 'card-head');
    const title = el('div', 'card-title');
    title.append(el('h3', '', displayName(p.name)), el('p', 'card-line', T.cardLine(m.look.length, m.doing.length, p.lastActivityAt ? when(T, p.lastActivityAt, projects.now) : '')));
    head.append(projectAvatar(p, 'lg'), title);
    card.append(head);
    const section = (label, list, max, key) => {
      if (!list.length) return;
      const s = el('section', 'card-sec');
      s.append(el('h4', '', `${label} · ${list.length}`));
      const open = opened.has(`${p.id}:${key}`);
      for (const r of open ? list : list.slice(0, max)) s.append(...row(r));
      if (list.length > max) s.append(button('more', open ? T.showLess : T.moreRows(list.length - max), () => toggle(opened, `${p.id}:${key}`)));
      card.append(s);
    };
    section(T.secLook, m.look, LOOK_MAX, 'look');
    section(T.secDoing, m.doing, DOING_MAX, 'doing');
    if (showEnded) section(T.secEnded, m.ended, LOOK_MAX, 'ended');
    const recent = showEnded ? [] : m.recent;
    if (recent.length) {
      const s = el('section', 'card-sec done');
      s.append(el('h4', '', T.secDone));
      for (const t of recent) s.append(...row({ kind: 'task', p, t, st: 't-ended', key: `task:${p.id}:${t.key}`, name: t.name, status: 'ended' }));
      card.append(s);
    }
    if (m.quiet.length || p.earlier) {
      const counts = {};
      for (const r of m.quiet) { const k = r.kind === 'task' ? T.ts[r.status] : T.st[r.status]; counts[k] = (counts[k] || 0) + 1; }
      const parts = Object.entries(counts).map(([k, n]) => `${k} ${n}`);
      if (p.earlier) parts.push(T.earlierN(p.earlier));
      const open = opened.has(`${p.id}:quiet`);
      const foot = el('section', 'card-sec quiet');
      if (open) for (const r of m.quiet) foot.append(...row(r));
      if (m.quiet.length) foot.append(button('more', open ? T.showLess : `${T.secQuiet}：${parts.join(' · ')}`, () => toggle(opened, `${p.id}:quiet`)));
      else foot.append(el('span', 'more static', parts.join(' · ')));
      card.append(foot);
    }
    return card;
  }

  function row(r) {
    const isOpen = expanded.has(r.key);
    const line = el('div', `row s-${r.st}` + (isOpen ? ' open' : '') + (r.marked ? ' is-marked' : ''));
    const label = r.marked && r.kind === 'ws' ? T.ts.ended : r.kind === 'task' ? T.ts[r.status] : T.st[r.status];
    const time = r.kind === 'task' ? (r.status === 'stale' ? T.staleMeta(r.t.idleDays) : when(T, r.t.end, projects.now)) : when(T, r.w.lastActivityAt, projects.now);
    const main = el('div', 'row-main');
    const nm = el('div', 'row-name', r.name); nm.title = r.kind === 'task' ? r.t.dir : r.w.name;
    const meta = el('div', 'row-meta'); meta.append(el('span', `st-text s-${r.st}`, label), el('span', '', time));
    if (r.where) meta.append(el('span', '', r.where));
    if (r.marked) meta.append(el('span', '', T.hiddenTag));
    main.append(nm, meta);
    const act = el('div', 'row-act');
    if (r.kind === 'task') for (const kind of ['plan', 'report', 'review']) {
      const f = r.t.files.filter(x => x.kind === kind).sort((a, b) => b.mtime - a.mtime)[0];
      if (f) { const b = button(`file-btn k-${kind}`, T.fileKind[kind], () => showTaskFile(r.p, r.t, f.name), kind); b.title = f.name; act.append(b); }
    } else act.append(r.status === 'you' ? button('btn you', T.go, b => go(b, r.w.id)) : button('ghost-btn', T.cont, b => go(b, r.w.id), 'go'));
    line.append(ico(r.st), main, act);
    clickable(line, () => toggle(expanded, r.key));
    line.setAttribute('aria-expanded', String(isOpen));
    return isOpen ? [line, r.kind === 'task' ? taskDetail(r) : wsDetail(r)] : [line];
  }

  /** Mark done / restore: the person's own note, kept in plugin storage only. */
  function markButton(marked, payload, key) {
    const b = marked
      ? button('btn', T.unhide, async () => { await orca.plugin.request('task.restore', payload); loadProjects(); })
      : button('btn', T.hide, async () => { await orca.plugin.request('task.markDone', payload); expanded.delete(key); loadProjects(); }, 'review');
    b.title = marked ? T.restoreHint : T.markHint;
    return b;
  }

  function taskDetail({ p, t, marked }) {
    const d = el('div', 'detail');
    d.addEventListener('click', event => event.stopPropagation());
    const line = (label, value) => { const l = el('div', 'dl'); l.append(el('span', '', label), value); d.append(l); };
    const why = el('div', 'why'); basisText(t).split('\n').forEach(x => why.append(el('div', '', x)));
    line(T.why, why);
    line(T.dates, el('span', '', T.datesText(md(t.start || t.end), md(t.end))));
    if (t.files.length) {
      const list = el('div', 'task-files');
      for (const f of t.files) { const b = button('link file-link', '', () => showTaskFile(p, t, f.name)); b.append(el('span', 'file-kind', T.fileKind[f.kind]), el('span', '', f.name)); list.append(b); }
      line(T.files, list);
    }
    const foot = el('div', 'detail-foot');
    const plan = t.files.find(f => f.kind === 'plan') || t.files.at(-1);
    if (plan) foot.append(button('ghost-btn', T.cont, b => openTaskFile(b, p, t, plan.name), 'go'));
    const id = `task:${p.id}:${t.key}`;
    foot.append(markButton(marked, { taskId: id }, id));
    d.append(foot);
    return d;
  }

  function wsDetail({ w, marked }) {
    const d = el('div', 'detail');
    d.addEventListener('click', event => event.stopPropagation());
    const line = (label, value) => { const l = el('div', 'dl'); l.append(el('span', '', label), value); d.append(l); };
    if (w.branch) line(T.dBranch, el('span', '', w.branch));
    const ul = el('ul', 'sessions');
    for (const s of w.sessions || []) { const li = el('li'); if (s.title) li.append(el('span', '', s.title)); li.append(el('em', '', [s.agent, when(T, s.updatedAt, projects.now)].filter(Boolean).join(' · '))); ul.append(li); }
    line(T.dSess, w.sessions?.length ? ul : el('span', '', T.noSessions));
    const foot = el('div', 'detail-foot');
    foot.append(markButton(marked, { workspaceId: w.id }, w.id));
    d.append(foot);
    return d;
  }

  function quietStrip(list) {
    const s = el('section', 'quiet-strip');
    const head = el('div', 'quiet-head');
    head.append(el('span', '', T.otherProjects(list.length)), el('span', 'quiet-toggle', quietOpen ? T.showLess : T.expand));
    s.append(head);
    if (!quietOpen) {
      const people = el('div', 'quiet-people');
      for (const { p } of list) { const c = el('span', 'quiet-chip'); c.append(projectAvatar(p, 'xs'), el('span', '', displayName(p.name))); c.title = p.lastActivityAt ? T.last(when(T, p.lastActivityAt, projects.now)) : ''; people.append(c); }
      s.append(people);
    }
    clickable(s, () => { quietOpen = !quietOpen; render(); });
    return s;
  }

  function basisText(t) {
    const b = t.basis || {};
    const two = (a, c) => md(a) === md(c) ? [`${md(a)} ${hm(a)}`, `${md(c)} ${hm(c)}`] : [md(a), md(c)];
    const [ra, va] = b.code === 'reportNewer' ? two(b.reportAt, b.reviewAt) : [];
    let text = b.code === 'verdict' ? T.basis.verdict(b.file, b.line, b.text, b.final)
      : b.code === 'unclear' ? T.basis.unclear(b.file, b.line, b.text)
      : b.code === 'noVerdict' ? T.basis.noVerdict(b.file)
      : b.code === 'reportNewer' ? T.basis.reportNewer(b.report, ra, b.review, va)
      : b.code === 'reportOnly' ? T.basis.reportOnly(b.report)
      : b.code === 'planOnly' ? (b.note ? T.basis.planNote(b.note) : T.basis.planOnly)
      : b.code === 'filesAfterPlan' ? T.basis.filesAfterPlan
      : b.code === 'override' ? T.basis.override(b.value)
      : b.code === 'marked' ? T.basis.marked(md(b.at), T.ts[b.prev] || b.prev)
      : T.basis.noFiles;
    if (b.stale) text = `${T.basis.stale(b.stale.days, T.ts[b.stale.prev] || b.stale.prev)}\n${text}`;
    return text;
  }

  async function openTaskFile(b, p, t, file) {
    b.disabled = true;
    try { const r = await orca.plugin.request('task.openFile', { projectId: p.id, key: t.key, file }); if (!r?.opened) toast(T.openFailed(r?.reason || '—')); }
    catch (error) { toast(T.openFailed(error?.message || error)); }
    finally { b.disabled = false; }
  }
  const preview = el('aside', 'preview');
  document.addEventListener('keydown', event => { if (event.key === 'Escape') preview.remove(); });
  async function showTaskFile(p, t, file) {
    const bar = el('div', 'preview-bar');
    const title = el('strong', '', `${t.name} · ${file}`); title.title = `${t.dir}/${file}`;
    bar.append(title, button('btn', T.openInOrca, b => openTaskFile(b, p, t, file), 'go'), button('btn', T.close, () => preview.remove()));
    const body = el('div', 'preview-body', T.loading);
    preview.replaceChildren(bar, body);
    document.body.append(preview);
    try {
      const r = await orca.plugin.request('task.file', { projectId: p.id, key: t.key, file });
      if (!body.isConnected) return;
      body.replaceChildren();
      if (!r?.ok) { body.textContent = T.previewFailed(r?.reason || '—'); return; }
      if (r.truncated) body.append(el('p', 'foot-note', T.previewTruncated));
      if (r.kind === 'markdown') renderMarkdown(body, r.content, (tag, text, cls) => el(tag, cls, text)); else body.append(el('pre', '', r.content));
    } catch (error) { body.textContent = T.previewFailed(error?.message || error); }
  }

  function taskTip() {
    const tip = el('div', 'task-tip');
    const text = el('div', 'tip-text');
    text.append(el('strong', '', T.tipTitle));
    const folders = el('input', 'tip-folders'); folders.type = 'text';
    folders.value = settings.taskFolders || 'tasks, knowledge-base/tasks, docs/tasks';
    folders.setAttribute('aria-label', T.tipBody);
    const body = el('label', 'tip-body'); body.append(el('span', '', T.tipBody), folders);
    text.append(body);
    const actions = el('div', 'tip-actions');
    actions.append(
      button('btn primary', T.tipOn, async b => {
        b.disabled = true; b.textContent = T.tipSaving;
        try {
          const value = folders.value.trim();
          if (value && value !== (settings.taskFolders || '')) await orca.host.call('settings.set', { key: 'taskFolders', value });
          await orca.host.call('settings.set', { key: 'readTaskFolders', value: true });
          settings = (await orca.host.call('settings.get')).settings || settings;
        } catch (error) { toast(T.openFailed(error?.message || error)); }
        loadProjects();
      }),
      button('ghost-btn', T.tipOff, async () => { tipDismissed = true; render(); try { await orca.host.call('storage.set', { key: 'taskTipDismissed', value: true }); } catch {} }));
    tip.append(svgIcon('review'), text, actions);
    return tip;
  }

  // ---------- bot page ----------
  function renderBots() {
    if (!bots) { root.append(el('p', 'loading', T.loading)); return; }
    if (!bots.ok) {
      const n = notice(T.botError, `${T.botErrorHelp}\n${bots.error || ''}`);
      const r = el('div', 'row-end'); r.append(button('btn', T.refresh, () => { bots = null; render(); loadBots(true); })); n.append(r);
      root.append(n); return;
    }
    const { totals } = bots;
    root.append(stats([[totals.questions, T.bStats[0], 'you'], [totals.busy, T.bStats[1]], [totals.weekDone, T.bStats[2], '', T.vsLast(totals.weekDone - totals.lastWeekDone)]]));
    if (!bots.bots.length) { root.append(el('p', 'notice', T.noBots)); return; }
    const you = bots.bots.filter(b => b.group === 'you'), busy = bots.bots.filter(b => b.group === 'busy'), idle = bots.bots.filter(b => b.group === 'idle');
    if (you.length) {
      root.append(secTitle(`${T.gYou} · ${you.length}`));
      const list = el('div', 'bot-list');
      for (const b of you) list.append(botCard(b, 'you'));
      root.append(list);
    }
    if (busy.length) {
      root.append(secTitle(`${T.gBusy} · ${busy.length}`));
      const grid = el('div', 'bot-grid');
      for (const b of busy) grid.append(botCard(b, 'busy'));
      root.append(grid);
    }
    if (idle.length) {
      const s = el('section', 'quiet-strip');
      const extra = T.idleHint({ ...totals.idleBreakdown, idle: 0 });
      const head = el('div', 'quiet-head'); head.append(el('span', '', T.idleLine(idle.length, extra)), el('span', 'quiet-toggle', idleOpen ? T.showLess : T.expand)); s.append(head);
      if (!idleOpen) { const people = el('div', 'quiet-people'); for (const b of idle) { const c = el('span', 'quiet-chip'); c.append(botAvatar(b, 'xs'), el('span', '', b.name)); people.append(c); } s.append(people); }
      clickable(s, () => { idleOpen = !idleOpen; render(); });
      root.append(s);
      if (idleOpen) { const grid = el('div', 'bot-grid'); for (const b of idle) grid.append(botCard(b, 'idle')); root.append(grid); }
    }
  }

  function botCard(b, kind) {
    const card = el('article', `bot-card ${kind}` + (expandedBots.has(b.id) ? ' open' : ''));
    const top = el('div', 'bot-top');
    const main = el('div', 'bot-main');
    const name = el('div', 'bot-name'); name.append(el('strong', '', b.name));
    if (kind === 'you') {
      const q = b.questions[0];
      if (q.since) name.append(el('span', 'bot-meta', T.waited(duration(T, bots.now - q.since))));
      main.append(name, el('div', 'bot-q', q.text || q.title));
      const extra = [q.more ? T.moreAsks(q.more) : '', b.questions.length > 1 ? T.moreQ(b.questions.length - 1).replace(/^[（( ]+|[）)]$/g, '') : ''].filter(Boolean).join(' · ');
      if (extra) main.append(el('div', 'bot-meta', extra));
      top.append(botAvatar(b, 'lg'), main, button('btn you', T.openChat, btn => openChat(btn, b.id, q.chatId), 'chat'));
    } else {
      const doing = el('div', 'bot-doing');
      doing.append(chip(b.state, T.st[b.state]), el('span', 'bot-doing-text', b.doing?.title || T.noneDoing));
      main.append(name, doing);
      if (b.doing?.at) main.append(el('div', 'bot-meta', when(T, b.doing.at, bots.now)));
      const wk = el('div', 'bot-week'); wk.append(el('strong', '', b.weekDone), el('span', '', T.weekLabel), spark(b.spark));
      top.append(botAvatar(b, 'md'), main, wk);
    }
    card.append(top);
    clickable(top, () => toggle(expandedBots, b.id));
    if (expandedBots.has(b.id)) card.append(botDetail(b));
    return card;
  }

  /** Average time from taken to done: minutes or hours under a day, else days. */
  function avgText(b) {
    const ms = b.avgMs ?? (b.avgDays == null ? null : b.avgDays * 86400000);
    if (ms == null) return '—';
    if (ms < 3600000) return T.inMinutes(Math.max(1, Math.round(ms / 60000)));
    if (ms < 86400000) return T.inHours(Math.round(ms / 360000) / 10);
    return T.days(Math.round(ms / 8640000) / 10);
  }

  function botDetail(b) {
    const d = el('div', 'bot-detail');
    d.addEventListener('click', event => event.stopPropagation());
    const c1 = el('div', 'bd-col'), c2 = el('div', 'bd-col'), c3 = el('div', 'bd-col');
    const score = el('div', 'score');
    const main = el('div', 'score-main'); main.append(el('strong', '', b.weekDone), el('span', '', T.doneWeek), el('em', '', T.vs(b.weekDone - b.lastWeekDone)));
    const sw = el('div', 'spark-wrap'); sw.append(spark(b.spark, 'big'), el('span', '', T.days7));
    score.append(main, sw); c1.append(score);
    const sub = el('div', 'score-sub');
    const kv = (k, v) => { const s = el('span'); s.append(`${k} `, el('b', '', v)); sub.append(s); };
    kv(T.avg, avgText(b));
    const next = b.schedules.nextRunAt && b.schedules.nextRunAt > Date.now() ? b.schedules.nextRunAt : null;
    if (!b.schedules.count) sub.append(el('span', '', T.noSched));
    else if (next) kv(T.sched, upcoming(T, next, Date.now()));
    else sub.append(el('span', '', T.schedCount(b.schedules.count)));
    kv(T.cancel, b.canceled30);
    c1.append(sub);
    c2.append(el('h4', '', T.openItems(b.open.length)));
    if (b.open.length) { const ul = el('ul', 'items'); for (const o of b.open.slice(0, 5)) { const li = el('li'); li.append(chip(o.status), el('span', '', o.title), el('time', '', when(T, o.at, bots.now))); ul.append(li); } c2.append(ul); }
    else c2.append(el('div', 'foot-note', T.noItems));
    c3.append(el('h4', '', T.recentDone));
    if (b.recentDone.length) { const ul = el('ul', 'items done'); for (const r of b.recentDone) { const li = el('li'); li.append(el('time', '', md(r.closedAt)), el('span', '', r.title)); ul.append(li); } c3.append(ul); }
    else c3.append(el('div', 'foot-note', '—'));
    if (b.group !== 'you') { const actions = el('div', 'detail-foot'); actions.append(button('ghost-btn', T.openChat, btn => openChat(btn, b.id, b.questions[0]?.chatId || null), 'chat')); c2.append(actions); }
    d.append(c1, c2, c3);
    return d;
  }

  function notice(title, text) {
    const n = el('div', 'notice'); n.append(el('strong', '', title));
    for (const lineText of String(text || '').split('\n').filter(Boolean)) n.append(el('div', '', lineText));
    return n;
  }

  function empty() {
    const e = el('div', 'empty');
    e.insertAdjacentHTML('afterbegin', '<svg class="empty-art" viewBox="0 0 160 110" aria-hidden="true"><rect x="22" y="30" width="116" height="70" rx="12" class="ea-back"/><path d="M22 42a12 12 0 0112-12h28l10 10h54a12 12 0 0112 12v36a12 12 0 01-12 12H34a12 12 0 01-12-12z" class="ea-front"/><rect x="44" y="58" width="52" height="7" rx="3.5" class="ea-line"/><rect x="44" y="72" width="34" height="7" rx="3.5" class="ea-line soft"/><circle cx="122" cy="22" r="5" class="ea-dot"/><path d="M134 40l3 6 6 3-6 3-3 6-3-6-6-3 6-3z" class="ea-spark"/></svg>');
    e.append(el('h2', '', T.emptyH), el('p', '', T.emptyP));
    const ol = el('ol', 'steps'); T.emptyL.forEach(t => ol.append(el('li', '', t))); e.append(ol);
    const r = el('div', 'row-end'); r.append(button('btn', T.refresh, () => refreshAll(true))); e.append(r);
    return e;
  }

  // ---------- frame ----------
  function render() {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
    document.body.classList.toggle('wide', window.innerWidth >= 760);
    document.body.classList.toggle('narrow', window.innerWidth < 360);
    $('h1').textContent = T.title;
    $('updated').textContent = lastLoaded ? T.updated(hm(lastLoaded)) : '';
    const tp = $('t-projects'), tb = $('t-bots');
    tp.textContent = T.tabP; tb.textContent = T.tabB;
    tp.classList.toggle('on', view === 'projects'); tb.classList.toggle('on', view === 'bots');
    tp.setAttribute('aria-selected', String(view === 'projects')); tb.setAttribute('aria-selected', String(view === 'bots'));
    if (bots?.ok && bots.totals.questions) tb.append(el('span', 'tab-badge', `! ${bots.totals.questions}`));
    const y = window.scrollY;
    root.replaceChildren();
    if (view === 'bots') renderBots(); else renderProjects();
    window.scrollTo(0, y);
  }
  async function selectView(next) { view = next; render(); try { await orca.host.call('storage.set', { key: 'view', value: view }); } catch {} }
  $('t-projects').addEventListener('click', () => selectView('projects'));
  $('t-bots').addEventListener('click', () => selectView('bots'));
  let resizeTimer;
  window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(render, 120); });
  let changeTimer;
  const soon = () => { clearTimeout(changeTimer); changeTimer = setTimeout(() => { if (!loadingProjects) loadProjects(); if (!loadingBots) loadBots(); }, 1500); };
  try { orca.on('agent.status.changed', soon); } catch {}
  orca.settings?.onDidChange?.(async () => {
    try { settings = (await orca.host.call('settings.get')).settings || {}; } catch {}
    lang = pickLang(settings.language, orca.locale); T = STRINGS[lang];
    loadProjects();
  });
  setInterval(() => { if (!loadingProjects) loadProjects(); if (!loadingBots) loadBots(); }, 60000);
  render();
  loadAvatars();
  await refreshAll(false);
}
