# Project Desk · 项目台

Every project and every bot in Orca, at a glance: what needs you, what is moving, what just got done.

[中文说明](README.zh-CN.md)

![Project cards and bot cards](assets/cover.png)

## What it does

- **Needs you, first.** Questions your bots are waiting on, shown as the question itself, with an **Open chat** button. Agents waiting in a workspace count here too.
- **A card per project.** What to look at, what is in progress and what was done lately, with how long ago each thing moved. On a workspace row, **Continue** (or **Handle** when it waits on you) opens the workspace and the terminal waiting on you. On a task row, **Continue** opens the task's plan in Orca.
- **Plan, report and review a click away** (with task folders on). Click a file button to preview it beside the cards; **Open in Orca** in the preview opens the file itself.
- **Bots tab.** What each bot is working on, its open items, how many it finished this week against last week, its average time and its next scheduled run.
- **Mark as done.** Put a task or workspace away when you are finished with it. It comes back by itself if its files change or the workspace becomes active again. **Show done** lists them, and **Restore** brings one back early.
- English and Chinese, light and dark theme. It opens in the right sidebar, or as a full page from Orca's **New file** menu.

| Projects | Bots | File preview |
|---|---|---|
| ![Projects tab](assets/screenshots/projects.png) | ![Bots tab](assets/screenshots/bots.png) | ![File preview](assets/screenshots/preview.png) |

All pictures use invented projects and bots.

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

## What it reads, and what it does not do

It reads, only on this computer:

- From the Orca plugin API: projects, workspaces and their status, and session titles and times. It never reads the conversation itself.
- From the `orca` command, read-only: bots and their items, schedules, project icons. No plugin API lists bots, so this runs `orca bot list`, `orca bot item list`, `orca automations list` and `orca repo list`. **Open chat** runs `orca bot chats open`.
- Each bot's `bot.json` (`~/.orca/bots/*/bot.json`): only the `id` and `avatar` fields. Orca's own avatar pictures are read from the installed app when shown; they are not copied into this plugin. When a picture is missing, it draws its own face.
- With **Read task folders** on: the plan, report and review files described above, and nothing else in your projects.

It does not:

- make network requests. Icons given as web addresses are not fetched.
- call any AI model.
- change your files. The only things it writes are its own storage and its own settings.
- follow symbolic links, or accept absolute paths, `~` or `..` in the folder settings. Nothing outside a project is read.

## Permissions

The plugin runs as a **trusted worker**: its own code in a separate Node.js process on your computer, with your user account's access. Orca asks you to approve this when you install it. It asks for:

| Permission | What it is used for |
|---|---|
| `workspace:read` | List projects and workspaces, their status and latest activity. Also used to find each project's folder for task folders. |
| `workspace:write` | **Continue** and **Handle** open a workspace and focus its waiting terminal. **Open in Orca** and a task's **Continue** open its plan, report or review file in Orca. |
| `history:read` | Titles and times of recent agent sessions, for projects without task folders. Never the conversation. |
| `agent:read` | Find the agent waiting in a workspace, so **Continue** and **Handle** can focus its terminal. |
| `storage:own` | Its own notes: the rows you marked as done, the last tab you opened, and whether you closed the task folder tip. |
| `settings:own` | Its own settings: time range, language, task folders and the switches above. |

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
