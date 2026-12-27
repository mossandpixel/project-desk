// Pictures for project and bot cards, read once and cached by the worker.
// - Project icons: `orca repo list` gives each project's icon and badge colour. Only embedded
//   images (data:image/…) under MAX_ICON are passed on; web addresses are never fetched.
// - Bot avatars: each bot folder's bot.json is read for its `avatar` (and `id` to match it to the
//   bot) and nothing else. A "mascot:B1" avatar is drawn from Orca's own picture, read from the
//   installed app at run time; it is not copied into this plugin.
import { readdir, readFile, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const MAX_ICON = 400 * 1024;
const MASCOT = /^mascot:([A-Z][0-9])$/;

export function appAssetDirs({ platform = process.platform, env = process.env, home = homedir() } = {}) {
  const rel = ['app.asar.unpacked', 'out', 'renderer', 'assets'];
  if (platform === 'darwin') return ['/Applications/Orca.app', join(home, 'Applications/Orca.app')].map(app => join(app, 'Contents/Resources', ...rel));
  if (platform === 'win32') return [env.LOCALAPPDATA && join(env.LOCALAPPDATA, 'Programs', 'orca', 'resources', ...rel)].filter(Boolean);
  return ['/opt/Orca/resources', '/usr/lib/orca/resources'].map(dir => join(dir, ...rel));
}

/** id and avatar of each bot folder; every other field of bot.json is dropped. */
export async function botAvatarFields(botsDir = join(homedir(), '.orca', 'bots')) {
  const out = [];
  for (const folder of await readdir(botsDir).catch(() => [])) {
    try {
      const raw = JSON.parse(await readFile(join(botsDir, folder, 'bot.json'), 'utf8'));
      if (typeof raw?.id === 'string') out.push({ id: raw.id, avatar: typeof raw.avatar === 'string' ? raw.avatar : null });
    } catch { /* not a bot folder */ }
  }
  return out;
}

/** Orca's mascot picture for "mascot:B1", as a data URL, or null when the app is not found. */
export function createMascots(dirs = appAssetDirs()) {
  let listing;
  const cache = new Map();
  return async avatar => {
    const code = MASCOT.exec(String(avatar ?? ''))?.[1];
    if (!code) return null;
    if (cache.has(code)) return cache.get(code);
    if (listing === undefined) {
      listing = null;
      for (const dir of dirs) { const files = await readdir(dir).catch(() => null); if (files) { listing = { dir, files }; break; } }
    }
    let src = null;
    const file = listing?.files.find(f => new RegExp(`^${code}-[A-Za-z0-9_-]+\\.svg$`).test(f));
    if (file) {
      const path = join(listing.dir, file);
      const size = (await stat(path).catch(() => null))?.size ?? Infinity;
      if (size < 200 * 1024) src = `data:image/svg+xml;base64,${(await readFile(path)).toString('base64')}`;
    }
    cache.set(code, src);
    return src;
  };
}

/** Only small embedded images; web addresses and anything large fall back to a letter tile. */
export function projectIcon(repoIcon) {
  const src = repoIcon && repoIcon.type === 'image' ? String(repoIcon.src || '') : '';
  return /^data:image\/(png|jpe?g|webp|gif|svg\+xml);base64,/.test(src) && src.length <= MAX_ICON ? src : null;
}
