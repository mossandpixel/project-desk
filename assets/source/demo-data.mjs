// Invented data for the README pictures. No real project, bot, person or path.
import { buildBots, buildProjects } from '../../src/data.mjs';
import { normalizeReleases } from '../../src/release-list.mjs';

const DAY = 86400000, H = 3600000, M = 60000;
export const NOW = new Date(2027, 2, 18, 15, 40).getTime();
const ago = ms => NOW - ms;

const file = (kind, name, at) => ({ kind, name, mtime: at });
const task = (key, name, status, startDays, endMs, files, basis = { code: 'reportOnly', report: '02-report.md' }) => ({
  key: `tasks/${key}`, dir: key, name, status, basis, idleDays: Math.floor(endMs / DAY), start: ago(startDays * DAY), end: ago(endMs), files
});

const projects = [
  { id: 'p-north', name: 'Northwind Store', path: '/demo/northwind' },
  { id: 'p-atlas', name: 'Atlas Docs', path: '/demo/atlas' },
  { id: 'p-mobile', name: 'Lumen Mobile', path: '/demo/lumen' },
  { id: 'p-data', name: 'Weekly Metrics', path: '/demo/metrics' },
  { id: 'p-brand', name: 'Brand Refresh', path: '/demo/brand' },
  { id: 'p-labs', name: 'Labs', path: '/demo/labs' }
];

const tasksByProject = {
  'p-north': { folders: ['tasks'], tasks: [
    task('2027-03-17-checkout-redesign', 'Checkout redesign', 'review', 2, 25 * M, [file('plan', '01-plan.md', ago(2 * DAY)), file('report', '02-report.md', ago(25 * M))]),
    task('2027-03-16-gift-cards', 'Gift cards', 'review', 3, 3 * H, [file('plan', '01-plan.md', ago(3 * DAY)), file('report', '02-report.md', ago(3 * H))]),
    task('2027-03-15-search-filters', 'Search filters', 'rework', 4, 20 * H, [file('plan', '01-plan.md', ago(4 * DAY)), file('report', '02-report.md', ago(30 * H)), file('review', '03-review.md', ago(20 * H))], { code: 'verdict', file: '03-review.md', line: 4, text: 'Not passed: the price filter ignores sale items' }),
    task('2027-03-14-shipping-rates', 'Shipping rates by region', 'working', 4, 40 * M, [file('plan', '01-plan.md', ago(4 * DAY))], { code: 'filesAfterPlan' }),
    task('2027-03-12-order-emails', 'Order emails', 'ended', 6, 2 * DAY, [file('plan', '01-plan.md', ago(6 * DAY)), file('report', '02-report.md', ago(3 * DAY)), file('review', '03-review.md', ago(2 * DAY))], { code: 'verdict', file: '03-review.md', line: 4, text: 'Passed' }),
    task('2027-03-08-old-banner', 'Spring banner', 'stale', 10, 9 * DAY, [file('plan', '01-plan.md', ago(10 * DAY))], { code: 'planOnly', stale: { days: 9, prev: 'planned' } })
  ] },
  'p-atlas': { folders: ['docs/tasks'], tasks: [
    task('2027-03-17-api-guide', 'API quick-start guide', 'review', 1, 50 * M, [file('plan', 'plan.md', ago(DAY)), file('report', 'report.md', ago(50 * M))]),
    task('2027-03-13-glossary', 'Glossary', 'ended', 5, 3 * DAY, [file('plan', 'plan.md', ago(5 * DAY)), file('review', 'review.md', ago(3 * DAY))], { code: 'verdict', file: 'review.md', line: 3, text: 'Passed' })
  ] },
  'p-brand': { folders: ['tasks'], tasks: [
    task('2027-03-16-logo-variants', 'Logo variants', 'working', 2, 2 * H, [file('plan', '01-plan.md', ago(2 * DAY))], { code: 'filesAfterPlan' })
  ] }
};

