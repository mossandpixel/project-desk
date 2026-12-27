export const STRINGS = {
  zh: {
    title: '项目台', updated: t => `更新于 ${t}`, tabP: '项目', tabB: '机器人', loading: '读取中…',
    st: { you: '等你', working: '进行中', done: '完成待看', idle: '空闲', waiting: '等待中', planned: '计划中', paused: '已暂停' },
    pStats: ['等你', '进行中', '完成待看'], inclBots: n => `含机器人 ${n}`,
    attnP: n => `等你处理 · ${n}`, agentAsks: '有 agent 在等你批准或回答', botRow: n => `机器人有 ${n} 个问题等你回复`, botRowSub: '在「机器人」页',
    doneStrip: n => `做完待看 ${n}：`, more: n => `还有 ${n} 个`, foldIdle: n => `还有 ${n} 个空闲任务`,
    progress: '各项目进度', range: n => `近 ${n} 天`, showHidden: n => `显示已隐藏${n ? `（${n}）` : ''}`,
    legend: '状态来自 Orca 的工作区和 agent；点开一行看最近会话',
    today: '今天', last: s => `最近 ${s}`, go: '去处理', look: '去看', cont: '去继续', hide: '标记结束', unhide: '恢复', hiddenTag: '你标记了结束', markHint: '只在这里标记结束，不会改任何文件，也不会关闭对话；之后有新改动会自动回来', restoreHint: '取消标记，回到原来的状态', secEnded: '已结束', moreAsks: n => `还有 ${n} 个提问`,
    dBranch: '分支', dSess: '最近会话', noSessions: '还没有会话记录',
    hiddenNote: n => `另有 ${n} 个已隐藏的任务`,
    truncated: '工作区太多，Orca 只给了一部分', sessionErrors: n => `有 ${n} 个工作区的会话没读到，最近会话可能不全`,
    bStats: ['等你', '在忙', '本周完成'],
    vsLast: d => d > 0 ? `比上周 +${d}` : d < 0 ? `比上周 −${-d}` : '和上周持平',
    gYou: '等你回复', gBusy: '在忙', gIdle: '空闲', nBots: n => `${n} 个`,
    idleHint: b => [b.planned && `计划中 ${b.planned}`, b.idle && `空闲 ${b.idle}`, b.paused && `已暂停 ${b.paused}`].filter(Boolean).join(' · '),
    wk: n => `${n}件 本周`, weekLabel: '本周完成', idleLine: (n, extra) => `空闲 · ${n}` + (extra ? `（${extra}）` : ''), schedCount: n => `定时任务 ${n} 个`, inHours: n => `${n} 小时`, inMinutes: n => `${n} 分钟`, openChat: '打开对话', waited: s => `等了 ${s}`, moreQ: n => `（还有 ${n} 个问题）`,
    doneWeek: '件 本周完成', vs: d => d > 0 ? `比上周多 ${d} 件` : d < 0 ? `比上周少 ${-d} 件` : '和上周一样',
    avg: '平均用时', days: n => `${n} 天`, cancel: '近 30 天取消', sched: '下次定时', noSched: '没有定时任务', days7: '近 7 天每天完成数',
    openItems: n => `在做 · ${n} 件`, recentDone: '最近完成', noItems: '没有进行中的事项',
    botError: '机器人数据暂时读不到', botErrorHelp: '项目页不受影响。可以稍后点「重新读取」再试。', refresh: '重新读取',
    projError: '项目数据读不到',
    emptyH: '还没有可显示的内容', emptyP: '这个看板直接读取 Orca 里的项目和机器人，不需要另外填数据。',
    emptyL: ['在 Orca 左侧栏添加一个项目', '在项目里开一个 agent 干活，这里会自动出现', '有机器人的话，它接手的事项会出现在「机器人」页'],
    noBots: '还没有机器人。在 Orca 左侧栏的 Bots 里新建一个，它接手的事项会显示在这里。',
    justNow: '刚刚', minAgo: n => `${n} 分钟前`, hAgo: n => `${n} 小时前`, yesterday: t => `昨天 ${t}`,
    dur: { m: n => `${n} 分钟`, h: n => `${n} 小时`, d: n => `${n} 天` },
    weekdays: ['周日', '周一', '周二', '周三', '周四', '周五', '周六'], tomorrow: t => `明天 ${t}`, todayAt: t => `今天 ${t}`,
    sep: '：', opened: '已打开', openFailed: r => `没能打开：${r}`,
    ts: { working: '进行中', review: '待验收', rework: '需返工', stale: '搁置', ended: '已结束', reviewed: '有验收记录', planned: '有方案', files: '只有资料' },
    reviewCard: '待你看', reviewStrip: n => `待你看 ${n}：`, botsLoading: '机器人读取中', botsLoadingRow: '机器人的问题读取中…',
    showEnded: n => `显示已结束${n ? `（${n}）` : ''}`, foldQuiet: (n, parts) => `还有 ${n} 个：${parts}`, earlier: n => `另有 ${n} 个任务在时间范围之前，没有显示`,
    taskLegend: '任务状态由方案、报告、验收文件推断，点开一行看依据',
    staleMeta: d => `${d} 天没动`, why: '依据', dates: '日期', files: '文件', datesText: (a, b) => `开始 ${a} · 最后改动 ${b}`,
    fileKind: { plan: '方案', report: '报告', review: '验收' },
    basis: {
      verdict: (f, l, t, final) => `${final ? '最终结论' : '最后一条结论'}（${f} 第 ${l} 行）：${t}`,
      unclear: (f, l, t) => `结论看不准，没有猜成通过或返工：${t}（${f} 第 ${l} 行）`,
      noVerdict: f => `${f} 里没找到「结论：」这样的行`,
      reportNewer: (r, ra, v, va) => `报告 ${r}（${ra}）比验收 ${v}（${va}）新`,
      reportOnly: r => `有报告 ${r}，还没有验收`,
      planOnly: '只有方案，没有其他依据，可能还没批准', planNote: n => `方案里写的状态：${n}。没有报告或其他新文件，所以不当成进行中`,
      filesAfterPlan: '方案之后，文件夹里又有了新文件',
      noFiles: '没有方案、报告或验收文件',
      override: v => `方案里写的状态：${v}`,
      stale: (d, prev) => `搁置 · ${d} 天没动（之前：${prev}）`,
      marked: (at, prev) => `你在 ${at} 标记了结束（之前：${prev}）；之后有新改动会自动回来`
    },
    cardLine: (look, doing, last) => [look && `${look} 件要你看`, doing && `${doing} 件在做`, !look && !doing && '暂时没有要你看的事'].filter(Boolean).join('，') + (last ? `，${last}${/^\d/.test(last) && /\d$/.test(last) ? ' ' : ''}有动静` : ''),
    secLook: '要你看', secDoing: '在做', secDone: '最近做完', secQuiet: '其余', moreRows: n => `还有 ${n} 个`, showLess: '收起', earlierN: n => `更早 ${n} 个`,
    otherProjects: n => `其他 ${n} 个项目暂时没有要你看或在做的事`, expand: '展开', personalFolder: '个人文件夹', branchNote: b => `${b} 分支`, folderNote: n => `文件夹 ${n}`,
    openPlan: '在 Orca 里打开方案', agentWaits: '有 agent 在等你批准或回答', botAsks: '在问你', idleBots: n => `另外 ${n} 个机器人空闲`, weekN: n => `本周 ${n} 件`,
    lastSaid: '在做', noneDoing: '没有进行中的事项',
    tipTitle: '想按任务看，并直接打开方案、报告、验收文件？', tipBody: '打开后会只读每个项目里的这些文件夹（可以改）：', tipOn: '打开', tipOff: '不再提示', tipSaving: '正在打开…',
    tabR: '发布',
    rel: {
      stats: ['等你处理', '准备中', '下次计划'], prepSub: '在等别人或还在做', noNext: '清单里没写',
      updated: t => `清单更新于 ${t}`, youBox: n => `等你处理 · ${n}`, ask: n => n ? `问${n}` : '打开对话', addedAt: t => `${t} 加入`,
      sites: n => `各项目线上 · ${n}`, liveAt: t => `${t} 上线`, offAt: t => `${t}下架`,
      checked: '已核对', unchecked: '未核对', problem: '有问题', youPill: n => `等你 ${n}`, prepPill: n => `准备中 ${n}`, ahead: '新版本还没上线',
      prep: n => `准备中 · ${n}`, recent: '最近上线', monthCount: n => `本月 ${n} 次`, moreItems: n => `另 ${n} 项`, showEarlier: n => `显示更早的 ${n} 次`,
      d: { url: '网址', how: '说明', gh: 'GitHub', from: '来自', ref: '依据', added: '加入', status: '状态', by: '谁发的', files: '文件', check: '核对', items: '内容', live: '上线' },
      sameGh: v => `${v}（和线上一致）`, notLive: v => `${v}（还没上线）`, openSite: '打开网站', openPage: '打开页面', openLink: '打开链接', filesN: n => `${n} 个`,
      st: { ready: '可以上', wip: '在做', ask: '要你看', other: '待上线' },
      today: '今天', yesterday: '昨天', daysAgo: n => `${n} 天前`, dayHead: (w, d) => w ? `${w} · ${d}` : d,
      noneYet: '清单里还没有内容。', noSites: '清单里没有写线上版本。', noReleases: '还没有上线记录。',
      setupH: '还没有接上发布清单',
      setupP: '这一页显示一个发布清单文件里的内容：每个项目线上是哪个版本、哪些在等着上线、最近上过什么。插件只读这个文件，不会发布任何东西。',
      setupPh: '发布清单文件的位置，例如 ~/releases/release-list.json', use: '使用', saving: '正在读取…',
      setupHint: '也可以在「设置 › 插件 › Project Desk › 发布清单文件」里填。文件有改动时这一页会自己刷新。',
      willH: '接上以后能看到', will: [['等你处理的', '排在最上面；清单放在某个机器人的文件夹里时，旁边能直接打开它的对话'], ['每个项目线上的版本', '什么时候上的、上线后核对过没有'], ['最近上线', '按天排，点开看这次上了哪些内容']],
      fmtH: '文件长这样（JSON，三个列表都可以空着）', hideTab: '关掉这一页', hidden: '已关掉。想再打开：设置 › 插件 › Project Desk › 显示发布页签', fmtLink: '完整格式说明',
      err: {
        not_absolute: '路径要从 / 或 ~ 开头', not_file: '这个位置不是文件', missing: '找不到这个文件', too_large: '文件太大了（超过 2 MB）',
        not_json: '文件内容不是 JSON，读不出来', unreadable: '没能读取这个文件'
      },
      errH: '发布清单读不出来', errHelp: '项目页和机器人页不受影响。改好文件或路径后，这一页会自己刷新。', change: '换一个文件', retry: '重新读取'
    },
    openInOrca: '在 Orca 里打开', close: '关闭', previewTruncated: '文件太大，只显示了前 1 MB', previewFailed: r => `读不到这个文件：${r}`,
  },
  en: {
    title: 'Project Desk', updated: t => `Updated ${t}`, tabP: 'Projects', tabB: 'Bots', loading: 'Loading…',
    st: { you: 'Needs you', working: 'Working', done: 'Done, unread', idle: 'Idle', waiting: 'Waiting', planned: 'Planned', paused: 'Paused' },
    pStats: ['need you', 'working', 'done, unread'], inclBots: n => `${n} from bots`,
    attnP: n => `Needs you · ${n}`, agentAsks: 'An agent waits for your approval or answer', botRow: n => `${n} bot questions wait for your reply`, botRowSub: 'under Bots',
    doneStrip: n => `Done, unread ${n}:`, more: n => `${n} more`, foldIdle: n => `${n} more idle tasks`,
    progress: 'Projects', range: n => `Last ${n} days`, showHidden: n => `Show hidden${n ? ` (${n})` : ''}`,
    legend: 'Status comes from Orca’s workspaces and agents; open a row to see its latest sessions',
    today: 'Today', last: s => `latest ${s}`, go: 'Handle', look: 'Open', cont: 'Continue', hide: 'Mark as done', unhide: 'Restore', hiddenTag: 'you marked it done', markHint: 'Marks it done here only: no file is changed and no chat is closed. It comes back by itself when something new happens.', restoreHint: 'Remove the mark and go back to its status', secEnded: 'Done', moreAsks: n => `${n} more ${n === 1 ? 'question' : 'questions'}`,
    dBranch: 'Branch', dSess: 'Sessions', noSessions: 'No sessions yet',
    hiddenNote: n => `${n} hidden tasks`,
    truncated: 'Too many workspaces: Orca sent only part of them', sessionErrors: n => `Sessions of ${n} workspaces could not be read; latest sessions may be missing`,
    bStats: ['need you', 'busy', 'done this week'],
    vsLast: d => d > 0 ? `+${d} vs last week` : d < 0 ? `−${-d} vs last week` : 'same as last week',
    gYou: 'Waiting on your reply', gBusy: 'Busy', gIdle: 'Idle', nBots: n => `${n}`,
    idleHint: b => [b.planned && `${b.planned} planned`, b.idle && `${b.idle} idle`, b.paused && `${b.paused} paused`].filter(Boolean).join(' · '),
    wk: n => `${n} this week`, weekLabel: 'done this week', idleLine: (n, extra) => `Idle · ${n}` + (extra ? ` (${extra})` : ''), schedCount: n => `${n} ${n === 1 ? 'schedule' : 'schedules'}`, inHours: n => `${n} h`, inMinutes: n => `${n} min`, openChat: 'Open chat', waited: s => `waiting ${s}`, moreQ: n => ` (${n} more)`,
    doneWeek: 'done this week', vs: d => d > 0 ? `+${d} vs last week` : d < 0 ? `−${-d} vs last week` : 'same as last week',
    avg: 'Avg. time', days: n => `${n} days`, cancel: 'Canceled (30 days)', sched: 'Next schedule', noSched: 'No schedules', days7: 'Done per day, last 7 days',
    openItems: n => `Open items · ${n}`, recentDone: 'Recently done', noItems: 'No open items',
    botError: 'Bot data cannot be read right now', botErrorHelp: 'The project page is not affected. Try Refresh later.', refresh: 'Refresh',
    projError: 'Project data cannot be read',
    emptyH: 'Nothing to show yet', emptyP: 'This board reads your projects and bots straight from Orca. There is nothing to fill in.',
    emptyL: ['Add a project in Orca’s left sidebar', 'Run an agent in it: it shows up here by itself', 'If you have bots, the items they take on show under Bots'],
    noBots: 'No bots yet. Create one under Bots in Orca’s left sidebar and the items it takes on show here.',
    justNow: 'just now', minAgo: n => `${n} min ago`, hAgo: n => `${n} h ago`, yesterday: t => `yesterday ${t}`,
    dur: { m: n => `${n} min`, h: n => `${n} h`, d: n => `${n} ${n === 1 ? 'day' : 'days'}` },
    weekdays: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], tomorrow: t => `tomorrow ${t}`, todayAt: t => `today ${t}`,
    sep: ': ', opened: 'Opened', openFailed: r => `Could not open: ${r}`,
    ts: { working: 'In progress', review: 'To review', rework: 'Rework', stale: 'Stalled', ended: 'Done', reviewed: 'Has review', planned: 'Has plan', files: 'Files only' },
    reviewCard: 'to look at', reviewStrip: n => `To look at ${n}:`, botsLoading: 'bots loading', botsLoadingRow: 'Bot questions loading…',
    showEnded: n => `Show done${n ? ` (${n})` : ''}`, foldQuiet: (n, parts) => `${n} more: ${parts}`, earlier: n => `${n} older tasks are before the time range`,
    taskLegend: 'Task status comes from the plan, report and review files; open a row to see why',
    staleMeta: d => `idle ${d} days`, why: 'Why', dates: 'Dates', files: 'Files', datesText: (a, b) => `started ${a} · last change ${b}`,
    fileKind: { plan: 'Plan', report: 'Report', review: 'Review' },
    basis: {
      verdict: (f, l, t, final) => `${final ? 'Final verdict' : 'Last conclusion'} (${f}, line ${l}): ${t}`,
      unclear: (f, l, t) => `Conclusion is unclear, so not read as pass or rework: ${t} (${f}, line ${l})`,
      noVerdict: f => `No conclusion line found in ${f}`,
      reportNewer: (r, ra, v, va) => `Report ${r} (${ra}) is newer than review ${v} (${va})`,
      reportOnly: r => `Has report ${r}, no review yet`,
      planOnly: 'Only a plan, nothing else yet; it may not be approved', planNote: n => `The plan says: ${n}. No report or newer files, so not taken as in progress`,
      filesAfterPlan: 'New files appeared after the plan',
      noFiles: 'No plan, report or review file',
      override: v => `The plan says its status is: ${v}`,
      stale: (d, prev) => `Stalled · idle ${d} days (was: ${prev})`,
      marked: (at, prev) => `You marked it done on ${at} (was: ${prev}); it comes back when something new happens`
    },
    cardLine: (look, doing, last) => [look && `${look} to look at`, doing && `${doing} in progress`, !look && !doing && 'nothing needs you'].filter(Boolean).join(', ') + (last ? `, active ${last}` : ''),
    secLook: 'To look at', secDoing: 'In progress', secDone: 'Recently done', secQuiet: 'Others', moreRows: n => `${n} more`, showLess: 'Show less', earlierN: n => `${n} older`,
    otherProjects: n => `${n} other projects have nothing for you right now`, expand: 'Show', personalFolder: 'Personal folder', branchNote: b => `branch ${b}`, folderNote: n => `folder ${n}`,
    openPlan: 'Open the plan in Orca', agentWaits: 'An agent waits for your approval or answer', botAsks: 'asks you', idleBots: n => `${n} more bots are idle`, weekN: n => `${n} this week`,
    lastSaid: 'Doing', noneDoing: 'No open items',
    tipTitle: 'See work by task, and open plans, reports and reviews right here?', tipBody: 'When on, it reads only these folders in each project (you can edit them):', tipOn: 'Turn on', tipOff: 'Don’t show again', tipSaving: 'Turning on…',
    tabR: 'Releases',
    rel: {
      stats: ['need you', 'getting ready', 'next planned'], prepSub: 'waiting on others or in progress', noNext: 'not in the list',
      updated: t => `List updated ${t}`, youBox: n => `Needs you · ${n}`, ask: n => n ? `Ask ${n}` : 'Open chat', addedAt: t => `added ${t}`,
      sites: n => `Live now · ${n}`, liveAt: t => `Live ${t}`, offAt: t => `Taken down ${t}`,
      checked: 'Checked', unchecked: 'Not checked', problem: 'Problem', youPill: n => `${n} need${n === 1 ? 's' : ''} you`, prepPill: n => `${n} getting ready`, ahead: 'Update not live yet',
      prep: n => `Getting ready · ${n}`, recent: 'Recently released', monthCount: n => `${n} this month`, moreItems: n => `+${n} more`, showEarlier: n => `Show ${n} earlier`,
      d: { url: 'Site', how: 'Notes', gh: 'GitHub', from: 'From', ref: 'Ref', added: 'Added', status: 'Status', by: 'By', files: 'Files', check: 'Check', items: 'Changes', live: 'Live' },
      sameGh: v => `${v} (same as live)`, notLive: v => `${v} (not live yet)`, openSite: 'Open site', openPage: 'Open page', openLink: 'Open link', filesN: n => `${n}`,
      st: { ready: 'Ready', wip: 'In progress', ask: 'Needs you', other: 'Pending' },
      today: 'today', yesterday: 'yesterday', daysAgo: n => `${n} ${n === 1 ? 'day' : 'days'} ago`, dayHead: (w, d) => w ? `${w[0].toUpperCase()}${w.slice(1)} · ${d}` : d,
      noneYet: 'The list is empty so far.', noSites: 'The list has no live versions.', noReleases: 'No releases yet.',
      setupH: 'No release list yet',
      setupP: 'This tab shows what a release list file says: which version of each project is live, what is waiting to go out and what went out lately. The plugin only reads that file; it never releases anything.',
      setupPh: 'Path to your release list, e.g. ~/releases/release-list.json', use: 'Use', saving: 'Reading…',
      setupHint: 'You can also set it in Settings › Plugins › Project Desk › Release list file. The tab refreshes when the file changes.',
      willH: 'Once it is set up you will see', will: [['What needs you', 'at the top; when the list lives in a bot’s folder, one click opens that bot’s chat'], ['The live version of each project', 'when it went out and whether it was checked after'], ['Recent releases', 'by day; open one to see what went out']],
      fmtH: 'What the file looks like (JSON; any list can be empty)', hideTab: 'Hide this tab', hidden: 'Hidden. To bring it back: Settings › Plugins › Project Desk › Show Releases tab', fmtLink: 'Full format',
      err: {
        not_absolute: 'The path must start with / or ~', not_file: 'That is not a file', missing: 'No file at that path', too_large: 'The file is too large (over 2 MB)',
        not_json: 'The file is not valid JSON', unreadable: 'The file could not be read'
      },
      errH: 'The release list cannot be read', errHelp: 'Projects and Bots are not affected. Fix the file or the path and this tab refreshes by itself.', change: 'Use another file', retry: 'Read again'
    },
    openInOrca: 'Open in Orca', close: 'Close', previewTruncated: 'File too large: showing the first 1 MB', previewFailed: r => `Cannot read this file: ${r}`,
  }
};

