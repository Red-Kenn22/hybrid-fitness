import { ChevronLeft } from 'lucide-react';
import { useState } from 'react';
import { useStoreContext } from '../../../app/StoreProvider';
import { Button, IconButton, TextField } from '../../../components/ui';
import { todayKey } from '../../../engines/dates';
import { persist } from '../../../firebase/repositories';
import { useCycles } from '../../../hooks/data';
import { emptyLog, finaliseLog } from '../../../lib/dailyLog';
import { blankProfile, targetsFor } from '../../../lib/profileDefaults';
import type { UserProfile } from '../../../types';
import { startPeriod } from '../../cycle/cycleActions';
import {
  ActivityGoalFields,
  BiometricsFields,
  CycleSettingsFields,
  HabitsEditor,
  TargetsFields,
  validateBiometrics,
} from './forms';

const STEPS = ['About you', 'Activity & goal', 'Your targets', 'Daily habits', 'Cycle tracking'] as const;

export function OnboardingWizard({ onDone }: { onDone?: () => void }) {
  const { store, user, profile, saveProfile } = useStoreContext();
  const cycles = useCycles() ?? [];
  const [draft, setDraft] = useState<UserProfile>(() => profile ?? blankProfile(user.uid, user.displayName));
  const [step, setStep] = useState(0);
  const [lastPeriod, setLastPeriod] = useState('');
  const [error, setError] = useState<string | null>(null);

  const recalc = (next: UserProfile): UserProfile =>
    next.targetsOverridden ? next : { ...next, targets: targetsFor(next.biometrics) };

  const next = () => {
    if (step === 0) {
      const err = !draft.displayName.trim() ? 'Please enter a name.' : validateBiometrics(draft.biometrics);
      if (err) {
        setError(err);
        return;
      }
    }
    if (step === STEPS.length - 1 && draft.cycleSettings.enabled && lastPeriod) {
      if (lastPeriod > todayKey()) {
        setError('Last period date can’t be in the future.');
        return;
      }
    }
    setError(null);
    if (step < STEPS.length - 1) {
      setStep(step + 1);
      window.scrollTo({ top: 0 });
      return;
    }
    finish();
  };

  const finish = () => {
    const today = todayKey();
    const firstTime = !profile?.onboarded;
    saveProfile({ ...draft, displayName: draft.displayName.trim(), onboarded: true });
    // Log today's weight on first onboarding (or if today doesn't already have a weigh-in).
    void store.dailyLogs.get(today).then((existing) => {
      if (!firstTime && existing?.metrics.weightKg !== undefined) return;
      const base = existing ?? emptyLog(today);
      persist(store.dailyLogs.save(finaliseLog({ ...base, metrics: { ...base.metrics, weightKg: draft.biometrics.weightKg } })));
    });
    if (draft.cycleSettings.enabled && lastPeriod && lastPeriod <= today) {
      startPeriod(store, cycles, lastPeriod);
    }
    onDone?.();
  };

  return (
    <main className="pt-safe mx-auto flex min-h-dvh max-w-md flex-col px-4 pb-6">
      <header className="flex items-center gap-2 py-3">
        <IconButton label="Back" disabled={step === 0} onClick={() => setStep((s) => Math.max(0, s - 1))} className={step === 0 ? 'invisible' : ''}>
          <ChevronLeft className="size-6" />
        </IconButton>
        <div className="flex-1">
          <p className="text-xs text-muted">
            Step {step + 1} of {STEPS.length}
          </p>
          <h1 className="text-xl font-bold">{STEPS[step]}</h1>
        </div>
      </header>
      <div className="mb-5 flex gap-1" aria-hidden="true">
        {STEPS.map((s, i) => (
          <span key={s} className={`h-1.5 flex-1 rounded-full ${i <= step ? 'bg-accent' : 'bg-surface-2'}`} />
        ))}
      </div>

      <div className="flex-1">
        {step === 0 && (
          <div className="flex flex-col gap-4">
            <TextField
              label="Name"
              autoComplete="given-name"
              value={draft.displayName}
              onChange={(displayName) => setDraft({ ...draft, displayName })}
            />
            <BiometricsFields value={draft.biometrics} onChange={(biometrics) => setDraft(recalc({ ...draft, biometrics }))} />
          </div>
        )}
        {step === 1 && (
          <ActivityGoalFields value={draft.biometrics} onChange={(biometrics) => setDraft(recalc({ ...draft, biometrics }))} />
        )}
        {step === 2 && (
          <TargetsFields
            biometrics={draft.biometrics}
            onBiometricsChange={(biometrics) => setDraft(recalc({ ...draft, biometrics }))}
            targets={draft.targets}
            overridden={draft.targetsOverridden}
            onChange={(targets, targetsOverridden) => setDraft({ ...draft, targets, targetsOverridden })}
          />
        )}
        {step === 3 && <HabitsEditor value={draft.habitsConfig} onChange={(habitsConfig) => setDraft({ ...draft, habitsConfig })} />}
        {step === 4 && (
          <CycleSettingsFields
            value={draft.cycleSettings}
            onChange={(cycleSettings) => setDraft({ ...draft, cycleSettings })}
            lastPeriodStart={lastPeriod}
            onLastPeriodStartChange={setLastPeriod}
          />
        )}
      </div>

      {error && (
        <p role="alert" className="mt-4 rounded-xl bg-danger/15 p-3 text-sm text-danger">
          {error}
        </p>
      )}
      <div className="pb-safe sticky bottom-0 mt-6 bg-bg pt-2">
        <Button block onClick={next}>
          {step === STEPS.length - 1 ? 'Finish & go to Today' : 'Continue'}
        </Button>
      </div>
    </main>
  );
}