const ws = (id, projectId, name, state, lastMs, branch, extra = {}) => ({ id, kind: 'worktree', name, branch, projectId, hostId: 'local', path: `/demo/${id}`, status: { state, unread: state === 'done', terminalCount: 1, lastActivityAt: ago(lastMs) }, ...extra });
const workspaces = [
  ws('w-push', 'p-mobile', 'feature/push-alerts', 'working', 6 * M, 'feature/push-alerts'),
  ws('w-dark', 'p-mobile', 'dark-mode', 'done', 70 * M, 'dark-mode'),
  ws('w-main', 'p-mobile', 'main', 'inactive', 2 * DAY, 'main'),
  ws('w-report', 'p-data', 'march-report', 'inactive', 3 * DAY, 'march-report'),
  ws('w-labs', 'p-labs', 'main', 'inactive', 5 * DAY, 'main')
];
const sessionsByWs = {
  'w-push': [{ title: 'Send a push alert when an order ships', agent: 'claude', createdAt: ago(2 * DAY), updatedAt: ago(6 * M) }],
  'w-dark': [{ title: 'Dark mode for the settings screens', agent: 'codex', createdAt: ago(DAY), updatedAt: ago(70 * M) }],
  'w-main': [{ title: 'Tidy the onboarding copy', agent: 'claude', createdAt: ago(3 * DAY), updatedAt: ago(2 * DAY) }]
};

export const projectsData = buildProjects({ projects, workspaces, sessionsByWs, now: NOW, rangeDays: 14, tasksByProject, marks: {} });

const item = (status, title, extra = {}) => ({ uid: title, number: 1, status, title, createdAt: ago(DAY), updatedAt: ago(2 * H), lastActivityAt: ago(2 * H), chat: { id: 'demo-chat' }, ...extra });
const done = (n, startDays) => Array.from({ length: n }, (_, i) => item('done', `Finished item ${i + 1}`, { closedAt: ago((startDays + (i % 5)) * DAY + 3 * H), createdAt: ago((startDays + (i % 5)) * DAY + 9 * H) }));
const bots = [
  { id: 'b-release', name: 'Release Captain' }, { id: 'b-support', name: 'Support Drafts' }, { id: 'b-review', name: 'Code Reviewer' },
  { id: 'b-qa', name: 'QA Patrol' }, { id: 'b-research', name: 'Market Notes' }, { id: 'b-docs', name: 'Docs Writer' },
  { id: 'b-calendar', name: 'Calendar Aide', paused: false }, { id: 'b-archive', name: 'Archive Keeper' }
];
const itemsByBot = {
  'b-release': [item('needs_you', 'Release 2.4 notes', { lastActivityAt: ago(35 * M), question: { decisions: [{ question: 'Ship 2.4 today or wait for the gift cards fix?' }, { question: 'Who signs off the store listing?' }] } }), item('in_progress', 'Prepare the store listing'), ...done(5, 0)],
  'b-support': [item('needs_you', 'Refund policy wording', { lastActivityAt: ago(3 * H), question: { text: 'Two drafts are ready.\n\nShould refunds mention store credit as the first option?' } }), ...done(3, 1)],
  'b-review': [item('in_progress', 'Reviewing the checkout redesign', { lastActivityAt: ago(4 * M) }), ...done(9, 0)],
  'b-qa': [item('waiting', 'Waiting for the nightly build', { lastActivityAt: ago(50 * M) }), ...done(6, 0)],
  'b-research': [item('in_progress', 'Summarising this week’s competitor updates', { lastActivityAt: ago(2 * H) }), ...done(2, 2)],
  'b-docs': [item('waiting', 'Waiting for API screenshots', { lastActivityAt: ago(5 * H) }), ...done(4, 1)],
  'b-calendar': done(1, 3), 'b-archive': []
};
export const botsData = { ok: true, ...buildBots({ bots, itemsByBot, automations: [{ bot: { botId: 'b-release' }, enabled: true, nextRunAt: NOW + 18 * H }], now: NOW }) };

const FACE_SEEDS = ['A1', 'B2', 'C3', 'D4', 'E5', 'F6', 'G7', 'H8'];
export const avatarsData = {
  projects: Object.fromEntries(projects.map(p => [p.id, { color: null, src: null }])),
  bots: Object.fromEntries(bots.map((b, i) => [b.id, { src: null, key: `demo:${FACE_SEEDS[i]}` }]))
};

