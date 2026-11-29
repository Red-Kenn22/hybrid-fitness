import { Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { NumInput } from '../../../components/NumInput';
import { Button, Chip, IconButton, TextField, cx } from '../../../components/ui';
import { todayKey } from '../../../engines/dates';
import {
  ACTIVITY_LABELS,
  ageOn,
  calculateTargets,
  GOAL_LABELS,
  kcalFromMacros,
  targetWarnings,
} from '../../../engines/macros';
import { newId } from '../../../lib/ids';
import { SUGGESTED_HABITS } from '../../../lib/profileDefaults';
import type { ActivityLevel, Biometrics, CycleSettings, Goal, HabitConfig, MacroTargets } from '../../../types';

export function validateBiometrics(b: Biometrics): string | null {
  const age = ageOn(b.birthDate);
  if (!b.birthDate || age < 14 || age > 100) return 'Enter a date of birth (age 14–100).';
  if (!(b.heightCm >= 120 && b.heightCm <= 230)) return 'Height should be between 120 and 230 cm.';
  if (!(b.weightKg >= 30 && b.weightKg <= 300)) return 'Weight should be between 30 and 300 kg.';
  return null;
}

export function BiometricsFields({ value, onChange }: { value: Biometrics; onChange: (b: Biometrics) => void }) {
  return (
    <div className="flex flex-col gap-4">
      <fieldset>
        <legend className="mb-1 text-sm font-medium text-muted">Sex (used in the BMR formula)</legend>
        <div className="flex gap-2">
          {(['female', 'male'] as const).map((s) => (
            <Chip key={s} selected={value.sex === s} className="flex-1" onClick={() => onChange({ ...value, sex: s })}>
              {s === 'female' ? 'Female' : 'Male'}
            </Chip>
          ))}
        </div>
      </fieldset>
      <TextField
        label="Date of birth"
        type="date"
        max={todayKey()}
        value={value.birthDate}
        onChange={(birthDate) => onChange({ ...value, birthDate })}
        hint={value.birthDate ? `Age ${ageOn(value.birthDate)}` : undefined}
      />
      <div className="grid grid-cols-2 gap-3">
        <NumInput label="Height" unit="cm" value={value.heightCm} onValue={(v) => onChange({ ...value, heightCm: v ?? 0 })} />
        <NumInput label="Weight" unit="kg" value={value.weightKg} onValue={(v) => onChange({ ...value, weightKg: v ?? 0 })} />
      </div>
    </div>
  );
}

export function ActivityGoalFields({ value, onChange }: { value: Biometrics; onChange: (b: Biometrics) => void }) {
  return (
    <div className="flex flex-col gap-5">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium text-muted">Activity level</legend>
        {(Object.keys(ACTIVITY_LABELS) as ActivityLevel[]).map((a) => (
          <OptionRow
            key={a}
            selected={value.activity === a}
            title={ACTIVITY_LABELS[a].label}
            hint={ACTIVITY_LABELS[a].hint}
            onClick={() => onChange({ ...value, activity: a })}
          />
        ))}
      </fieldset>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium text-muted">Goal</legend>
        {(Object.keys(GOAL_LABELS) as Goal[]).map((g) => (
          <OptionRow
            key={g}
            selected={value.goal === g}
            title={GOAL_LABELS[g].label}
            hint={GOAL_LABELS[g].hint}
            onClick={() => onChange({ ...value, goal: g })}
          />
        ))}
      </fieldset>
    </div>
  );
}

function OptionRow({ selected, title, hint, onClick }: { selected: boolean; title: string; hint: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cx(
        'flex min-h-14 items-center justify-between gap-3 rounded-xl border px-4 py-2 text-left transition',
        selected ? 'border-accent bg-accent/10' : 'border-border bg-surface-2/40',
      )}
    >
      <span>
        <span className="block font-semibold">{title}</span>
        <span className="block text-sm text-muted">{hint}</span>
      </span>
      <span className={cx('size-5 shrink-0 rounded-full border-2', selected ? 'border-accent bg-accent' : 'border-border')} />
    </button>
  );
}

