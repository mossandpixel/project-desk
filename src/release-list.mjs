// The release list as the Releases tab draws it: pure functions, no file access, so the panel's
// demo page can use them too. Reading the file is in releases.mjs.
const MAX_TEXT = 2000, MAX_ITEMS = 60, MAX_ROWS = 300;

export const str = v => (typeof v === 'string' ? v.trim().slice(0, MAX_TEXT) : typeof v === 'number' && Number.isFinite(v) ? String(v) : '');
const list = v => (Array.isArray(v) ? v.filter(x => x && typeof x === 'object' && !Array.isArray(x)).slice(0, MAX_ROWS) : []);

/** Only http and https addresses; anything else (javascript:, file:, data:, …) becomes null. */
export function safeUrl(v) {
  const text = str(v);
  if (!text) return null;
  try {
    const u = new URL(text);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : null;
  } catch { return null; }
}

/** "2026-03-18 11:05 merged" → its time (local) and the words after it; null when it starts otherwise. */
export function parseAt(v) {
  const text = str(v);
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?/.exec(text);
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0));
  if (Number.isNaN(d.getTime()) || d.getMonth() !== +m[2] - 1) return null;
  return { ms: d.getTime(), hasTime: m[4] != null, rest: text.slice(m[0].length).trim() };
}

/** Commit hashes, version numbers and pull request numbers read as versions; other words do not. */
export const looksVersion = v => /^[0-9a-f]{7,40}$/i.test(v) || /^v?\d+(\.\d+)+/i.test(v) || /#\d+/.test(v);
const OFF = /下架|下线|停用|关停|已关闭|taken down|offline|retired|shut ?down|archived/i;
const YOU = /等主人|等你|待你|waiting (on|for) you|needs? you/i;
const FAIL = new Set(['fail', 'failed', 'problem', 'bad', 'error']);

/** A pending entry waits on the person: status "ask", waitingOn "you", or words that say so. */
export function needsYou(p) {
  return p.status === 'ask' || /^(you|owner|me)$/i.test(p.waitingOn || '') || YOU.test(p.statusText || '');
}

/** Folds whitespace and case so "Northwind Store site" finds the Orca project "northwind store". */
const fold = s => String(s || '').toLowerCase().replace(/\s+/g, '');

/** The Orca project a list entry belongs to: same name, or the list name starts with it (longest wins). */
export function matchProject(name, projects) {
  const n = fold(name);
  if (!n) return null;
  let best = null;
  for (const p of projects || []) {
    const pn = fold(p?.name);
    if (!pn || pn === '~' || !n.startsWith(pn)) continue;
    if (!best || pn.length > fold(best.name).length) best = p;
  }
  return best ? { id: best.id, name: best.name } : null;
}

/** Turns whatever the file holds into the shape the tab draws. */
export function normalizeReleases(raw, { projects = [] } = {}) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const match = new Map();
  const project = name => {
    if (!match.has(name)) match.set(name, matchProject(name, projects));
    return match.get(name);
  };
  const releases = list(r.releases).map(x => {
    const at = parseAt(x.at);
    const check = FAIL.has(str(x.check).toLowerCase()) ? 'fail' : str(x.check).toLowerCase() === 'ok' ? 'ok' : 'none';
    return {
      project: str(x.project), at: str(x.at), atMs: at?.ms ?? null, hasTime: Boolean(at?.hasTime),
      version: str(x.version), versionLike: looksVersion(str(x.version)), items: (Array.isArray(x.items) ? x.items : [x.items]).map(str).filter(Boolean).slice(0, MAX_ITEMS),
      by: str(x.by), files: str(x.files), check, checkText: str(x.checkText), link: safeUrl(x.link)
    };
  }).sort((a, b) => (b.atMs ?? -Infinity) - (a.atMs ?? -Infinity) || b.at.localeCompare(a.at));
  const sites = list(r.sites).map(x => {
    const liveVersion = str(x.liveVersion), url = safeUrl(x.url), githubVersion = str(x.githubVersion);
    const at = parseAt(x.liveAt);
    const offline = OFF.test(liveVersion) && !looksVersion(liveVersion);
    const last = releases.find(rel => rel.project === str(x.project)) || null;
    return {
      project: str(x.project), url, liveVersion, versionLike: looksVersion(liveVersion), liveAt: str(x.liveAt),
      liveAtMs: at?.ms ?? null, hasTime: Boolean(at?.hasTime), liveAtRest: at?.rest || '',
      githubVersion, ahead: Boolean(githubVersion && liveVersion && githubVersion !== liveVersion && !offline),
      note: str(x.note), offline, lastCheck: last ? last.check : null
    };
  }).sort((a, b) => a.offline - b.offline);
  const pending = list(r.pending).map(x => {
    const p = {
      project: str(x.project), title: str(x.title), from: str(x.from), status: str(x.status).toLowerCase(),
      statusText: str(x.statusText), ref: str(x.ref), added: str(x.added), addedMs: parseAt(x.added)?.ms ?? null,
      link: safeUrl(x.link), waitingOn: str(x.waitingOn)
    };
    return { ...p, needsYou: needsYou(p) };
  });
  const next = parseAt(r.nextRoundup);
  const names = new Set([...sites, ...pending, ...releases].map(x => x.project).filter(Boolean));
  const projectsOf = {};
  for (const n of names) { const m = project(n); if (m) projectsOf[n] = m; }
  return {
    updated: str(r.updated), updatedMs: parseAt(r.updated)?.ms ?? null,
    next: str(r.nextRoundup) ? { text: str(r.nextRoundup), ms: next?.ms ?? null, hasTime: Boolean(next?.hasTime), rest: next?.rest || '' } : null,
    sites, pending, releases, projects: projectsOf
  };
}

