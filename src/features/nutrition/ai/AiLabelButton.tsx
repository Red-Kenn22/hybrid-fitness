import { ScanText } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../../../components/ui';
import type { LabelResult } from '../../../engines/aiParse';
import { useGemini } from '../../../hooks/useGemini';
import { readLabel } from './aiActions';

/** "Read a nutrition label" with the user's Gemini key; fills the custom food form. */
export function AiLabelButton({ onResult }: { onResult: (label: LabelResult) => void }) {
  const cfg = useGemini();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!cfg) {
    return (
      <p className="rounded-xl bg-surface-2/50 p-3 text-xs text-muted">
        Tip: add a free Gemini key in{' '}
        <Link to="/settings" className="font-medium text-accent">
          Settings
        </Link>{' '}
        and you can fill this in by photographing the label.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <Button variant="secondary" block disabled={busy} onClick={() => input.current?.click()}>
        <ScanText className="size-4" aria-hidden="true" /> {busy ? 'Reading the label…' : 'Photograph the nutrition label'}
      </Button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          setBusy(true);
          setError(null);
          try {
            onResult(await readLabel(f));
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Couldn’t read that label.');
          } finally {
            setBusy(false);
          }
        }}
      />
      {error && <p className="text-sm text-danger" role="alert">{error}</p>}
    </div>
  );
}
