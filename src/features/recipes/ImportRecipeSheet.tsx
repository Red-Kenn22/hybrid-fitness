import { Link2, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BottomSheet } from '../../components/BottomSheet';
import { Button, TextField } from '../../components/ui';
import { useFoods } from '../../hooks/data';
import { useGemini } from '../../hooks/useGemini';
import { draftFromImport, importRecipeFromUrl } from '../nutrition/ai/aiActions';

const isUrl = (s: string) => {
  try {
    const u = new URL(s.trim());
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
};

/** Paste a recipe link; Gemini reads the page and the recipe editor opens pre-filled to check. */
export function ImportRecipeSheet({ onClose }: { onClose: () => void }) {
  const cfg = useGemini();
  const foods = useFoods() ?? [];
  const navigate = useNavigate();
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      const imported = await importRecipeFromUrl(url.trim());
      navigate('/food/recipes/new', { state: { draft: draftFromImport(imported, foods), source: url.trim() } });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t import that recipe.');
      setBusy(false);
    }
  };

  return (
    <BottomSheet
      open
      onClose={onClose}
      title="Import a recipe from a link"
      footer={
        cfg && (
          <Button block disabled={busy || !isUrl(url)} onClick={() => void run()}>
            <Sparkles className="size-4" aria-hidden="true" /> {busy ? 'Reading the recipe…' : 'Import recipe'}
          </Button>
        )
      }
    >
      {cfg ? (
        <div className="flex flex-col gap-3">
          <TextField label="Recipe web address" type="url" inputMode="url" value={url} onChange={setUrl} placeholder="https://…" autoComplete="off" />
          {error && (
            <p className="rounded-xl bg-danger/15 p-3 text-sm text-danger" role="alert">
              {error}
            </p>
          )}
          <p className="text-xs text-muted">
            Gemini reads the page and converts the ingredients to grams with estimated nutrition, using your saved foods where they match. You’ll get the recipe editor to check and fix everything before it’s saved. Pages behind a login or paywall can’t be read.
          </p>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 py-4 text-center">
          <Link2 className="size-8 text-accent" aria-hidden="true" />
          <p className="text-sm text-muted">Importing from a link uses your free Google Gemini key. Add one in Settings → AI helpers.</p>
          <Link to="/settings" className="min-h-11 rounded-xl bg-surface-2 px-4 py-2.5 text-sm font-semibold">
            Open Settings
          </Link>
        </div>
      )}
    </BottomSheet>
  );
}
