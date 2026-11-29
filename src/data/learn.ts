import { parseFrontMatter, parseMarkdown, plainText, type Block } from '../lib/markdown';

/** Bundled Learn articles (Markdown in src/data/learn, 0 Firestore reads, work offline). */
export interface Article {
  slug: string;
  title: string;
  category: string;
  summary: string;
  minutes: number;
  blocks: Block[];
  searchText: string;
}

const files = import.meta.glob('./learn/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

export const CATEGORY_ORDER = ['Nutrition', 'Training', 'Running', 'Recovery', 'Progress', 'Cycle'];

export const ARTICLES: readonly Article[] = Object.entries(files)
  .map(([path, raw]) => {
    const { meta, body } = parseFrontMatter(raw);
    const slug = path.split('/').pop()!.replace(/\.md$/, '');
    return {
      slug,
      title: meta.title ?? slug,
      category: meta.category ?? 'Other',
      summary: meta.summary ?? '',
      minutes: Number(meta.minutes) || 2,
      blocks: parseMarkdown(body),
      searchText: `${meta.title ?? ''} ${meta.summary ?? ''} ${plainText(body)}`.toLowerCase(),
    };
  })
  .sort((a, b) => CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category) || a.title.localeCompare(b.title));

export const getArticle = (slug: string | undefined) => ARTICLES.find((a) => a.slug === slug);

export function searchArticles(query: string, category?: string | null): Article[] {
  const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
  return ARTICLES.filter((a) => (!category || a.category === category) && tokens.every((t) => a.searchText.includes(t)));
}