export function pickLang(setting, locale) {
  if (setting === 'zh' || setting === 'en') return setting;
  return String(locale || '').toLowerCase().startsWith('zh') ? 'zh' : 'en';
}

const pad = n => String(n).padStart(2, '0');
export const hm = ms => { const d = new Date(ms); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export const md = ms => { const d = new Date(ms); return `${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };

const dayStart = ms => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };

/** "5 分钟前", "3 小时前", "昨天 18:05", "12-19". */
export function when(T, ms, now) {
  if (!ms) return '—';
  const diff = now - ms;
  if (diff < 60000) return T.justNow;
  if (diff < 3600000) return T.minAgo(Math.floor(diff / 60000));
  if (ms >= dayStart(now)) return T.hAgo(Math.floor(diff / 3600000));
  if (ms >= dayStart(now) - 86400000) return T.yesterday(hm(ms));
  return md(ms);
}

/** "25 分钟", "2 小时", "3 天". */
export function duration(T, ms) {
  const m = Math.max(1, Math.floor(ms / 60000));
  if (m < 60) return T.dur.m(m);
  const h = Math.floor(m / 60);
  if (h < 24) return T.dur.h(h);
  return T.dur.d(Math.floor(h / 24));
}

/** A future time: "今天 21:00", "明天 09:00", "周一 09:00", "01-05 09:00". */
export function upcoming(T, ms, now) {
  const today = dayStart(now);
  if (ms < today + 86400000) return T.todayAt(hm(ms));
  if (ms < today + 2 * 86400000) return T.tomorrow(hm(ms));
  if (ms < today + 7 * 86400000) return `${T.weekdays[new Date(ms).getDay()]} ${hm(ms)}`;
  return `${md(ms)} ${hm(ms)}`;
}

