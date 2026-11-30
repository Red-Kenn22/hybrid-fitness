import { Download, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { useStore } from '../../app/StoreProvider';
import { BottomSheet } from '../../components/BottomSheet';
import { Button, Card, SectionTitle, Segmented } from '../../components/ui';
import { formatUK, todayKey } from '../../engines/dates';
import { backupCounts, parseBackup } from '../../lib/backup';
import type { BackupData } from '../../types';
import { isNative, shareTextFile } from '../../native/platform';

/** Download everything as one JSON file, or restore a file into this account. */
export function BackupCard() {
  const store = useStore();
  const file = useRef<HTMLInputElement>(null);
  const [photos, setPhotos] = useState<'no' | 'yes'>('no');
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState<BackupData | null>(null);
  const [withProfile, setWithProfile] = useState(true);

  const download = async () => {
    setBusy('Preparing your backup…');
    setMessage(null);
    try {
      const data = await store.backup.dump({ photos: photos === 'yes' });
      const json = JSON.stringify(data);
      const blob = new Blob([json], { type: 'application/json' });
      const c = backupCounts(data);
      if (isNative) {
        // Android app: no browser downloads, so save via the share sheet (Drive, Files…).
        await shareTextFile(`hybrid-backup-${todayKey()}.json`, json, 'Save your Hybrid backup');
        setMessage(`Backup ready (${(blob.size / 1024 / 1024).toFixed(1)} MB): ${c.days} days, ${c.workouts} sessions, ${c.recipes} recipes, ${c.photos} photos. Choose Drive or Files to keep it.`);
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `hybrid-backup-${todayKey()}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setMessage(`Backup downloaded (${(blob.size / 1024 / 1024).toFixed(1)} MB): ${c.days} days, ${c.workouts} sessions, ${c.recipes} recipes, ${c.photos} photos.`);
    } catch (e) {
      setMessage(e instanceof Error ? `Backup failed: ${e.message}` : 'Backup failed.');
    } finally {
      setBusy(null);
    }
  };

  const pick = async (f: File) => {
    setMessage(null);
    try {
      setPending(parseBackup(JSON.parse(await f.text())));
    } catch (e) {
      setMessage(e instanceof SyntaxError ? 'That file isn’t valid JSON.' : e instanceof Error ? e.message : 'Couldn’t read that file.');
    }
  };

  const restore = async () => {
    if (!pending) return;
    setBusy('Restoring…');
    try {
      const n = await store.backup.restore(pending, { profile: withProfile });
      setMessage(`Restored ${n.toLocaleString('en-GB')} items. Anything with the same date or id was replaced; nothing was deleted.`);
      setPending(null);
    } catch (e) {
      setMessage(e instanceof Error ? `Restore failed: ${e.message}` : 'Restore failed.');
    } finally {
      setBusy(null);
    }
  };

  const counts = pending ? backupCounts(pending) : null;

  return (
    <Card className="flex flex-col gap-3">
      <SectionTitle>Backup &amp; restore</SectionTitle>
      <p className="text-sm text-muted">Download all your data as one file to keep safe, or move it to another account (for example from Demo Mode).</p>
      <Segmented
        value={photos}
        onChange={setPhotos}
        options={[
          { value: 'no', label: 'Photo previews only' },
          { value: 'yes', label: 'Full-size photos' },
        ]}
      />
      <Button variant="secondary" block disabled={!!busy} onClick={() => void download()}>
        <Download className="size-4" aria-hidden="true" /> Download backup
      </Button>
      <Button variant="secondary" block disabled={!!busy} onClick={() => file.current?.click()}>
        <Upload className="size-4" aria-hidden="true" /> Restore from a backup file
      </Button>
      <input
        ref={file}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void pick(f);
          e.target.value = '';
        }}
      />
      {busy && <p className="text-sm text-muted" role="status">{busy}</p>}
      {message && <p className="rounded-xl bg-surface-2/60 p-3 text-sm" role="status">{message}</p>}

      {pending && counts && (
        <BottomSheet
          open
          onClose={() => setPending(null)}
          title="Restore this backup?"
          footer={
            <Button block disabled={!!busy} onClick={() => void restore()}>
              {busy ?? 'Restore into this account'}
            </Button>
          }
        >
          <div className="flex flex-col gap-3">
            <p className="text-sm text-muted">
              {pending.exportedAt ? `Made ${formatUK(pending.exportedAt.slice(0, 10))}. ` : ''}It contains:
            </p>
            <ul className="grid grid-cols-2 gap-1.5 text-sm">
              <li>{counts.days} days of logs</li>
              <li>{counts.foods} foods</li>
              <li>{counts.recipes} recipes</li>
              <li>{counts.meals} saved meals</li>
              <li>{counts.plans} meal plans</li>
              <li>{counts.workouts} workouts</li>
              <li>{counts.cycles} cycles</li>
              <li>{counts.photos} photos</li>
            </ul>
            {pending.profile && (
              <label className="flex min-h-11 items-center gap-3 text-sm">
                <input type="checkbox" checked={withProfile} onChange={(e) => setWithProfile(e.target.checked)} className="size-5 accent-[var(--accent)]" />
                Also restore profile and settings (targets, habits, sections, plans)
              </label>
            )}
            <p className="text-xs text-muted">Items with the same date or id are replaced by the backup’s version. Nothing in this account is deleted.</p>
          </div>
        </BottomSheet>
      )}
    </Card>
  );
}
