import { FlaskConical, LogIn, Mail } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Button, Card, Segmented, TextField } from '../../components/ui';
import { friendlyAuthError, useAuth } from './AuthProvider';

export function SignInScreen() {
  const auth = useAuth();
  const [tab, setTab] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      await fn();
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void run(() => (tab === 'signin' ? auth.signInWithEmail(email, password) : auth.signUpWithEmail(email, password)));
  };

  return (
    <main className="pt-safe mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-4 py-10">
      <header className="text-center">
        <img src={`${import.meta.env.BASE_URL}pwa-192x192.png`} alt="" className="mx-auto mb-4 size-20 rounded-3xl" />
        <h1 className="text-3xl font-extrabold tracking-tight">Hybrid</h1>
        <p className="mt-1 text-muted">Strength, food, habits &amp; cycle — offline-first, free forever.</p>
      </header>

      {auth.firebaseAvailable ? (
        <Card className="flex flex-col gap-4">
          <Button variant="secondary" block disabled={busy} onClick={() => void run(auth.signInWithGoogle)}>
            <LogIn className="size-5" aria-hidden="true" /> Continue with Google
          </Button>
          <div className="flex items-center gap-3 text-xs text-muted">
            <span className="h-px flex-1 bg-border" /> or use email <span className="h-px flex-1 bg-border" />
          </div>
          <Segmented
            value={tab}
            onChange={setTab}
            options={[
              { value: 'signin', label: 'Sign in' },
              { value: 'signup', label: 'Create account' },
            ]}
          />
          <form onSubmit={onSubmit} className="flex flex-col gap-3">
            <TextField label="Email" type="email" autoComplete="email" required value={email} onChange={setEmail} />
            <TextField
              label="Password"
              type="password"
              autoComplete={tab === 'signin' ? 'current-password' : 'new-password'}
              minLength={6}
              required
              value={password}
              onChange={setPassword}
            />
            <Button type="submit" block disabled={busy}>
              <Mail className="size-5" aria-hidden="true" />
              {tab === 'signin' ? 'Sign in' : 'Create account'}
            </Button>
            {tab === 'signin' && (
              <button
                type="button"
                className="min-h-11 text-sm text-muted underline-offset-2 hover:underline"
                onClick={() => {
                  if (!email) {
                    setError('Enter your email first, then tap “Forgot password”.');
                    return;
                  }
                  void run(async () => {
                    await auth.resetPassword(email);
                    setInfo('Password reset email sent.');
                  });
                }}
              >
                Forgot password?
              </button>
            )}
          </form>
        </Card>
      ) : (
        <Card className="border-accent/40">
          <p className="font-semibold">Firebase isn’t configured yet</p>
          <p className="mt-1 text-sm text-muted">
            Add your keys to <code className="rounded bg-surface-2 px-1">.env.local</code> (see{' '}
            <code className="rounded bg-surface-2 px-1">.env.example</code>) to enable sign-in and cloud sync. Until then,
            everything runs in Local Demo Mode and stays in this browser.
          </p>
        </Card>
      )}

      {error && (
        <p role="alert" className="rounded-xl bg-danger/15 p-3 text-sm text-danger">
          {error}
        </p>
      )}
      {info && (
        <p role="status" className="rounded-xl bg-accent/15 p-3 text-sm text-accent">
          {info}
        </p>
      )}

      <Card className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <FlaskConical className="size-5 text-accent" aria-hidden="true" />
          <p className="font-semibold">Local Demo Mode</p>
        </div>
        <p className="text-sm text-muted">Data is stored only in this browser (IndexedDB). Nothing is uploaded.</p>
        <Button block disabled={busy} onClick={() => void run(() => auth.enterDemo(true))}>
          Explore with sample data
        </Button>
        <Button variant="secondary" block disabled={busy} onClick={() => void run(() => auth.enterDemo(false))}>
          Start blank (test onboarding)
        </Button>
      </Card>
    </main>
  );
}
