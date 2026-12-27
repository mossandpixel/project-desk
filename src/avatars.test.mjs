// All data here is invented.
import { assert, test } from 'orca/testing';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { botAvatarFields, createMascots, projectIcon, MAX_ICON } from './avatars.mjs';
import { botFallbackSvg, initials, tileColor } from './faces.mjs';

test('bot.json gives only the id and the avatar', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'pt-bots-'));
  try {
    await mkdir(join(dir, 'bot-1')); await mkdir(join(dir, 'notes'));
    await writeFile(join(dir, 'bot-1', 'bot.json'), JSON.stringify({ id: 'b1', name: 'Helper', avatar: 'mascot:B1', agent: 'claude', members: ['x'], secret: 'nope' }));
    await writeFile(join(dir, 'notes', 'bot.json'), 'not json');
    assert.deepEqual(await botAvatarFields(dir), [{ id: 'b1', avatar: 'mascot:B1' }]);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('a mascot comes from the app when present, else nothing (the panel draws its own)', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'pt-assets-'));
  try {
    await writeFile(join(dir, 'B1-abc123.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');
    const mascot = createMascots([join(dir, 'missing'), dir]);
    assert.ok((await mascot('mascot:B1')).startsWith('data:image/svg+xml;base64,'));
    assert.equal(await mascot('mascot:Z9'), null);
    assert.equal(await mascot('upload:42'), null);
    assert.equal(await createMascots([join(dir, 'missing')])('mascot:B1'), null);
    assert.ok(botFallbackSvg('mascot:B1').startsWith('<svg'));
    assert.equal(botFallbackSvg('mascot:B1'), botFallbackSvg('mascot:B1'));
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('project icons: only small embedded images; web addresses fall back to a letter tile', () => {
  assert.equal(projectIcon({ type: 'image', src: 'data:image/png;base64,AAAA' }), 'data:image/png;base64,AAAA');
  assert.equal(projectIcon({ type: 'image', src: 'https://example.com/icon.png' }), null);
  assert.equal(projectIcon({ type: 'image', src: 'data:image/png;base64,' + 'A'.repeat(MAX_ICON) }), null);
  assert.equal(projectIcon(null), null);
  assert.equal(initials('Demo shop'), 'DS');
  assert.equal(initials('样例项目'), '样');
  assert.equal(tileColor('x', '#ff0000'), '#ff0000');
  assert.notEqual(tileColor('x', '#737373'), '#737373');
});
