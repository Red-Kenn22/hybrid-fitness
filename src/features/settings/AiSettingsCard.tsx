import { ExternalLink, KeyRound, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { Button, Card, SectionTitle, TextField } from '../../components/ui';
import { useGemini } from '../../hooks/useGemini';
import { GeminiError, setGeminiConfig, testKey } from '../../lib/gemini';

/** Optional bring-your-own Gemini key for label scanning, plate photos and recipe links. */
export function AiSettingsCard() {
  const cfg = useGemini();
  const [key, setKey] = useState('');
  const [models, setModels] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const save = async (k: string) => {
    setBusy(true);
    setMessage(null);
    try {
      const r = await testKey(k.trim());
      setGeminiConfig({ key: k.trim(), model: r.model });
      setModels(r.models);
      setKey('');
      setMessage(`Key works. Using ${r.model}.`);
    } catch (e) {
      setMessage(e instanceof GeminiError ? e.message : 'Couldn’t check that key.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="flex flex-col gap-3">
      <SectionTitle>AI helpers (optional)</SectionTitle>
      <p className="flex items-start gap-2 text-sm text-muted">
        <Sparkles className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
        Read nutrition labels, estimate a plate from a photo and import recipes from a web link, using your own free Google Gemini key.
      </p>
      {cfg ? (
        <>
          <p className="flex items-center gap-2 text-sm">
            <KeyRound className="size-4 text-accent" aria-hidden="true" /> Key saved on this phone · model <span className="font-semibold">{cfg.model}</span>
          </p>
          {models.length > 1 && (
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-muted">Model</span>
              <select
                value={cfg.model}
                onChange={(e) => setGeminiConfig({ ...cfg, model: e.target.value })}
                className="min-h-12 w-full rounded-xl border border-border bg-surface-2/60 px-3 text-text outline-none focus:border-accent"
              >
                {models.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" disabled={busy} onClick={() => void save(cfg.key)}>
              {busy ? 'Checking…' : 'Re-test key'}
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                setGeminiConfig(null);
                setModels([]);
                setMessage('Key removed from this phone.');
              }}
            >
              Remove key
            </Button>
          </div>
        </>
      ) : (
        <>
          <TextField label="Gemini API key" type="password" autoComplete="off" value={key} onChange={setKey} placeholder="Paste your key" />
          <Button block disabled={busy || key.trim().length < 20} onClick={() => void save(key)}>
            {busy ? 'Checking…' : 'Save and test key'}
          </Button>
          <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-accent">
            Get a free key from Google AI Studio <ExternalLink className="size-3.5" aria-hidden="true" />
          </a>
        </>
      )}
      {message && <p className="rounded-xl bg-surface-2/60 p-3 text-sm" role="status">{message}</p>}
      <p className="text-xs text-muted">
        The key stays on this phone only (it isn’t synced). Photos and links you use with these features are sent to Google. On the free tier, Google may use them to improve its products. AI estimates can be wrong, so always check before saving.
      </p>
    </Card>
  );
}
