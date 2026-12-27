// Task folders (opt-in): <project>/<task folder>/<one folder per task>/ with plan, report and
// review files. Everything here is read-only and stays inside the configured folders: absolute
// paths, `..` and symbolic links that lead elsewhere are refused.
import { lstat, readdir, readFile, realpath, stat } from 'node:fs/promises';
import { isAbsolute, join, relative } from 'node:path';

export const TASK_DEFAULTS = {
  taskFolders: 'tasks, knowledge-base/tasks, docs/tasks',
  planFiles: '01-plan.md, plan.md',
  reportFiles: '02-report*.md, report*.md',
  reviewFiles: '03-review*.md, review*.md',
  staleDays: 7
};

const DAY = 86400000;
const MAX_TASKS = 400;
const MAX_WALK = 400;
const MAX_READ = 1024 * 1024;
const SLACK = 60000; // file times closer than a minute count as the same moment

export const splitList = value => String(value ?? '').split(/[,，\n]/).map(s => s.trim()).filter(Boolean).slice(0, 12);

/** A task folder setting, relative to the project: no absolute paths, no `~`, no `..`. */
export function safeFolder(value) {
  const raw = String(value ?? '').trim();
  if (!raw || raw.includes('\0') || isAbsolute(raw) || /^[a-zA-Z]:/.test(raw) || raw.startsWith('~') || raw.startsWith('\\')) return null;
  const parts = raw.split(/[\\/]+/).filter(p => p && p !== '.');
  if (!parts.length || parts.some(p => p === '..')) return null;
  return parts.join('/');
}

/** A file-name pattern: one name, `*` and `?` allowed, no folders. */
export function safePattern(value) {
  const p = String(value ?? '').trim();
  if (!p || /[\\/]/.test(p) || p.includes('..') || p.includes('\0')) return null;
  return p;
}

export function globMatch(name, pattern) {
  const re = new RegExp(`^${pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')}$`, 'i');
  return re.test(name);
}

export function taskConfig(settings = {}) {
  const pick = (key, fn) => splitList(settings[key] ?? TASK_DEFAULTS[key]).map(fn).filter(Boolean);
  const staleDays = Number(settings.staleDays);
  return {
    folders: [...new Set(pick('taskFolders', safeFolder))],
    plan: pick('planFiles', safePattern),
    report: pick('reportFiles', safePattern),
    review: pick('reviewFiles', safePattern),
    staleDays: Number.isFinite(staleDays) && staleDays >= 1 && staleDays <= 365 ? Math.round(staleDays) : TASK_DEFAULTS.staleDays
  };
}

export function fileKind(name, cfg) {
  if (cfg.review.some(p => globMatch(name, p))) return 'review';
  if (cfg.report.some(p => globMatch(name, p))) return 'report';
  if (cfg.plan.some(p => globMatch(name, p))) return 'plan';
  return null;
}

// ---------- reading a review's conclusion ----------

