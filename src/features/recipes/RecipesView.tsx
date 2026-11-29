import { ChefHat, Link2, Plus, Search } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Chip, cx, EmptyState, Spinner } from '../../components/ui';
import { TAG_LABELS } from '../../data/recipes';
import { useAllRecipes } from '../../hooks/recipes';
import type { Recipe, RecipeTag } from '../../types';
import { ImportRecipeSheet } from './ImportRecipeSheet';
import { RecipeSheet } from './RecipeSheet';

const FILTERS: RecipeTag[] = ['breakfast', 'lunch', 'dinner', 'snack', 'high-protein', 'batch', 'veggie'];

export function RecipesView() {
  const navigate = useNavigate();
  const { mine, all, loading } = useAllRecipes();
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState<RecipeTag | null>(null);
  const [open, setOpen] = useState<Recipe | null>(null);
  const [importing, setImporting] = useState(false);

  const match = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (r: Recipe) =>
      (!tag || r.tags.includes(tag)) && (!q || r.name.toLowerCase().includes(q) || r.ingredients.some((i) => i.name.toLowerCase().includes(q)));
  }, [query, tag]);

  const yours = (mine ?? []).filter(match);
  const starters = all.filter((r) => r.source === 'starter').filter(match);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-[1fr_auto] gap-2">
        <Button onClick={() => navigate('/food/recipes/new')}>
          <Plus className="size-5" aria-hidden="true" /> New recipe
        </Button>
        <Button variant="secondary" onClick={() => setImporting(true)} aria-label="Import a recipe from a web link">
          <Link2 className="size-4" aria-hidden="true" /> From link
        </Button>
      </div>

      <label className="flex min-h-12 items-center gap-2 rounded-xl border border-border bg-surface-2/60 px-3 focus-within:border-accent">
        <Search className="size-4 text-muted" aria-hidden="true" />
        <span className="sr-only">Search recipes</span>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search recipes or ingredients"
          className="min-w-0 flex-1 bg-transparent py-2 outline-none placeholder:text-muted/70"
        />
      </label>

      <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none]">
        <div className="flex w-max gap-1.5">
          {FILTERS.map((t) => (
            <Chip key={t} selected={tag === t} className="min-h-9 px-3" onClick={() => setTag(tag === t ? null : t)}>
              {TAG_LABELS[t]}
            </Chip>
          ))}
        </div>
      </div>

      {loading ? (
        <Spinner />
      ) : (
        <>
          <Section title="Your recipes">
            {yours.length === 0 ? (
              <EmptyState icon={<ChefHat className="size-8" />} title={mine?.length ? 'No matches' : 'No recipes yet'}>
                {mine?.length ? 'Try another search or tag.' : 'Build one from your saved foods, or copy a starter recipe below and make it yours.'}
              </EmptyState>
            ) : (
              yours.map((r) => <RecipeRow key={r.id} recipe={r} onOpen={() => setOpen(r)} />)
            )}
          </Section>
          {starters.length > 0 && (
            <Section title="Starter recipes">
              {starters.map((r) => (
                <RecipeRow key={r.id} recipe={r} onOpen={() => setOpen(r)} />
              ))}
            </Section>
          )}
        </>
      )}

      {open && <RecipeSheet recipe={open} onClose={() => setOpen(null)} />}
      {importing && <ImportRecipeSheet onClose={() => setImporting(false)} />}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-sm font-semibold tracking-wide text-muted uppercase">{title}</h2>
      {children}
    </section>
  );
}

function RecipeRow({ recipe: r, onOpen }: { recipe: Recipe; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex min-h-16 w-full items-center gap-3 rounded-2xl border border-border/60 bg-surface px-4 py-3 text-left transition active:scale-[0.99]"
    >
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{r.name}</span>
        <span className="block truncate text-xs text-muted">
          {r.tags
            .filter((t) => t !== 'high-protein')
            .map((t) => TAG_LABELS[t])
            .join(' · ')}
          {r.servings > 1 ? ` · makes ${r.servings}` : ''}
        </span>
      </span>
      <span className="shrink-0 text-right tabular-nums">
        <span className="block font-bold">{r.perServing.kcal}</span>
        <span className={cx('block text-[11px]', r.tags.includes('high-protein') ? 'font-semibold text-accent' : 'text-muted')}>P {Math.round(r.perServing.proteinG)} g</span>
      </span>
    </button>
  );
}
