import { describe, expect, it } from 'vitest';
import { ARTICLES, getArticle, searchArticles } from '../data/learn';
import { parseFrontMatter, parseInline, parseMarkdown } from './markdown';

describe('markdown subset', () => {
  it('reads front matter', () => {
    const { meta, body } = parseFrontMatter('---\ntitle: Hello: world\nminutes: 3\n---\n\nBody');
    expect(meta).toEqual({ title: 'Hello: world', minutes: '3' });
    expect(body.trim()).toBe('Body');
  });

  it('parses inline bold, italic and links', () => {
    expect(parseInline('a **b** *c* [d](https://x.uk) e')).toEqual([
      { type: 'text', text: 'a ' },
      { type: 'strong', text: 'b' },
      { type: 'text', text: ' ' },
      { type: 'em', text: 'c' },
      { type: 'text', text: ' ' },
      { type: 'link', text: 'd', href: 'https://x.uk' },
      { type: 'text', text: ' e' },
    ]);
  });

  it('parses headings, paragraphs, lists, nested items and callouts', () => {
    const blocks = parseMarkdown('## Title\n\nLine one\nline two\n\n- a\n- b\n  - b2\n\n1. one\n2. two\n\n> careful');
    expect(blocks.map((b) => b.type)).toEqual(['h2', 'p', 'ul', 'ol', 'quote']);
    expect(blocks[1]).toEqual({ type: 'p', content: [{ type: 'text', text: 'Line one line two' }] });
    expect(blocks[2]).toMatchObject({ type: 'ul', items: [[{ text: 'a' }], [{ text: 'b' }], [{ text: 'b2' }]] });
  });
});

describe('bundled articles', () => {
  it('load with titles, categories and content', () => {
    expect(ARTICLES.length).toBeGreaterThanOrEqual(14);
    for (const a of ARTICLES) {
      expect(a.title.length).toBeGreaterThan(3);
      expect(a.summary.length).toBeGreaterThan(10);
      expect(a.blocks.length).toBeGreaterThan(3);
      expect(a.category).not.toBe('Other');
    }
    expect(getArticle('protein')?.title).toBe('Protein: how much and when');
    expect(getArticle('hybrid-fuelling')?.category).toBe('Nutrition');
    expect(getArticle('watch-recovery')?.category).toBe('Recovery');
  });
  it('are searchable', () => {
    expect(searchArticles('deload').map((a) => a.slug)).toContain('recovery');
    expect(searchArticles('glycogen').map((a) => a.slug)).toContain('hybrid-fuelling');
    expect(searchArticles('luteal').map((a) => a.slug)).toContain('watch-recovery');
    expect(searchArticles('', 'Cycle').map((a) => a.slug)).toEqual(['cycle-training']);
    expect(searchArticles('zzzz')).toEqual([]);
  });
});
