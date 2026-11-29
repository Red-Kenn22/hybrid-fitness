import { Download, X } from 'lucide-react';
import { useState } from 'react';
import { useInstallPrompt } from '../hooks/useInstallPrompt';
import { Button, Card, IconButton } from './ui';

const DISMISS_KEY = 'hybrid:installDismissed';

function readDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISS_KEY) === '1';
  } catch {
    return false;
  }
}

/** Android Chrome install prompt; hidden once installed or dismissed (UI preference only). */
export function InstallBanner() {
  const { canInstall, install } = useInstallPrompt();
  const [dismissed, setDismissed] = useState(readDismissed);
  if (!canInstall || dismissed) return null;

  const dismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      /* ignore */
    }
  };

  return (
    <Card className="flex items-center gap-3 border-accent/50 py-3">
      <Download className="size-6 shrink-0 text-accent" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">Install Hybrid</p>
        <p className="text-xs text-muted">Full-screen, home-screen icon, works offline.</p>
      </div>
      <Button className="min-h-10 px-3" onClick={() => void install()}>
        Install
      </Button>
      <IconButton label="Dismiss install prompt" onClick={dismiss} className="-mr-2">
        <X className="size-5 text-muted" />
      </IconButton>
    </Card>
  );
}