export function TargetsFields({
  biometrics,
  onBiometricsChange,
  targets,
  overridden,
  onChange,
}: {
  biometrics: Biometrics;
  onBiometricsChange: (b: Biometrics) => void;
  targets: MacroTargets;
  overridden: boolean;
  onChange: (t: MacroTargets, overridden: boolean) => void;
}) {
  const targetInput = {
    sex: biometrics.sex,
    weightKg: biometrics.weightKg,
    heightCm: biometrics.heightCm,
    age: ageOn(biometrics.birthDate),
    activity: biometrics.activity,
    goal: biometrics.goal,
    proteinPerKg: biometrics.proteinPerKg,
  };
  const calc = calculateTargets(targetInput);
  const warnings = targetWarnings(targetInput, { ...calc, ...targets });
  const set = (patch: Partial<MacroTargets>) => onChange({ ...targets, ...patch }, true);
  const macroKcal = kcalFromMacros(targets);
  const mismatch = Math.abs(macroKcal - targets.kcal) > 50;

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 text-center">
        <div className="rounded-xl bg-surface-2/60 p-3">
          <p className="text-xs text-muted">BMR (Mifflin-St Jeor)</p>
          <p className="text-xl font-bold tabular-nums">{calc.bmr} kcal</p>
        </div>
        <div className="rounded-xl bg-surface-2/60 p-3">
          <p className="text-xs text-muted">Maintenance (TDEE)</p>
          <p className="text-xl font-bold tabular-nums">{calc.tdee} kcal</p>
        </div>
      </div>

      <fieldset>
        <legend className="mb-1 text-sm font-medium text-muted">Protein per kg bodyweight</legend>
        <div className="flex gap-2">
          {[1.6, 1.8, 2.0, 2.2].map((p) => (
            <Chip
              key={p}
              selected={biometrics.proteinPerKg === p}
              className="flex-1 px-2"
              onClick={() => onBiometricsChange({ ...biometrics, proteinPerKg: p })}
            >
              {p.toFixed(1)}
            </Chip>
          ))}
        </div>
      </fieldset>

      <div className="grid grid-cols-2 gap-3">
        <NumInput label="Calories" unit="kcal" decimal={false} value={targets.kcal} onValue={(v) => set({ kcal: v ?? 0 })} />
        <NumInput label="Protein" unit="g" decimal={false} value={targets.proteinG} onValue={(v) => set({ proteinG: v ?? 0 })} />
        <NumInput label="Carbs" unit="g" decimal={false} value={targets.carbsG} onValue={(v) => set({ carbsG: v ?? 0 })} />
        <NumInput label="Fat" unit="g" decimal={false} value={targets.fatG} onValue={(v) => set({ fatG: v ?? 0 })} />
        <NumInput label="Fibre" unit="g" decimal={false} value={targets.fibreG} onValue={(v) => set({ fibreG: v ?? 0 })} />
        <NumInput label="Water" unit="ml" decimal={false} value={targets.waterMl} onValue={(v) => set({ waterMl: v ?? 0 })} />
        <NumInput label="Steps" decimal={false} value={targets.steps} onValue={(v) => set({ steps: v ?? 0 })} className="col-span-2" />
      </div>

      {mismatch && (
        <p className="rounded-xl bg-fat/15 p-3 text-sm text-fat">
          Your macros add up to {macroKcal} kcal, which differs from your {targets.kcal} kcal target.
        </p>
      )}

      {warnings.length > 0 && (
        <ul className="flex flex-col gap-2">
          {warnings.map((w) => (
            <li key={w} className="rounded-xl bg-fat/15 p-3 text-xs text-fat">
              {w}
            </li>
          ))}
        </ul>
      )}

      {overridden && (
        <Button
          variant="secondary"
          onClick={() => {
            const { bmr: _b, tdee: _t, ...fresh } = calc;
            onChange(fresh, false);
          }}
        >
          <RotateCcw className="size-4" aria-hidden="true" /> Reset to calculated values
        </Button>
      )}
      <p className="text-xs text-muted">
        Fat is set to 25% of calories with a 0.7 g/kg floor; carbs fill the rest. Estimates only — adjust using your 2–3
        week weight trend.
      </p>
    </div>
  );
}

