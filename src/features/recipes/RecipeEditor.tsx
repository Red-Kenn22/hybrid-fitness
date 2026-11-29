import { Plus, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useStore } from '../../app/StoreProvider';
import { SubScreenHeader } from '../../components/AppShell';
import { NumInput } from '../../components/NumInput';
import { Button, Card, Chip, IconButton, parseNum, Spinner, TextField } from '../../components/ui';
import { getStarter, TAG_LABELS } from '../../data/recipes';
import { macrosForGrams } from '../../engines/macros';
import { perServing, recipeTotals } from '../../engines/mealPlanner';
import { persist } from '../../firebase/repositories';
import { useFoods } from '../../hooks/data';
import { useRecipes } from '../../hooks/recipes';
import { newId } from '../../lib/ids';
import type { Recipe, RecipeIngredient, RecipeTag } from '../../types';
import { AddFoodSheet } from '../nutrition/AddFoodSheet';
import { MacroLine } from '../nutrition/MacroLine';

const TAGS = Object.keys(TAG_LABELS) as RecipeTag[];

/** /food/recipes/new (optionally ?from=<recipe id> to copy) and /food/recipes/:id */
export default function RecipeEditor() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const recipes = useRecipes();
  const fromId = params.get('from');
  const location = useLocation();
  const imported = (location.state as { draft?: Recipe; source?: string } | null) ?? null;

  if (recipes === null) return <Spinner />;
  const existing = id ? recipes.find((r) => r.id === id) : undefined;
  const source = existing ?? (fromId ? (getStarter(fromId) ?? recipes.find((r) => r.id === fromId)) : imported?.draft);
  if (id && !existing) return <p className="p-6 text-center text-muted">Recipe not found.</p>;
  return <Editor key={id ?? fromId ?? (imported?.draft ? 'import' : 'new')} initial={source} editingId={existing?.id} importedFrom={!id && !fromId ? imported?.source : undefined} />;
}

