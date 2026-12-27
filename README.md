# Project Desk · 项目台

Every project and every bot in Orca, at a glance: what needs you, what is moving, what just got done.

[中文说明](README.zh-CN.md)

![Project cards and bot cards](assets/cover.png)

## What it does

- **Needs you, first.** Questions your bots are waiting on, shown as the question itself, with an **Open chat** button. Agents waiting in a workspace count here too.
- **A card per project.** What to look at, what is in progress and what was done lately, with how long ago each thing moved. On a workspace row, **Continue** (or **Handle** when it waits on you) opens the workspace and the terminal waiting on you. On a task row, **Continue** opens the task's plan in Orca.
- **Plan, report and review a click away** (with task folders on). Click a file button to preview it beside the cards; **Open in Orca** in the preview opens the file itself.
- **Bots tab.** What each bot is working on, its open items, how many it finished this week against last week, its average time and its next scheduled run.
- **Releases tab** (optional). Point it at a release list file and it shows which version of each project is live and since when, what is waiting to go out and on whom, what went out lately and whether it was checked afterwards. Things waiting on you come first. It only reads; it never releases anything.
- **Mark as done.** Put a task or workspace away when you are finished with it. It comes back by itself if its files change or the workspace becomes active again. **Show done** lists them, and **Restore** brings one back early.
- English and Chinese, light and dark theme. It opens in the right sidebar, or as a full page from Orca's **New file** menu.

| Projects | Bots | File preview |
|---|---|---|
| ![Projects tab](assets/screenshots/projects.png) | ![Bots tab](assets/screenshots/bots.png) | ![File preview](assets/screenshots/preview.png) |

| Releases |
|---|
| ![Releases tab](assets/screenshots/releases.png) |

All pictures use invented projects, bots and releases.

## Install