const ZH_LINE = /^\s*(?:[-*+>]\s+)?(?:#{1,6}\s*)?(?:\*\*|__)?\s*(最终|复验|本轮|总体|验收|第\s*[0-9一二三四五六七八九十]+\s*轮)?\s*结论(?:更新)?\s*(?:\*\*|__)?\s*[：:]\s*(.+)$/;
const EN_LINE = /^\s*(?:[-*+>]\s+)?(?:#{1,6}\s*)?(?:\*\*|__)?\s*(final\s+)?(?:verdict|conclusion|outcome|review result)\s*(?:\*\*|__)?\s*[:：]\s*(.+)$/i;

/** Every conclusion line, in file order. Table rows and code blocks are skipped. */
export function conclusionLines(text) {
  const out = [];
  let fence = false;
  String(text ?? '').split(/\r?\n/).forEach((line, index) => {
    if (/^\s*(```|~~~)/.test(line)) { fence = !fence; return; }
    if (fence || line.trim().startsWith('|')) return;
    const m = ZH_LINE.exec(line) || EN_LINE.exec(line);
    if (!m || !m[2].replace(/[*_`\s]/g, '')) return;
    out.push({ line: index + 1, final: /^(最终|final)/i.test(m[1] || ''), text: m[2].replace(/[*_`]/g, '').trim() });
  });
  return out;
}

const NEGATED = /(不|无需|不用|不需要|无须|不必|免|没有|毋须|别)\s*$/;
const NEGATED_EN = /\b(no|not|without|never|no need (?:for|to)|don'?t need(?: to)?|doesn'?t need(?: to)?)\s+(?:\w+\s+)?$/i;

const lastIndex = (re, t) => { let i = -1; for (const m of t.matchAll(re)) i = m.index; return i; };

/** "返工 1 轮后", "返工后通过", "经返工", "返工过": rework that already happened. "需返工一轮后再验" is not. */
function pastRework(t, index, length) {
  const before = t.slice(Math.max(0, index - 4), index);
  const after = t.slice(index + length, index + length + 12);
  if (/(需|需要|要|请|必须|应|得)\s*$/.test(before)) return false;
  if (/(经|经过)\s*$/.test(before) || /^过/.test(after)) return true;
  const m = /^\s*(?:[0-9一二两三四五六七八九十]+\s*(?:轮|次|遍))?\s*之?后/.exec(after);
  return Boolean(m) && !/^\s*(再|重新|复验|重验|提交|验收)/.test(after.slice(m[0].length));
}

/**
 * pass | rework | unclear. Unclear wins whenever the wording is partial, still waiting on
 * someone, or says the task was stopped: a wrong status is worse than "has a review".
 */
export function judgeConclusion(raw) {
  const t = String(raw ?? '').replace(/[*_`]/g, '');
  if (/(停掉|停止|停了|停下|中途停|放弃|撤换|关闭|终止|取消|作废|暂停|搁置|没做完|未做完|没有做完)/.test(t)) return 'unclear';
  if (/(等用户|待用户|等待用户|等主人|待主人|待确认|等确认|才算完成|待复验|等待复验|待定|上线后)/.test(t)) return 'unclear';
  if (/\b(pending|awaiting|waiting (?:for|on)|to be confirmed|on hold|abandon(?:ed)?|cancel(?:l?ed)?|superseded)\b/i.test(t)) return 'unclear';
  // Where the conclusion asks for rework now. Negated ("不返工"), denied ("不是…不通过") and past
  // rework ("返工 1 轮后通过", "经返工", "passed after 1 rework round") do not count.
  const hits = [];
  for (const m of t.matchAll(/不通过|未通过|没通过|没有通过|不予通过|没能通过/g)) if (!/(不是|并非|并不是|不算)[^，。；,;]{0,6}$/.test(t.slice(Math.max(0, m.index - 10), m.index))) hits.push(m.index);
  for (const m of t.matchAll(/返工|重做/g)) if (!NEGATED.test(t.slice(Math.max(0, m.index - 4), m.index)) && !pastRework(t, m.index, m[0].length)) hits.push(m.index);
  for (const m of t.matchAll(/\b(fail(?:ed|s)?|reject(?:ed)?|changes requested|not (?:passed|approved|accepted))\b/gi)) hits.push(m.index);
  for (const m of t.matchAll(/\b(rework|redo)\b/gi)) if (!NEGATED_EN.test(t.slice(Math.max(0, m.index - 24), m.index)) && !/\bafter\s+(?:(?:a|an|one|two|three|\d+)\s+)?(?:round\s+of\s+)?$/i.test(t.slice(Math.max(0, m.index - 24), m.index))) hits.push(m.index);
  if (hits.length) {
    // "第 1 轮通过，第 2 轮需返工" is rework. A pass in a later round after the rework ("第 1 轮返工，
    // 第 2 轮通过") is probably history, but not certainly: say so instead of guessing. A pass of
    // something else in the same breath ("不通过。脚本检查全部通过，但……") does not soften it.
    const lastPass = Math.max(lastIndex(/(?<!(?:不|未|没|没有|部分|基本|不予))通过/g, t), lastIndex(/\b(pass(?:ed)?|approved|accepted|lgtm)\b/gi, t));
    const lastHit = Math.max(...hits);
    const between = t.slice(lastHit, Math.max(lastHit, lastPass));
    const laterRound = /(第\s*[0-9一二两三四五六七八九十]+\s*轮|复验|再次|重新|最终|后)/.test(between) || /\b(round|re-?review|then|finally|after|later)\b/i.test(between);
    return lastPass > lastHit && laterRound ? 'unclear' : 'rework';
  }
  if (/(部分通过|基本通过|基本达到|基本完成|有条件通过|大部分通过|通过一部分|通过了一部分|一部分通过)/.test(t) || /\b(partial(?:ly)?|mostly|conditional(?:ly)?)\b/i.test(t)) return 'unclear';
  if (/(?<!(?:不|未|没|没有|部分|基本|不予))通过/.test(t) || /\b(pass(?:ed)?|approved|accepted|lgtm)\b/i.test(t)) return 'pass';
  return 'unclear';
}

/** The conclusion that counts: the last "最终结论 / Final verdict" if any, else the last one. */
export function readVerdict(text) {
  const lines = conclusionLines(text);
  if (!lines.length) return null;
  const finals = lines.filter(l => l.final);
  const chosen = (finals.length ? finals : lines).at(-1);
  return { verdict: judgeConclusion(chosen.text), line: chosen.line, text: chosen.text.slice(0, 120), count: lines.length, final: chosen.final };
}

/**
 * What a plan says about its own status: `status:` in front matter, or a "状态：/ Status:" line
 * near the top. Only unambiguous values change the status; anything waiting ("待…/等…") or
 * prose is kept as a note for the "why" line and changes nothing.
 * @returns {{ override: string|null, note: string }|null}
 */
export function planStatus(text) {
  const src = String(text ?? '');
  const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(src);
  const head = (front ? front[1] : src.split(/\r?\n/).slice(0, 15).join('\n'));
  const m = /^\s*(?:[-*]\s*)?(?:\*\*|__)?\s*(?:status|状态)\s*(?:\*\*|__)?\s*[:：]\s*(.+?)\s*$/im.exec(head);
  if (!m) return null;
  const note = m[1].replace(/[*_`"']/g, '').trim();
  const first = note.split(/[（(，。；,;]/)[0].trim();
  let override = null;
  if (!/[待等未没]/.test(first) && !/\b(pending|waiting|awaiting|not)\b/i.test(first)) {
    if (/^(已结束|已完成|已关闭|已取代|已作废|已废弃|已撤销|结束|完成|关闭)/.test(first) || /^(done|closed|complete|completed|finished|superseded|cancell?ed)\b/i.test(first)) override = 'ended';
    else if (/^(搁置|暂停|已暂停|挂起)/.test(first) || /^(paused|on hold)\b/i.test(first)) override = 'stale';
    else if (/^(进行中|执行中|开发中)/.test(first) || /^(in progress|in-progress|doing|active)\b/i.test(first)) override = 'working';
    else if (/^(待验收)/.test(first) || /^review\b/i.test(first)) override = 'review';
  }
  return { override, note: note.slice(0, 80) };
}

/** Kept for callers that only want the override. */
export const planOverride = text => planStatus(text)?.override ?? null;

// ---------- status ----------

/**
 * @param {{kind:'plan'|'report'|'review', name:string, mtime:number}[]} files  recognised files
 * @param {number} newestOther  newest time of anything else in the folder (0 when nothing)
 * @param {number} end  newest time of anything in the folder
 */
export function taskStatus({ files, newestOther = 0, end, verdict = null, override = null, planNote = '', now, staleDays = 7 }) {
  const newest = kind => files.filter(f => f.kind === kind).sort((a, b) => b.mtime - a.mtime)[0] || null;
  const plan = newest('plan'), report = newest('report'), review = newest('review');
  let status, basis;
  if (override) { status = override; basis = { code: 'override', value: planNote || override }; }
  else if (review) {
    if (report && report.mtime > review.mtime + SLACK) { status = 'review'; basis = { code: 'reportNewer', report: report.name, reportAt: report.mtime, review: review.name, reviewAt: review.mtime }; }
    else if (verdict?.verdict === 'pass') { status = 'ended'; basis = { code: 'verdict', file: review.name, line: verdict.line, text: verdict.text, final: Boolean(verdict.final) }; }
    else if (verdict?.verdict === 'rework') { status = 'rework'; basis = { code: 'verdict', file: review.name, line: verdict.line, text: verdict.text, final: Boolean(verdict.final) }; }
    else { status = 'reviewed'; basis = verdict ? { code: 'unclear', file: review.name, line: verdict.line, text: verdict.text } : { code: 'noVerdict', file: review.name }; }
  } else if (report) { status = 'review'; basis = { code: 'reportOnly', report: report.name }; }
  else if (plan) {
    if (newestOther > plan.mtime + SLACK) { status = 'working'; basis = { code: 'filesAfterPlan' }; }
    else { status = 'planned'; basis = { code: 'planOnly', note: planNote || '' }; }
  } else { status = 'files'; basis = { code: 'noFiles' }; }
  const idleDays = Math.floor((now - end) / DAY);
  if (['planned', 'working', 'rework', 'review', 'files'].includes(status) && override !== status && idleDays >= staleDays) {
    basis = { ...basis, stale: { days: idleDays, prev: status } };
    status = 'stale';
  }
  return { status, basis, idleDays };
}

export const displayName = folder => folder.replace(/^\d{4}-\d{2}-\d{2}[-_ ]*/, '') || folder;
const datePrefix = folder => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(folder); return m ? new Date(+m[1], +m[2] - 1, +m[3]).getTime() : null; };

// ---------- file system (read-only) ----------

const inside = (root, path) => { const r = relative(root, path); return r !== '' && !r.startsWith('..') && !isAbsolute(r); };

/** Resolves a configured task folder to a real directory inside the project, or null. */
export async function resolveTaskRoot(projectReal, folder) {
  const safe = safeFolder(folder);
  if (!safe) return null;
  const candidate = join(projectReal, safe);
  const real = await realpath(candidate).catch(() => null);
  if (!real || !inside(projectReal, real)) return null;
  const st = await stat(real).catch(() => null);
  return st?.isDirectory() ? real : null;
}

async function newestIn(dir, depth, budget) {
  let newest = 0;
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
  for (const e of entries) {
    if (budget.left-- <= 0) break;
    if (e.isSymbolicLink() || e.name.startsWith('.')) continue;
    const path = join(dir, e.name);
    if (e.isFile()) { const st = await lstat(path).catch(() => null); if (st) newest = Math.max(newest, st.mtimeMs); }
    else if (e.isDirectory() && depth > 0) newest = Math.max(newest, await newestIn(path, depth - 1, budget));
  }
  return newest;
}

async function readInside(root, path, limit = MAX_READ) {
  const st = await lstat(path).catch(() => null);
  if (!st || !st.isFile() || st.isSymbolicLink()) return null;
  const real = await realpath(path).catch(() => null);
  if (!real || !inside(root, real)) return null;
  if (st.size > limit) return { text: (await readFile(real)).subarray(0, limit).toString('utf8'), truncated: true };
  return { text: await readFile(real, 'utf8'), truncated: false };
}

/** One task folder → its row. */
export async function readTask(root, folderRel, name, cfg, now) {
  const dir = join(root, name);
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => null);
  if (!entries) return null;
  const files = [];
  let newestOther = 0;
  for (const e of entries) {
    if (e.isSymbolicLink() || e.name.startsWith('.')) continue;
    const path = join(dir, e.name);
    const kind = e.isFile() ? fileKind(e.name, cfg) : null;
    if (kind) { const st = await lstat(path).catch(() => null); if (st) files.push({ kind, name: e.name, mtime: st.mtimeMs }); }
    else if (e.isFile()) { const st = await lstat(path).catch(() => null); if (st) newestOther = Math.max(newestOther, st.mtimeMs); }
    else if (e.isDirectory()) newestOther = Math.max(newestOther, await newestIn(path, 1, { left: MAX_WALK }));
  }
  const dirStat = await lstat(dir).catch(() => null);
  const end = Math.max(newestOther, ...files.map(f => f.mtime)) || dirStat?.mtimeMs || now;
  const review = files.filter(f => f.kind === 'review').sort((a, b) => b.mtime - a.mtime)[0];
  const verdict = review ? readVerdict((await readInside(root, join(dir, review.name)))?.text) : null;
  const plan = files.filter(f => f.kind === 'plan').sort((a, b) => b.mtime - a.mtime)[0];
  const said = plan ? planStatus((await readInside(root, join(dir, plan.name), 8192))?.text) : null;
  const { status, basis, idleDays } = taskStatus({ files, newestOther, end, verdict, override: said?.override || null, planNote: said?.note || '', now, staleDays: cfg.staleDays });
  const order = { plan: 0, report: 1, review: 2 };
  return {
    key: `${folderRel}/${name}`,
    folder: folderRel,
    dir: name,
    name: displayName(name),
    status, basis, idleDays,
    start: datePrefix(name) ?? (files.length ? Math.min(...files.map(f => f.mtime)) : end),
    end,
    files: files.sort((a, b) => order[a.kind] - order[b.kind] || a.mtime - b.mtime).map(f => ({ kind: f.kind, name: f.name, mtime: f.mtime }))
  };
}

/** All tasks of one project, from every configured folder that exists inside it. */
export async function scanProject(projectPath, cfg, now) {
  const projectReal = await realpath(projectPath).catch(() => null);
  if (!projectReal) return { folders: [], tasks: [] };
  const folders = [], tasks = [];
  for (const folder of cfg.folders) {
    const root = await resolveTaskRoot(projectReal, folder);
    if (!root) continue;
    folders.push(folder);
    const entries = await readdir(root, { withFileTypes: true }).catch(() => []);
    for (const e of entries) {
      if (tasks.length >= MAX_TASKS) break;
      if (e.isSymbolicLink() || !e.isDirectory() || e.name.startsWith('.')) continue;
      const task = await readTask(root, folder, e.name, cfg, now);
      if (task) tasks.push(task);
    }
  }
  return { folders, tasks };
}

/** Reads one listed file of one task, for the preview. Anything not listed is refused. */
export async function readTaskFile(projectPath, cfg, key, fileName) {
  const projectReal = await realpath(projectPath).catch(() => null);
  if (!projectReal) return { ok: false, reason: 'project_missing' };
  const parts = String(key ?? '').split('/');
  const dirName = parts.pop();
  const folder = parts.join('/');
  if (!cfg.folders.includes(folder) || !dirName || dirName === '..' || dirName.includes('\\')) return { ok: false, reason: 'not_listed' };
  const root = await resolveTaskRoot(projectReal, folder);
  if (!root) return { ok: false, reason: 'not_listed' };
  const entries = await readdir(root, { withFileTypes: true }).catch(() => []);
  const entry = entries.find(e => e.name === dirName);
  if (!entry || entry.isSymbolicLink() || !entry.isDirectory()) return { ok: false, reason: 'not_listed' };
  const name = String(fileName ?? '');
  if (!safePattern(name) || name.includes('*') || !fileKind(name, cfg)) return { ok: false, reason: 'not_listed' };
  const read = await readInside(root, join(root, dirName, name));
  if (!read) return { ok: false, reason: 'not_listed' };
  return { ok: true, name, kind: /\.(md|markdown)$/i.test(name) ? 'markdown' : 'text', content: read.text, truncated: read.truncated, path: join(root, dirName, name) };
}