function Editor({ initial, editingId, importedFrom }: { initial?: Recipe; editingId?: string; importedFrom?: string }) {
  const store = useStore();
  const navigate = useNavigate();
  const foods = useFoods() ?? [];
  const [name, setName] = useState(initial ? (editingId || importedFrom ? initial.name : `${initial.name}${initial.source === 'starter' ? '' : ' (copy)'}`) : '');
  const [servings, setServings] = useState<number | undefined>(initial?.servings ?? 1);
  const [tags, setTags] = useState<RecipeTag[]>(initial?.tags ?? []);
  const [ingredients, setIngredients] = useState<RecipeIngredient[]>(initial?.ingredients ?? []);
  const [steps, setSteps] = useState((initial?.steps ?? []).join('\n'));
  const [prepMin, setPrepMin] = useState<number | undefined>(initial?.prepMin);
  const [adding, setAdding] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const s = servings && servings > 0 ? servings : 1;
  const totals = useMemo(() => recipeTotals(ingredients), [ingredients]);
  const each = useMemo(() => perServing(ingredients, s), [ingredients, s]);
  const valid = name.trim().length > 0 && ingredients.length > 0 && ingredients.every((i) => i.grams > 0);

  useEffect(() => setConfirmDelete(false), [editingId]);

  const save = () => {
    if (!valid) return;
    const now = Date.now();
    const recipe: Recipe = {
      id: editingId ?? newId(),
      name: name.trim(),
      servings: s,
      ingredients,
      steps: steps.split('\n').map((l) => l.trim()).filter(Boolean),
      tags,
      perServing: each,
      source: 'custom',
      createdAt: editingId && initial ? initial.createdAt : now,
      updatedAt: now,
    };
    if (prepMin && prepMin > 0) recipe.prepMin = Math.round(prepMin);
    persist(store.recipes.save(recipe));
    navigate('/food?view=recipes', { replace: true });
  };

  return (
    <div className="flex flex-col gap-4 pb-4">
      <SubScreenHeader title={editingId ? 'Edit recipe' : 'New recipe'} fallback="/food?view=recipes" />

      {importedFrom && (
        <p className="rounded-xl bg-accent/10 p-3 text-sm">
          Imported with AI from <span className="break-all font-medium">{importedFrom}</span>. Check the ingredients, grams and tags, then save. Ingredients without a match in your foods use estimated nutrition.
        </p>
      )}
      <TextField label="Name" value={name} onChange={setName} placeholder="e.g. Chicken fajita bowls" />
      <div className="grid grid-cols-2 gap-3">
        <NumInput label="Servings" value={servings} onValue={setServings} decimal={false} hint="Portions it makes" />
        <NumInput label="Prep time" unit="min" value={prepMin} onValue={setPrepMin} decimal={false} placeholder="—" />
      </div>

      <div>
        <p className="mb-2 text-sm font-medium text-muted">Tags (used by the meal planner)</p>
        <div className="flex flex-wrap gap-2">
          {TAGS.map((t) => (
            <Chip key={t} selected={tags.includes(t)} className="min-h-10" onClick={() => setTags((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t]))}>
              {TAG_LABELS[t]}
            </Chip>
          ))}
        </div>
      </div>

      <Card className="sticky top-0 z-10 py-3">
        <p className="text-xs font-semibold tracking-wide text-muted uppercase">Per serving</p>
        <p className="text-2xl font-extrabold tabular-nums">
          {each.kcal} <span className="text-sm font-medium text-muted">kcal</span>
        </p>
        <MacroLine m={each} />
        {s > 1 && <p className="mt-1 text-xs text-muted tabular-nums">Whole recipe: {totals.kcal} kcal · P {totals.proteinG} g</p>}
      </Card>

      <section aria-labelledby="ingredients-title">
        <h2 id="ingredients-title" className="mb-2 text-sm font-semibold tracking-wide text-muted uppercase">
          Ingredients
        </h2>
        {ingredients.length === 0 ? (
          <p className="mb-2 text-sm text-muted">Add ingredients from your saved foods, Open Food Facts or a barcode scan.</p>
        ) : (
          <ul className="mb-2 flex flex-col divide-y divide-border/60 overflow-hidden rounded-2xl border border-border/60 bg-surface">
            {ingredients.map((ing, i) => (
              <li key={`${ing.name}${i}`} className="flex items-center gap-2 py-1.5 pr-1 pl-3">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{ing.name}</span>
                  <span className="block text-xs text-muted tabular-nums">{macrosForGrams(ing.per100g, ing.grams).kcal} kcal</span>
                </span>
                <label className="flex min-h-11 items-center rounded-xl border border-border bg-surface-2/60 px-2 focus-within:border-accent">
                  <span className="sr-only">{ing.name} grams</span>
                  <input
                    inputMode="decimal"
                    defaultValue={String(ing.grams)}
                    onFocus={(e) => e.currentTarget.select()}
                    onChange={(e) => {
                      const g = parseNum(e.target.value);
                      setIngredients((cur) => cur.map((x, j) => (j === i ? { ...x, grams: g && g > 0 ? g : 0 } : x)));
                    }}
                    className="w-14 bg-transparent text-right tabular-nums outline-none"
                  />
                  <span className="pl-1 text-xs text-muted">g</span>
                </label>
                <IconButton label={`Remove ${ing.name}`} onClick={() => setIngredients((cur) => cur.filter((_, j) => j !== i))}>
                  <X className="size-4" />
                </IconButton>
              </li>
            ))}
          </ul>
        )}
        <Button variant="secondary" block onClick={() => setAdding(true)}>
          <Plus className="size-4" aria-hidden="true" /> Add ingredient
        </Button>
      </section>

      <label className="block">
        <span className="mb-1 block text-sm font-medium text-muted">Method (one step per line, optional)</span>
        <textarea
          value={steps}
          onChange={(e) => setSteps(e.target.value)}
          rows={5}
          className="w-full rounded-xl border border-border bg-surface-2/60 p-3 text-text outline-none placeholder:text-muted/70 focus:border-accent"
          placeholder={'Cook the rice.\nFry the chicken…'}
        />
      </label>

      <div className="flex gap-2">
        {editingId &&
          (confirmDelete ? (
            <Button
              variant="danger"
              onClick={() => {
                persist(store.recipes.remove(editingId));
                navigate('/food?view=recipes', { replace: true });
              }}
            >
              Delete recipe
            </Button>
          ) : (
            <Button variant="secondary" onClick={() => setConfirmDelete(true)} aria-label="Delete recipe">
              <Trash2 className="size-4" aria-hidden="true" />
            </Button>
          ))}
        <Button block onClick={save} disabled={!valid}>
          Save recipe
        </Button>
      </div>

      <AddFoodSheet
        open={adding}
        slot="dinner"
        foods={foods}
        mode="ingredient"
        onClose={() => setAdding(false)}
        onAddFood={(food, grams) => {
          const item: RecipeIngredient = { foodId: food.id, name: food.name, grams: Math.round(grams), per100g: food.per100g };
          setIngredients((cur) => [...cur, item]);
        }}
      />
    </div>
  );
}