1. In Orca, open **Settings › Plugins** and find the plugin in the community catalog.
2. Click install. Orca lists the access it asks for (see [Permissions](#permissions)) and asks you to approve it, because the plugin runs its own code.
3. Open it from the right sidebar.

From a terminal instead: `orca plugin install mossandpixel/project-desk`.

Requires Orca 1.4.259 or newer.

## Task folders (optional, off by default)

If you keep one folder per task, with a plan, a report and a review in it, the plugin can list those tasks and their status. Turn on **Settings › Plugins › this plugin › Read task folders**, or click **Turn on** in the tip shown on the Projects tab.

```
my-project/
  knowledge-base/tasks/
    2027-03-16-checkout-redesign/
      01-plan.md
      02-report.md
      03-review.md
```

- **Where it looks:** the folders in **Task folders**, relative to each project (default `tasks, knowledge-base/tasks, docs/tasks`). One sub-folder is one task.
- **Which files:** plan `01-plan.md, plan.md`; report `02-report*.md, report*.md`; review `03-review*.md, review*.md`. `*` matches anything, and all three are configurable.
- **How status is read.** The reason is shown when you open a row.

| Status | When |
|---|---|
| Done | The review's last `Verdict:` / `结论：` line passes. A `Final verdict` / `最终结论` line wins over it. A plan that says it ended or was replaced also counts as done. |
| Rework | The verdict fails or asks for rework (`fail`, `不通过`, `返工`). `no rework` / `不返工` does not count. |
| To review | There is a report and no review yet, or the report is newer than the review. |
| Has review | The verdict is partial, conditional or unclear. The plugin does not guess. |
| Has plan | There is only a plan. It may not be approved yet, so it is not shown as in progress. |
| In progress | Files appeared after the plan, or the plan says so. |
| Stalled | Not done and unchanged for 7 days (configurable under **Stalled after**). |

A project with task folders lists its tasks. Other projects list their workspaces and latest sessions.

## Release list (optional)

The **Releases** tab reads one JSON file that you, a script or a bot keeps up to date. Set its path in **Settings › Plugins › Project Desk › Release list file**, or paste it into the tab. `~` means your home folder. The tab refreshes when the file changes. Without a file it shows how to set one up; **Show Releases tab** turns the tab off.

```json
{
  "updated": "2027-03-18 15:20",
  "nextRoundup": "2027-03-23 10:00 Tuesday release window",
  "sites": [
    { "project": "Northwind Store", "url": "https://example.com", "liveVersion": "v2.3.1",
      "liveAt": "2027-03-18 11:05", "githubVersion": "v2.4.0-rc.1", "note": "Released on Tuesdays and Thursdays" }
  ],
  "pending": [
    { "project": "Northwind Store", "title": "Gift cards at checkout", "from": "QA",
      "status": "ask", "statusText": "Waiting for you to pick a day", "ref": "PR #212", "added": "2027-03-17" }
  ],
  "releases": [
    { "at": "2027-03-18 11:05", "project": "Northwind Store", "version": "v2.3.1",
      "items": ["Fix: tax shown twice"], "by": "Release bot", "files": 12,
      "check": "ok", "checkText": "Checked checkout and cart", "link": "https://example.com" }
  ]
}
```

- Every field is optional and unknown fields are ignored. Times start with `YYYY-MM-DD` or `YYYY-MM-DD HH:mm`; any words after that are shown in the details.
- **Needs you:** a pending entry with `"status": "ask"`, `"waitingOn": "you"`, or a `statusText` that says it waits on you (`waiting on you`, `等你`, `等主人`). Others show under **Getting ready**: `ready`, `wip` or anything else.
- **Checked:** `"check": "ok"`; `"fail"` shows as a problem; anything else as not checked.
- **Live versions:** when `githubVersion` differs from `liveVersion`, the card says the update is not live yet. A site without a `url` whose `liveVersion` says it was taken down (`taken down`, `offline`, `下架`) goes to the end, greyed out.
- **Pictures:** a list name that starts with an Orca project's name (`Northwind Store site` → `Northwind Store`) uses that project's icon.
- **Links:** only `http` and `https` addresses become buttons; Orca asks before opening a site the first time. All text is shown as plain text.
- **Ask the bot:** when the file is inside a bot's folder (`~/.orca/bots/<folder>/`), things waiting on you get a button that opens that bot's chat.

## What it reads, and what it does not do

It reads, only on this computer:

- From the Orca plugin API: projects, workspaces and their status, and session titles and times. It never reads the conversation itself.
- From the `orca` command, read-only: bots and their items, schedules, project icons. No plugin API lists bots, so this runs `orca bot list`, `orca bot item list`, `orca automations list` and `orca repo list`. **Open chat** runs `orca bot chats open`.
- Each bot's `bot.json` (`~/.orca/bots/*/bot.json`): only the `id` and `avatar` fields. Orca's own avatar pictures are read from the installed app when shown; they are not copied into this plugin. When a picture is missing, it draws its own face.
- With **Read task folders** on: the plan, report and review files described above, and nothing else in your projects.
- With a **Release list file** set: that one file, read-only, watched for changes. When it sits in a bot's folder, also that bot's `bot.json`, for its `id` only.

It does not:

- make network requests. Icons given as web addresses are not fetched.
- call any AI model.
- change your files. The only things it writes are its own storage and its own settings.
- follow symbolic links, or accept absolute paths, `~` or `..` in the task folder settings. Apart from the release list file you set, nothing outside a project is read.

## Permissions

The plugin runs as a **trusted worker**: its own code in a separate Node.js process on your computer, with your user account's access. Orca asks you to approve this when you install it. It asks for:

| Permission | What it is used for |
|---|---|
| `workspace:read` | List projects and workspaces, their status and latest activity. Also used to find each project's folder for task folders. |
| `workspace:write` | **Continue** and **Handle** open a workspace and focus its waiting terminal. **Open in Orca** and a task's **Continue** open its plan, report or review file in Orca. |
| `history:read` | Titles and times of recent agent sessions, for projects without task folders. Never the conversation. |
| `agent:read` | Find the agent waiting in a workspace, so **Continue** and **Handle** can focus its terminal. |
| `storage:own` | Its own notes: the rows you marked as done, the last tab you opened, and whether you closed the task folder tip. |
| `settings:own` | Its own settings: time range, language, task folders, the release list file and the switches above. |

Opening a link from the Releases tab needs no permission: Orca asks you before it opens a site the first time.

## Settings

| Setting | Default |
|---|---|
| Time range in days | 14 (7 / 14 / 30) |
| Show session titles | on |
| Include paired Orca servers | off |
| Language | auto (zh / en) |
| Read task folders | off |
| Task folders, plan / report / review file names | see [Task folders](#task-folders-optional-off-by-default) |
| Stalled after (days) | 7 |
| Release list file | empty |
| Show Releases tab | on |

## Known limits

- Only tested on macOS.
- Bot data comes from the `orca` command, not from a plugin API. An Orca update that changes that command's output may need a plugin update. If the command cannot run, only the Bots tab shows a notice.
- Task status is read from the wording of your files. Wording it cannot read for sure shows as "Has review" rather than as a guess.

## Develop

```sh
orca plugin validate . --json
orca plugin test . --json
orca plugin check . --json
```

Tests use invented data only. The pictures in `assets/` are made from invented data in `assets/source/`. Change the name or tagline in `assets/source/brand.mjs`, then run `PLAYWRIGHT_CORE=/path/to/playwright-core node assets/source/render.mjs` (see the top of that file).

## License

MIT