export const previewFile = { ok: true, name: '02-report.md', kind: 'markdown', truncated: false, content: [
  '# Report: Checkout redesign', '', '- Author: demo agent', '- Date: 2027-03-18', '',
  '## What changed', '- One-page checkout with the address and payment on the same screen.', '- Saved cards appear first; a new card opens inline.', '- The order summary stays visible while scrolling.', '',
  '## Checks', '| Check | Result |', '| --- | --- |', '| Checkout works with a saved card | ✅ |', '| Guest checkout keeps the cart | ✅ |', '| Mobile layout at 375 px | ✅ |', '',
  '## Left for review', '- Wording on the coupon field.', '- Whether to show delivery dates before payment.'
].join('\n') };

// The Releases tab, read from an invented release list.
const releaseList = {
  updated: '2027-03-18 15:20', nextRoundup: '2027-03-23 10:00 Tuesday release window',
  sites: [
    { project: 'Northwind Store', url: 'https://example.com', liveVersion: 'v2.3.1', liveAt: '2027-03-18 11:05', githubVersion: 'v2.4.0-rc.1', note: 'Released by Release Captain on Tuesday and Thursday mornings after QA passes.' },
    { project: 'Lumen Mobile', url: 'https://example.org', liveVersion: '1.8.0 (204)', liveAt: '2027-03-12 09:30', note: 'App Store review, then a phased rollout.' },
    { project: 'Atlas Docs', url: 'https://example.net', liveVersion: 'a41c9e2', liveAt: '2027-03-17 18:40', githubVersion: 'a41c9e2', note: 'Deploys when main changes.' }
  ],
  pending: [
    { project: 'Northwind Store', title: 'Gift cards at checkout', from: 'Checkout workspace, then QA', status: 'ask', statusText: 'QA passed; waiting for you to pick a release day', ref: 'PR #212', added: '2027-03-17' },
    { project: 'Lumen Mobile', title: 'Push alerts for price drops', from: 'Mobile workspace', status: 'ready', statusText: 'In App Store review', ref: 'build 205', added: '2027-03-16' },
    { project: 'Atlas Docs', title: 'API quick-start guide', from: 'Docs Writer', status: 'wip', statusText: 'Waiting for API screenshots', added: '2027-03-15' }
  ],
  releases: [
    { at: '2027-03-18 11:05', project: 'Northwind Store', version: 'v2.3.1', items: ['Fix: tax shown twice on the order summary', 'Faster product images on slow phones'], by: 'Release Captain', check: 'ok', checkText: 'Checked checkout, cart and three product pages', link: 'https://example.com' },
    { at: '2027-03-17 18:40', project: 'Atlas Docs', version: 'a41c9e2', items: ['New page: webhooks', 'Search now finds code samples'], by: 'Docs Writer', check: 'ok', checkText: 'Checked after deploy', link: 'https://example.net' },
    { at: '2027-03-15 10:00', project: 'Northwind Store', version: 'v2.3.0', items: ['Shipping rates by region', 'Saved addresses', 'Order emails in Spanish'], by: 'Release Captain', files: 58, check: 'none' },
    { at: '2027-03-12 09:30', project: 'Lumen Mobile', version: '1.8.0 (204)', items: ['Dark mode for the settings screens'], by: 'You', check: 'ok', checkText: 'Crash-free 99.8% after 24 h' },
    { at: '2027-03-10 16:12', project: 'Atlas Docs', version: '7be0d14', items: ['Typo fixes'], by: 'Docs Writer', check: 'none' },
    { at: '2027-03-05 11:00', project: 'Northwind Store', version: 'v2.2.4', items: ['Wishlist sharing'], by: 'Release Captain', check: 'ok' },
    { at: '2027-02-26 15:30', project: 'Lumen Mobile', version: '1.7.2 (198)', items: ['Login fix for older phones'], by: 'You', check: 'ok' }
  ]
};
export const releasesData = { ok: true, ...normalizeReleases(releaseList, { projects }), bot: { id: 'b-release', name: 'Release Captain' }, file: 'release-list.json', input: '~/releases/release-list.json', now: NOW };
