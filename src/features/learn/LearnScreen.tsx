import { ChevronRight, Search } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { SubScreenHeader } from '../../components/AppShell';
import { Markdown } from '../../components/Markdown';
import { Chip, EmptyState } from '../../components/ui';
import { ARTICLES, CATEGORY_ORDER, getArticle, searchArticles } from '../../data/learn';

/** /learn — searchable bundled guides (work offline). /learn/:slug — one article. */
export default function LearnScreen() {
  const { slug } = useParams();
  return slug ? <ArticleView slug={slug} /> : <LearnList />;
}

function LearnList() {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const results = searchArticles(query, category);
  const categories = CATEGORY_ORDER.filter((c) => ARTICLES.some((a) => a.category === c));

  return (
    <div className="flex flex-col gap-4">
      <SubScreenHeader title="Learn" fallback="/" />
      <p className="-mt-3 text-sm text-muted">Short, practical guides. They work offline.</p>
      <label className="flex min-h-12 items-center gap-2 rounded-xl border border-border bg-surface-2/60 px-3 focus-within:border-accent">
        <Search className="size-4 text-muted" aria-hidden="true" />
        <span className="sr-only">Search guides</span>
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search, e.g. protein, deload" className="min-w-0 flex-1 bg-transparent py-2 outline-none placeholder:text-muted/70" />
      </label>
      <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none]">
        <div className="flex w-max gap-1.5">
          {categories.map((c) => (
            <Chip key={c} selected={category === c} className="min-h-9 px-3" onClick={() => setCategory(category === c ? null : c)}>
              {c}
            </Chip>
          ))}
        </div>
      </div>
      {results.length === 0 ? (
        <EmptyState title="No guides match">Try a different word.</EmptyState>
      ) : (
        <ul className="flex flex-col gap-2">
          {results.map((a) => (
            <li key={a.slug}>
              <Link to={`/learn/${a.slug}`} className="flex min-h-16 items-center gap-3 rounded-2xl border border-border/60 bg-surface px-4 py-3 active:scale-[0.99]">
                <span className="min-w-0 flex-1">
                  <span className="block text-[11px] font-semibold tracking-wide text-accent uppercase">
                    {a.category} · {a.minutes} min
                  </span>
                  <span className="block font-semibold">{a.title}</span>
                  <span className="block text-sm text-muted">{a.summary}</span>
                </span>
                <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className="pb-2 text-center text-xs text-muted">General information, not medical advice. Speak to your GP about health concerns.</p>
    </div>
  );
}

function ArticleView({ slug }: { slug: string }) {
  const article = getArticle(slug);
  if (!article) {
    return (
      <div className="flex flex-col gap-4">
        <SubScreenHeader title="Learn" fallback="/learn" />
        <EmptyState title="Guide not found" />
      </div>
    );
  }
  const related = ARTICLES.filter((a) => a.category === article.category && a.slug !== article.slug).slice(0, 3);
  return (
    <article className="flex flex-col gap-4 pb-4">
      <SubScreenHeader title={article.title} fallback="/learn" />
      <p className="-mt-3 text-xs font-semibold tracking-wide text-accent uppercase">
        {article.category} · {article.minutes} min read
      </p>
      <Markdown blocks={article.blocks} />
      {related.length > 0 && (
        <section className="mt-4">
          <h2 className="mb-2 text-sm font-semibold tracking-wide text-muted uppercase">More on {article.category.toLowerCase()}</h2>
          <ul className="flex flex-col gap-2">
            {related.map((a) => (
              <li key={a.slug}>
                <Link to={`/learn/${a.slug}`} className="flex min-h-12 items-center justify-between gap-2 rounded-xl bg-surface-2/50 px-4 py-2 text-sm font-medium">
                  {a.title} <ChevronRight className="size-4 text-muted" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}
