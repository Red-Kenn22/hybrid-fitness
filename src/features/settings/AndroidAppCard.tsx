import { Download, Smartphone } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button, Card, SectionTitle } from '../../components/ui';
import { APK_URL, installedBuild, isNative, latestBuild, RELEASES_URL } from '../../native/platform';

/** Website: where to get the Android app. Android app: version and update check. */
export function AndroidAppCard() {
  const [mine, setMine] = useState<number | null>(null);
  const [latest, setLatest] = useState<number | null | undefined>(undefined);

  useEffect(() => {
    if (isNative) void installedBuild().then(setMine);
  }, []);

  const check = async () => {
    setLatest(undefined);
    setLatest(await latestBuild());
  };

  if (!isNative) {
    return (
      <Card className="flex flex-col gap-3">
        <SectionTitle>Android app</SectionTitle>
        <p className="flex items-start gap-2 text-sm text-muted">
          <Smartphone className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
          The Android app adds run tracking with the screen off and a live run notification. Your data is the same: sign in with the same account.
        </p>
        <a href={APK_URL} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-surface-2 px-4 text-[15px] font-semibold">
          <Download className="size-4" aria-hidden="true" /> Download the Android app (APK)
        </a>
        <p className="text-xs text-muted">
          On your phone: open the download, allow “Install unknown apps” for your browser when asked, then install. Updates install over the top.
        </p>
      </Card>
    );
  }

  return (
    <Card className="flex flex-col gap-3">
      <SectionTitle>Android app</SectionTitle>
      <p className="text-sm text-muted">Installed build {mine ?? '…'}.</p>
      <Button variant="secondary" block onClick={() => void check()}>
        Check for updates
      </Button>
      {latest !== undefined &&
        (latest && mine && latest > mine ? (
          <a href={APK_URL} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-accent px-4 text-[15px] font-semibold text-accent-ink">
            <Download className="size-4" aria-hidden="true" /> Download build {latest}
          </a>
        ) : (
          <p className="text-sm" role="status">
            {latest ? 'You’re on the latest version.' : (
              <>
                Couldn’t check right now. See{' '}
                <a href={RELEASES_URL} target="_blank" rel="noopener noreferrer" className="font-medium text-accent">
                  releases
                </a>
                .
              </>
            )}
          </p>
        ))}
    </Card>
  );
}