export function HabitsEditor({ value, onChange }: { value: HabitConfig[]; onChange: (h: HabitConfig[]) => void }) {
  const [label, setLabel] = useState('');
  const selectedIds = new Set(value.map((h) => h.id));
  const suggestions = SUGGESTED_HABITS.filter((s) => !selectedIds.has(s.id));

  const add = () => {
    const l = label.trim();
    if (!l) return;
    onChange([...value, { id: `h_${newId().slice(0, 8)}`, label: l }]);
    setLabel('');
  };

  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col gap-2">
        {value.map((h) => (
          <li key={h.id} className="flex min-h-12 items-center justify-between rounded-xl bg-surface-2/60 pl-4">
            <span>{h.label}</span>
            <IconButton label={`Remove ${h.label}`} onClick={() => onChange(value.filter((x) => x.id !== h.id))}>
              <Trash2 className="size-4 text-muted" />
            </IconButton>
          </li>
        ))}
        {value.length === 0 && <li className="text-sm text-muted">No habits yet — add a few below.</li>}
      </ul>

      {suggestions.length > 0 && (
        <div>
          <p className="mb-2 text-sm font-medium text-muted">Suggestions</p>
          <div className="flex flex-wrap gap-2">
            {suggestions.map((s) => (
              <Chip key={s.id} onClick={() => onChange([...value, s])}>
                <Plus className="size-4" aria-hidden="true" /> {s.label}
              </Chip>
            ))}
          </div>
        </div>
      )}

      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <TextField label="Custom habit" value={label} onChange={setLabel} placeholder="e.g. Read 10 pages" className="flex-1" maxLength={40} />
        <Button type="submit" variant="secondary" disabled={!label.trim()} className="mb-0.5">
          Add
        </Button>
      </form>
    </div>
  );
}

export function CycleSettingsFields({
  value,
  onChange,
  lastPeriodStart,
  onLastPeriodStartChange,
}: {
  value: CycleSettings;
  onChange: (c: CycleSettings) => void;
  lastPeriodStart?: string;
  onLastPeriodStartChange?: (d: string) => void;
}) {
  return (
    <div className="flex flex-col gap-4">
      <label className="flex min-h-14 cursor-pointer items-center justify-between gap-3 rounded-xl bg-surface-2/60 px-4">
        <span>
          <span className="block font-semibold">Track my menstrual cycle</span>
          <span className="block text-sm text-muted">Phase context on Today, predictions and a calendar.</span>
        </span>
        <input
          type="checkbox"
          className="size-6 accent-[var(--accent)]"
          checked={value.enabled}
          onChange={(e) => onChange({ ...value, enabled: e.target.checked })}
        />
      </label>
      {value.enabled && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <NumInput
              label="Typical cycle"
              unit="days"
              decimal={false}
              value={value.defaultCycleLength}
              onValue={(v) => onChange({ ...value, defaultCycleLength: Math.min(60, Math.max(15, v ?? 28)) })}
            />
            <NumInput
              label="Typical period"
              unit="days"
              decimal={false}
              value={value.defaultPeriodLength}
              onValue={(v) => onChange({ ...value, defaultPeriodLength: Math.min(12, Math.max(1, v ?? 5)) })}
            />
          </div>
          {onLastPeriodStartChange && (
            <TextField
              label="First day of your last period (optional)"
              type="date"
              max={todayKey()}
              value={lastPeriodStart ?? ''}
              onChange={onLastPeriodStartChange}
            />
          )}
          <p className="text-xs text-muted">
            Predictions use the median of your last 3–6 logged cycles once available. Not medical advice or contraception.
          </p>
        </>
      )}
    </div>
  );
}
