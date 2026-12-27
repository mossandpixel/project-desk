// The Releases tab reads one JSON file, the release list, whose path the person sets in Settings.
// Nothing else is read for it and nothing is written. The list is kept by people or a bot, so every
// field is optional, unknown fields are ignored and all text is passed on as plain text.
//
// Shape (any list may be empty or missing):
//   { "updated", "nextRoundup",
//     "sites":    [{ "project", "url", "liveVersion", "liveAt", "githubVersion", "note" }],
//     "pending":  [{ "project", "title", "from", "status": "ask|ready|wip", "statusText", "ref", "added", "link", "waitingOn" }],
//     "releases": [{ "at", "project", "version", "items": [], "by", "files", "check": "ok|fail|none", "checkText", "link" }] }
import { readFile, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, join, normalize, relative, sep } from 'node:path';

export { looksVersion, matchProject, needsYou, normalizeReleases, parseAt, safeUrl } from './release-list.mjs';

export const MAX_RELEASE_FILE = 2 * 1024 * 1024;

/** "~/x.json", "/a/x.json" or a quoted copy of either → an absolute path; anything else is refused. */
export function resolveListPath(raw, home = homedir()) {
  let text = typeof raw === 'string' ? raw.trim() : '';
  if (/^(["'“”‘’]).*\1$/.test(text) || /^[“‘].*[”’]$/.test(text)) text = text.slice(1, -1).trim();
  if (!text) return { ok: false, reason: 'not_set' };
  if (text === '~') return { ok: false, reason: 'not_file' };
  if (text.startsWith('~/') || text.startsWith('~\\')) text = join(home, text.slice(2));
  if (!isAbsolute(text)) return { ok: false, reason: 'not_absolute' };
  return { ok: true, path: normalize(text) };
}

/** Reads and parses the list. Never throws: a reason says what went wrong. */
export async function readReleaseFile(path, fs = { readFile, stat }) {
  let info;
  try { info = await fs.stat(path); }
  catch (error) { return { ok: false, reason: error?.code === 'ENOENT' || error?.code === 'ENOTDIR' ? 'missing' : 'unreadable', detail: error?.code || String(error?.message || error) }; }
  if (!info.isFile()) return { ok: false, reason: 'not_file' };
  if (info.size > MAX_RELEASE_FILE) return { ok: false, reason: 'too_large', detail: String(info.size) };
  let text;
  try { text = await fs.readFile(path, 'utf8'); }
  catch (error) { return { ok: false, reason: 'unreadable', detail: error?.code || String(error?.message || error) }; }
  let raw;
  try { raw = JSON.parse(text.replace(/^\uFEFF/, '')); }
  catch (error) { return { ok: false, reason: 'not_json', detail: String(error?.message || error).slice(0, 200) }; }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, reason: 'not_json', detail: 'not an object' };
  return { ok: true, raw, mtimeMs: info.mtimeMs, size: info.size };
}

/** The bot folder (~/.orca/bots/<folder>) that holds the list, or null. */
export function botFolderOf(path, botsDir = join(homedir(), '.orca', 'bots')) {
  const rel = relative(botsDir, dirname(path));
  if (!rel || rel.startsWith('..') || isAbsolute(rel)) return null;
  const folder = rel.split(sep)[0];
  return folder && folder !== '.' ? join(botsDir, folder) : null;
}

/** id of the bot whose folder holds the list (only `id` is taken from bot.json). */
export async function botIdOf(path, { botsDir, read = readFile } = {}) {
  const folder = botFolderOf(path, botsDir);
  if (!folder) return null;
  try {
    const raw = JSON.parse(await read(join(folder, 'bot.json'), 'utf8'));
    return typeof raw?.id === 'string' && raw.id ? raw.id : null;
  } catch { return null; }
}

export const fileName = path => basename(path || '');
