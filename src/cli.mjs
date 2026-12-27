// Runs the Orca CLI from the plugin worker. No plugin API lists bots, their items or which bot an
// automation belongs to, so the bot page reads them through read-only `orca` commands.
// A worker does not get Orca's ORCA_CLI_COMMAND nor the login shell's PATH, so the CLI is looked
// for where Orca installs it first. On Linux the command is `orca-ide` (`orca` is often the GNOME
// screen reader).
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, join } from 'node:path';

export function cliCandidates({ env = process.env, platform = process.platform, home = homedir() } = {}) {
  const name = platform === 'win32' ? 'orca.exe' : platform === 'linux' ? 'orca-ide' : 'orca';
  const dirs = platform === 'darwin'
    ? ['/Applications/Orca.app/Contents/Resources/bin', join(home, 'Applications/Orca.app/Contents/Resources/bin'), '/usr/local/bin', '/opt/homebrew/bin', join(home, '.local/bin')]
    : platform === 'win32'
      ? [env.LOCALAPPDATA && join(env.LOCALAPPDATA, 'Programs', 'orca', 'resources', 'bin')]
      : [join(home, '.local/bin'), '/usr/local/bin', '/usr/bin'];
  const list = [env.ORCA_CLI_COMMAND, ...dirs.filter(Boolean).map(d => join(d, name)), ...(env.PATH || '').split(delimiter).filter(Boolean).map(d => join(d, name))];
  return [...new Set(list.filter(Boolean))];
}

export function findCli(options) {
  return cliCandidates(options).find(path => existsSync(path)) || null;
}

export class CliError extends Error {
  constructor(message, code = 'cli_failed') { super(message); this.code = code; }
}

/** Runs `orca <args> --json` and returns its `result`. */
export function createCli({ find = findCli, exec = execFile, timeoutMs = 20000 } = {}) {
  let path;
  return function run(args) {
    if (path === undefined) path = find();
    if (!path) return Promise.reject(new CliError('orca command not found', 'cli_missing'));
    return new Promise((resolve, reject) => {
      exec(path, [...args, '--json'], { timeout: timeoutMs, maxBuffer: 32 * 1024 * 1024, windowsHide: true }, (error, stdout) => {
        let parsed;
        try { parsed = JSON.parse(String(stdout)); } catch { /* handled below */ }
        if (parsed?.ok === true) return resolve(parsed.result);
        const message = parsed?.error?.message || error?.message || 'unreadable output';
        reject(new CliError(`orca ${args.slice(0, 3).join(' ')}: ${String(message).split('\n')[0]}`));
      });
    });
  };
}

/** Runs `fn` over `items`, at most `limit` at a time. */
export async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i], i); }
  });
  await Promise.all(workers);
  return out;
}
