// A small, safe Markdown view for the file preview: headings, lists, tables, code, bold and
// inline code. Everything is set as text; links show their label only and are never opened.
export function renderMarkdown(body, text, node) {
  const inline = (tag, value) => {
    const block = node(tag);
    let offset = 0;
    for (const match of value.matchAll(/`([^`]+)`|\*\*([^*]+)\*\*|!?\[([^\]]*)\]\([^)]*\)/g)) {
      block.append(value.slice(offset, match.index));
      const [, code, bold, label] = match;
      block.append(code ? node('code', code) : bold ? node('strong', bold) : node('span', label, 'link-text'));
      offset = match.index + match[0].length;
    }
    block.append(value.slice(offset));
    return block;
  };
  const lines = String(text).split(/\r?\n/);
  const cells = line => line.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(s => s.trim().replaceAll('\\|', '|'));
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    const heading = /^(#{1,6})\s+(.+)/.exec(line);
    const item = /^([-*+]|\d+\.)\s+(.+)/.exec(line);
    if (line.startsWith('```')) {
      const start = ++i;
      while (i < lines.length && !lines[i].trim().startsWith('```')) i++;
      body.append(node('pre', lines.slice(start, i).join('\n')));
    } else if (heading) {
      body.append(inline(`h${heading[1].length}`, heading[2]));
    } else if (line.includes('|') && lines[i + 1]?.includes('|') && cells(lines[i + 1]).every(s => /^:?-+:?$/.test(s))) {
      const table = node('table');
      const row = (tag, value) => { const tr = node('tr'); for (const c of cells(value)) tr.append(inline(tag, c)); table.append(tr); };
      row('th', line);
      i++;
      while (lines[i + 1]?.includes('|')) row('td', lines[++i]);
      const wrap = node('div', undefined, 'table-wrap'); wrap.append(table);
      body.append(wrap);
    } else if (item) {
      const tag = item[1].endsWith('.') ? 'ol' : 'ul';
      if (body.lastElementChild?.localName !== tag) body.append(node(tag));
      body.lastElementChild.append(inline('li', item[2]));
    } else body.append(inline('p', line));
  }
}
