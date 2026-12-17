import { BookOpen, Calculator, ChevronRight, Database, Download, LogOut, RefreshCw } from 'lucide-react';
import { NumInput } from '../../components/NumInput';
import { trainingSettings } from '../../data/training';
import { useInstallPrompt } from '../../hooks/useInstallPrompt';
import type { TrainingSettings } from '../../types';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useProfile } from '../../app/StoreProvider';
import { ScreenHeader } from '../../components/AppShell';
import { Button, Card, SectionTitle, Segmented, cx } from '../../components/ui';
import { ageOn, ACTIVITY_LABELS, GOAL_LABELS } from '../../engines/macros';
import { bodySettings } from '../../engines/measurements';
import { useAuth } from '../auth/AuthProvider';
import { CycleSettingsFields, HabitsEditor } from '../auth/onboarding/forms';
import { MealSlotsSheet } from '../nutrition/DiarySheets';
import { BackupCard } from './BackupCard';
import { AndroidAppCard } from './AndroidAppCard';
import { HealthConnectCard } from './HealthConnectCard';
import { AiSettingsCard } from './AiSettingsCard';
import { mealSlots } from '../../lib/mealSlots';
import { ACCENTS, getAppearance, setAppearance, type AppearancePrefs } from '../../lib/theme';

export default function SettingsScreen() {
  const { profile, saveProfile } = useProfile();
  const auth = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [confirmBlank, setConfirmBlank] = useState(false);
  const [appearance, setAppearanceState] = useState<AppearancePrefs>(() => getAppearance());
  const b = profile.biometrics;
  const t = profile.targets;
  const training = trainingSettings(profile);
  const setTraining = (patch: Partial<TrainingSettings>) => saveProfile({ ...profile, training: { ...training, ...patch } });
  const { canInstall, install } = useInstallPrompt();
  const body = bodySettings(profile);
  const [slotsOpen, setSlotsOpen] = useState(false);

  const updateAppearance = (patch: Partial<AppearancePrefs>) => {
    const next = { ...appearance, ...patch };
    setAppearanceState(next);
    setAppearance(next);
  };

  return (
    <div className="flex flex-col gap-4">
      <ScreenHeader title="Settings" />

      <Card>
        <SectionTitle>Targets</SectionTitle>
        <dl className="grid grid-cols-4 gap-2 text-center">
          {[
            ['kcal', t.kcal],
            ['Protein', `${t.proteinG}g`],
            ['Carbs', `${t.carbsG}g`],
            ['Fat', `${t.fatG}g`],
          ].map(([k, v]) => (
            <div key={k} className="rounded-xl bg-surface-2/60 p-2">
              <dd className="font-bold tabular-nums">{v}</dd>
              <dt className="text-[11px] text-muted">{k}</dt>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-sm text-muted">
          {b.sex === 'female' ? 'Female' : 'Male'} · {ageOn(b.birthDate)} y · {b.heightCm} cm · {b.weightKg} kg ·{' '}
          {ACTIVITY_LABELS[b.activity].label.toLowerCase()} · {GOAL_LABELS[b.goal].label.toLowerCase()}
          {profile.targetsOverridden && ' · custom targets'}
        </p>
        <Button variant="secondary" block className="mt-3" onClick={() => navigate('/onboarding')}>
          <Calculator className="size-4" aria-hidden="true" /> Update details &amp; targets
        </Button>
      </Card>

      <Card className="flex flex-col gap-3">
        <SectionTitle>Appearance</SectionTitle>
        <Segmented
          value={appearance.mode}
          onChange={(mode) => updateAppearance({ mode })}
          options={[
            { value: 'system', label: 'System' },
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
          ]}
        />
        <div className="grid grid-cols-4 gap-2" role="group" aria-label="Accent colour">
          {ACCENTS.map((a) => {
            const active = appearance.accent === a.id;
            return (
              <button
                key={a.id}
                type="button"
                aria-pressed={active}
                onClick={() => updateAppearance({ accent: a.id })}
                className={cx(
                  'flex min-h-11 flex-col items-center justify-center gap-1 rounded-xl border text-xs font-medium transition active:scale-95',
                  active ? 'border-accent bg-accent/15 text-text' : 'border-border/60 bg-surface-2/40 text-muted',
                )}
              >
                <span className="size-4 rounded-full" style={{ background: a.swatch }} aria-hidden="true" />
                {a.label}
              </button>
            );
          })}
        </div>
        <p className="text-xs text-muted">Saved on this device, so each person can choose their own look.</p>
      </Card>

      <Card>
        <SectionTitle>Daily habits</SectionTitle>
        <HabitsEditor value={profile.habitsConfig} onChange={(habitsConfig) => saveProfile({ ...profile, habitsConfig })} />
      </Card>

      <Card>
        <SectionTitle>Cycle tracking</SectionTitle>
        <CycleSettingsFields value={profile.cycleSettings} onChange={(cycleSettings) => saveProfile({ ...profile, cycleSettings })} />
      </Card>

      <Card className="flex flex-col gap-3">
        <SectionTitle>Training</SectionTitle>
        <Segmented
          value={training.location}
          onChange={(location) => setTraining({ location })}
          options={[
            { value: 'gym', label: 'Gym' },
            { value: 'home', label: 'Home' },
          ]}
        />
        <div className="grid grid-cols-2 gap-3">
          <NumInput
            label="Barbell jump"
            unit="kg"
            value={training.barbellIncrementKg}
            onCommit={(v) => v !== undefined && v > 0 && v <= 10 && setTraining({ barbellIncrementKg: v })}
            hint="Total, e.g. 2.5"
          />
          <NumInput
            label="Dumbbell jump"
            unit="kg"
            value={training.dumbbellIncrementKg}
            onCommit={(v) => v !== undefined && v > 0 && v <= 10 && setTraining({ dumbbellIncrementKg: v })}
            hint="Per dumbbell"
          />
          <NumInput
            label="Default rest"
            unit="sec"
            decimal={false}
            value={training.defaultRestSec}
            onCommit={(v) => v !== undefined && v >= 0 && v <= 600 && setTraining({ defaultRestSec: Math.round(v) })}
            className="col-span-2"
          />
        </div>
        {canInstall && (
          <Button variant="secondary" block onClick={() => void install()}>
            <Download className="size-4" aria-hidden="true" /> Install app on this phone
          </Button>
        )}
      </Card>

      <Card className="flex flex-col gap-3">
        <SectionTitle>Food diary</SectionTitle>
        <p className="text-sm text-muted">Sections: {mealSlots(profile).map((s) => s.label).join(' · ')}</p>
        <Button variant="secondary" block onClick={() => setSlotsOpen(true)}>
          Customise meal and snack sections
        </Button>
      </Card>
      {slotsOpen && <MealSlotsSheet onClose={() => setSlotsOpen(false)} />}

      <Link to="/learn" className="flex min-h-14 items-center justify-between rounded-2xl border border-border/60 bg-surface px-4 font-semibold">
        <span className="flex items-center gap-2">
          <BookOpen className="size-5 text-accent" aria-hidden="true" /> Learn: guides on nutrition, training and recovery
        </span>
        <ChevronRight className="size-5 text-muted" aria-hidden="true" />
      </Link>

      <Card className="flex flex-col gap-3">
        <SectionTitle>Progress photos</SectionTitle>
        <Segmented
          value={body.blurPhotos ? 'blur' : 'show'}
          onChange={(v) => saveProfile({ ...profile, body: { ...body, blurPhotos: v === 'blur' } })}
          options={[
            { value: 'show', label: 'Show thumbnails' },
            { value: 'blur', label: 'Blur thumbnails' },
          ]}
        />
        <p className="text-xs text-muted">
          Blurring hides photo previews in lists, which helps when you open the app in public. Tap a photo to see it. Photos are stored
          privately in your account{auth.mode === 'demo' ? ' (in this browser while in Demo Mode)' : ''}.
        </p>
      </Card>

      <AndroidAppCard />
      <HealthConnectCard />
      <AiSettingsCard />
      <BackupCard />

      <Card className="flex flex-col gap-3">
        <SectionTitle>Account &amp; data</SectionTitle>
        {auth.mode === 'demo' ? (
          <>
            <p className="flex items-start gap-2 text-sm text-muted">
              <Database className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              Local Demo Mode — data lives only in this browser’s IndexedDB.
              {!auth.firebaseAvailable && ' Add Firebase keys to .env.local to enable sign-in and sync.'}
            </p>
            <Button
              variant="secondary"
              block
              disabled={busy}
              onClick={() => {
                setBusy(true);
                void auth.enterDemo(true).finally(() => {
                  setBusy(false);
                  navigate('/');
                });
              }}
            >
              <RefreshCw className="size-4" aria-hidden="true" /> Reset sample data
            </Button>
            {confirmBlank ? (
              <Button variant="danger" block disabled={busy} onClick={() => void auth.enterDemo(false)}>
                Erase all demo data and restart onboarding
              </Button>
            ) : (
              <Button variant="secondary" block onClick={() => setConfirmBlank(true)}>
                Start blank (test onboarding)
              </Button>
            )}
          </>
        ) : (
          <p className="text-sm text-muted">
            Signed in{auth.user?.email ? ` as ${auth.user.email}` : ''}. Data syncs to Firestore and works offline on this device.
          </p>
        )}
        <Button variant="ghost" block onClick={() => void auth.signOut()}>
          <LogOut className="size-4" aria-hidden="true" /> {auth.mode === 'demo' ? 'Exit demo' : 'Sign out'}
        </Button>
      </Card>

      <p className="pb-2 text-center text-xs text-muted">Hybrid · Food data © Open Food Facts contributors</p>
    </div>
  );
}
