import { Check } from 'lucide-react';
import { useState } from 'react';
import { useProfile } from '../../../app/StoreProvider';
import { BottomSheet } from '../../../components/BottomSheet';
import { Button, cx } from '../../../components/ui';
import { BODY_SITES, bodySettings, SITE_TIPS } from '../../../engines/measurements';
import type { BodySite } from '../../../types';

/** Choose which body sites appear in the logger, chips and history. */
export function SitesSheet({ onClose }: { onClose: () => void }) {
  const { profile, saveProfile } = useProfile();
  const settings = bodySettings(profile);
  const [sites, setSites] = useState<BodySite[]>(settings.sites);
  const toggle = (id: BodySite) => setSites((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  return (
    <BottomSheet
      open
      onClose={onClose}
      title="Measurement areas"
      footer={
        <Button
          block
          disabled={sites.length === 0}
          onClick={() => {
            saveProfile({ ...profile, body: { ...settings, sites } });
            onClose();
          }}
        >
          Save
        </Button>
      }
    >
      <p className="mb-3 text-sm text-muted">Hidden areas keep their history — turn them back on any time.</p>
      <ul className="flex flex-col gap-1">
        {BODY_SITES.map((s) => {
          const on = sites.includes(s.id);
          return (
            <li key={s.id}>
              <button
                type="button"
                role="checkbox"
                aria-checked={on}
                onClick={() => toggle(s.id)}
                className="flex min-h-12 w-full items-center gap-3 rounded-xl px-2 text-left hover:bg-surface-2"
              >
                <span
                  className={cx(
                    'flex size-6 shrink-0 items-center justify-center rounded-md border-2',
                    on ? 'border-accent bg-accent text-accent-ink' : 'border-border',
                  )}
                  aria-hidden="true"
                >
                  {on && <Check className="size-4" strokeWidth={3} />}
                </span>
                <span className="flex-1">
                  <span className="block font-medium">{s.label}</span>
                  <span className="block text-xs text-muted">{SITE_TIPS[s.id]}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </BottomSheet>
  );
}
