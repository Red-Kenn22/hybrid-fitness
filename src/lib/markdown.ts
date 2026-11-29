/**
 * Tiny Markdown subset for the bundled Learn articles: front matter, ## / ### headings,
 * paragraphs, - and 1. lists, > callouts, **bold**, *italic* and [links](url). Parsed to
 * plain data and rendered as React elements (never innerHTML).
 */

export type Inline = { type: 'text'; text: string } | { type: 'strong'; text: string } | { type: 'em'; text: string } | { type: 'link'; text: string; href: string };

export type Block =
  | { type: 'h2' | 'h3' | 'p' | 'quote'; content: Inline[] }
  | { type: 'ul' | 'ol'; items: Inline[][] };

export function parseFrontMatter(md: string): { meta: Record<string, string>; body: string } {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(md);
  if (!m) return { meta: {}, body: md };
  const meta: Record<string, string> = {};
  for (const line of m[1]!.split(/\r?\n/)) {
    const i = line.indexOf(':');
    if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return { meta, body: md.slice(m[0].length) };
}

const INLINE = /\*\*(.+?)\*\*|\*(.+?)\*|\[([^\]]+)\]\(([^)\s]+)\)/g;

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  for (const m of text.matchAll(INLINE)) {
    if (m.index > last) out.push({ type: 'text', text: text.slice(last, m.index) });
    if (m[1] !== undefined) out.push({ type: 'strong', text: m[1] });
    else if (m[2] !== undefined) out.push({ type: 'em', text: m[2] });
    else if (m[3] !== undefined && m[4] !== undefined) out.push({ type: 'link', text: m[3], href: m[4] });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ type: 'text', text: text.slice(last) });
  return out;
}

export function parseMarkdown(body: string): Block[] {
  const blocks: Block[] = [];
  let para: string[] = [];
  let list: { type: 'ul' | 'ol'; items: string[] } | null = null;
  const flush = () => {
    if (para.length) blocks.push({ type: 'p', content: parseInline(para.join(' ')) });
    para = [];
    if (list) blocks.push({ type: list.type, items: list.items.map(parseInline) });
    list = null;
  };
  for (const raw of body.split(/\r?\n/)) {
    const line = raw.trimEnd();
    if (!line.trim()) {
      flush();
      continue;
    }
    let m: RegExpExecArray | null;
    if ((m = /^(#{2,3})\s+(.*)$/.exec(line))) {
      flush();
      blocks.push({ type: m[1] === '##' ? 'h2' : 'h3', content: parseInline(m[2]!) });
    } else if ((m = /^>\s?(.*)$/.exec(line))) {
      flush();
      blocks.push({ type: 'quote', content: parseInline(m[1]!) });
    } else if ((m = /^\s*[-*]\s+(.*)$/.exec(line)) || (m = /^\s*\d+\.\s+(.*)$/.exec(line))) {
      const type = /^\s*\d+\./.test(line) ? 'ol' : 'ul';
      if (para.length || (list && list.type !== type)) flush();
      list ??= { type, items: [] };
      list.items.push(m[1]!);
    } else if (list && /^\s{2,}\S/.test(raw)) {
      // Indented continuation of the previous list item.
      list.items[list.items.length - 1] += ` ${line.trim()}`;
    } else {
      if (list) flush();
      para.push(line.trim());
    }
  }
  flush();
  return blocks;
}

/** Plain text (for search). */
export function plainText(body: string): string {
  return body.replace(/[#>*_[\]()`-]/g, ' ').replace(/\s+/g, ' ').trim();
}
