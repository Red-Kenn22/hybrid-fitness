import { ArrowDown, ArrowUp, Dumbbell, Plus, Sparkles, Trash2, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { BottomSheet } from '../../components/BottomSheet';
import { Button, Chip, IconButton, TextField } from '../../components/ui';
import { getExercise, mediaUrl } from '../../data/training';
import { blankCustomProgramme } from '../../engines/workoutImport';
import { useGemini } from '../../hooks/useGemini';
import { newId } from '../../lib/ids';
import type { Exercise, Prescription, Programme, TrainingLocation } from '../../types';
import { importProgrammeFromScreenshots } from './aiProgrammeImport';
import { ExercisePicker } from './ExercisePicker';

/**
 * Create or edit a custom multi-day training routine, manually or by importing 1–5 workout
 * screenshots via the user's BYOK Gemini key.
 */
export function ProgrammeBuilderSheet({
  open,
  initial,
  isExisting,
  location,
  onClose,
  onSave,
  onDelete,
}: {
  open: boolean;
  initial: Programme | null;
  isExisting: boolean;
  location: TrainingLocation;
  onClose: () => void;
  onSave: (programme: Programme, activate: boolean) => void;
  onDelete?: (programmeId: string) => void;
}) {
  const gemini = useGemini();
  const fileRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<Programme>(() => initial ?? blankCustomProgramme(newId()));
  const [dayIdx, setDayIdx] = useState(0);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unmatched, setUnmatched] = useState<string[]>([]);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDraft(initial ?? blankCustomProgramme(newId()));
    setDayIdx(0);
    setError(null);
    setUnmatched([]);
    setConfirmDelete(false);
  }, [open, initial]);

  const activeDay = draft.days[dayIdx] ?? draft.days[0];

  const updateDay = (idx: number, patch: Partial<Programme['days'][number]>) => {
    setDraft((d) => ({
      ...d,
      days: d.days.map((day, i) => (i === idx ? { ...day, ...patch } : day)),
    }));
  };

  const addDay = () => {
    if (draft.days.length >= 7) return;
    const nextNum = draft.days.length + 1;
    setDraft((d) => ({
      ...d,
      days: [...d.days, { id: `day${nextNum}`, name: `Day ${nextNum}`, focus: 'Full body', exercises: [] }],
    }));
    setDayIdx(draft.days.length);
  };

  const removeDay = (idx: number) => {
    if (draft.days.length <= 1) return;
    setDraft((d) => ({ ...d, days: d.days.filter((_, i) => i !== idx) }));
    setDayIdx((cur) => Math.max(0, Math.min(cur, draft.days.length - 2)));
  };

  const addExercise = (ex: Exercise) => {
    if (!activeDay) return;
    if (activeDay.exercises.some((rx) => rx.exerciseId === ex.id)) return;
    const rx: Prescription =
      ex.mode === 'time'
        ? { exerciseId: ex.id, sets: 3, repMin: 30, repMax: 45, restSec: 45 }
        : { exerciseId: ex.id, sets: 3, repMin: 10, repMax: 12, restSec: 75 };
    updateDay(dayIdx, { exercises: [...activeDay.exercises, rx] });
  };

  const updateRx = (exIdx: number, patch: Partial<Prescription>) => {
    if (!activeDay) return;
    updateDay(dayIdx, {
      exercises: activeDay.exercises.map((rx, i) => (i === exIdx ? { ...rx, ...patch } : rx)),
    });
  };

  const moveRx = (exIdx: number, delta: -1 | 1) => {
    if (!activeDay) return;
    const target = exIdx + delta;
    if (target < 0 || target >= activeDay.exercises.length) return;
    const next = [...activeDay.exercises];
    const [item] = next.splice(exIdx, 1);
    if (!item) return;
    next.splice(target, 0, item);
    updateDay(dayIdx, { exercises: next });
  };

  const removeRx = (exIdx: number) => {
    if (!activeDay) return;
    updateDay(dayIdx, { exercises: activeDay.exercises.filter((_, i) => i !== exIdx) });
  };

  const handleScreenshots = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setBusy(true);
    setError(null);
    setUnmatched([]);
    try {
      const imported = await importProgrammeFromScreenshots(Array.from(files));
      setDraft((d) => ({
        ...d,
        name: d.name.trim() || imported.name,
        summary: imported.summary,
        sessionMinutes: imported.sessionMinutes,
        days: imported.days,
      }));
      setDayIdx(0);
      setUnmatched(imported.unmatchedNames);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Couldn’t import those screenshots.');
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const nonEmptyDays = draft.days.filter((d) => d.exercises.length > 0);
  const canSave = draft.name.trim().length > 0 && nonEmptyDays.length > 0;

  const commit = (activate: boolean) => {
    if (!canSave) return;
    const clean: Programme = {
      ...draft,
      id: draft.id || newId(),
      name: draft.name.trim(),
      summary: draft.summary.trim() || 'Your custom training routine.',
      style: 'Custom routine',
      daysPerWeek: nonEmptyDays.length,
      custom: true,
      days: nonEmptyDays.map((d, i) => ({
        ...d,
        id: d.id || `day${i + 1}`,
        name: d.name.trim() || `Day ${i + 1}`,
        focus: d.focus.trim() || 'Custom session',
      })),
    };
    onSave(clean, activate);
    onClose();
  };

  return (
    <>
      <BottomSheet
        open={open}
        onClose={onClose}
        title={isExisting ? 'Edit routine' : 'Create custom routine'}
        footer={
          <div className="flex flex-col gap-2">
            <div className="flex gap-2">
              <Button variant="secondary" className="flex-1" disabled={!canSave} onClick={() => commit(false)}>
                Save
              </Button>
              <Button className="flex-1" disabled={!canSave} onClick={() => commit(true)}>
                Save &amp; start
              </Button>
            </div>
            {isExisting && onDelete &&
              (confirmDelete ? (
                <Button
                  variant="danger"
                  block
                  onClick={() => {
                    onDelete(draft.id);
                    onClose();
                  }}
                >
                  Delete this routine permanently
                </Button>
              ) : (
                <Button variant="ghost" block className="min-h-10 text-sm text-muted" onClick={() => setConfirmDelete(true)}>
                  <Trash2 className="size-4" aria-hidden="true" /> Delete routine
                </Button>
              ))}
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          <div className="rounded-2xl border border-accent/30 bg-accent/10 p-3">
            <div className="flex items-start gap-2.5">
              <Sparkles className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">Import from workout screenshots</p>
                <p className="mt-0.5 text-xs text-muted">
                  Select 1–5 screenshots (e.g. from WhatsApp or another app) and AI will build the days and exercises for you to tweak.
                </p>
                {gemini ? (
                  <div className="mt-2.5">
                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/*"
                      multiple
                      className="sr-only"
                      onChange={(e) => void handleScreenshots(e.target.files)}
                    />
                    <Button
                      variant="secondary"
                      className="min-h-10 text-sm"
                      disabled={busy}
                      onClick={() => fileRef.current?.click()}
                    >
                      <Upload className="size-4" aria-hidden="true" />
                      {busy ? 'Reading screenshots…' : 'Choose screenshots'}
                    </Button>
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-muted">
                    Add your free Gemini API key in{' '}
                    <Link to="/settings" onClick={onClose} className="font-semibold text-accent underline">
                      Settings
                    </Link>{' '}
                    to unlock screenshot import — or build your routine manually below.
                  </p>
                )}
              </div>
            </div>
            {error && <p className="mt-2 text-xs font-medium text-danger">{error}</p>}
            {unmatched.length > 0 && (
              <p className="mt-2 text-xs text-muted">
                Couldn’t auto-match: {unmatched.join(', ')}. Tap <span className="font-semibold text-text">Add exercise</span> below to pick the closest match.
              </p>
            )}
          </div>

          <TextField
            label="Routine name"
            value={draft.name}
            onChange={(name) => setDraft((d) => ({ ...d, name }))}
            placeholder="e.g. My 3-Day Glutes & Full Body"
          />
          <TextField
            label="Short description (optional)"
            value={draft.summary}
            onChange={(summary) => setDraft((d) => ({ ...d, summary }))}
            placeholder="e.g. Dumbbells, cables & light barbell"
          />

          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {draft.days.map((d, i) => (
                <Chip key={`${d.id}-${i}`} selected={i === dayIdx} className="min-h-9 shrink-0 px-3" onClick={() => setDayIdx(i)}>
                  {d.name.trim() || `Day ${i + 1}`} ({d.exercises.length})
                </Chip>
              ))}
              {draft.days.length < 7 && (
                <Chip selected={false} className="min-h-9 shrink-0 px-3" onClick={addDay}>
                  <Plus className="size-3.5" aria-hidden="true" /> Day
                </Chip>
              )}
            </div>

            {activeDay && (
              <div className="flex flex-col gap-3 rounded-2xl border border-border/60 bg-surface-2/25 p-3">
                <div className="flex items-end gap-2">
                  <TextField
                    label="Day name"
                    value={activeDay.name}
                    onChange={(name) => updateDay(dayIdx, { name })}
                    placeholder="e.g. Day 1 · Glutes & Pull"
                    className="flex-1"
                  />
                  {draft.days.length > 1 && (
                    <IconButton label="Remove day" onClick={() => removeDay(dayIdx)} className="mb-0.5 text-muted hover:text-danger">
                      <Trash2 className="size-4" />
                    </IconButton>
                  )}
                </div>

                {activeDay.exercises.length === 0 ? (
                  <p className="py-3 text-center text-sm text-muted">No exercises in this day yet.</p>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {activeDay.exercises.map((rx, i) => {
                      const ex = getExercise(rx.exerciseId);
                      if (!ex) return null;
                      return (
                        <li key={`${rx.exerciseId}-${i}`} className="flex flex-col gap-2 rounded-xl border border-border/50 bg-surface p-2.5">
                          <div className="flex items-center gap-2.5">
                            <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-surface-2">
                              {ex.media ? (
                                <img src={mediaUrl(ex.media, 0)} alt="" loading="lazy" className="size-full object-cover" />
                              ) : (
                                <Dumbbell className="size-4 text-accent" aria-hidden="true" />
                              )}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-semibold">{ex.name}</span>
                              <span className="block truncate text-xs text-muted capitalize">{ex.equipment}</span>
                            </span>
                            <div className="flex shrink-0 items-center">
                              <IconButton label="Move up" onClick={() => moveRx(i, -1)} disabled={i === 0} className="min-h-8 min-w-8 text-muted disabled:opacity-30">
                                <ArrowUp className="size-4" />
                              </IconButton>
                              <IconButton
                                label="Move down"
                                onClick={() => moveRx(i, 1)}
                                disabled={i === activeDay.exercises.length - 1}
                                className="min-h-8 min-w-8 text-muted disabled:opacity-30"
                              >
                                <ArrowDown className="size-4" />
                              </IconButton>
                              <IconButton label="Remove exercise" onClick={() => removeRx(i)} className="min-h-8 min-w-8 text-muted hover:text-danger">
                                <Trash2 className="size-4" />
                              </IconButton>
                            </div>
                          </div>
                          <div className="grid grid-cols-3 gap-2 text-xs">
                            <label className="flex flex-col gap-0.5">
                              <span className="text-muted">Sets</span>
                              <input
                                type="number"
                                inputMode="numeric"
                                min={1}
                                max={10}
                                value={rx.sets}
                                onChange={(e) => {
                                  const v = Number.parseInt(e.target.value, 10);
                                  if (Number.isFinite(v) && v >= 1 && v <= 10) updateRx(i, { sets: v });
                                }}
                                className="h-9 rounded-lg border border-border bg-surface-2/60 px-2 text-center font-semibold tabular-nums"
                              />
                            </label>
                            <label className="flex flex-col gap-0.5">
                              <span className="text-muted">{ex.mode === 'time' ? 'Min sec' : 'Min reps'}</span>
                              <input
                                type="number"
                                inputMode="numeric"
                                min={1}
                                max={300}
                                value={rx.repMin}
                                onChange={(e) => {
                                  const v = Number.parseInt(e.target.value, 10);
                                  if (Number.isFinite(v) && v >= 1 && v <= 300) updateRx(i, { repMin: v, repMax: Math.max(v, rx.repMax) });
                                }}
                                className="h-9 rounded-lg border border-border bg-surface-2/60 px-2 text-center font-semibold tabular-nums"
                              />
                            </label>
                            <label className="flex flex-col gap-0.5">
                              <span className="text-muted">{ex.mode === 'time' ? 'Max sec' : 'Max reps'}</span>
                              <input
                                type="number"
                                inputMode="numeric"
                                min={1}
                                max={300}
                                value={rx.repMax}
                                onChange={(e) => {
                                  const v = Number.parseInt(e.target.value, 10);
                                  if (Number.isFinite(v) && v >= 1 && v <= 300) updateRx(i, { repMax: v, repMin: Math.min(rx.repMin, v) });
                                }}
                                className="h-9 rounded-lg border border-border bg-surface-2/60 px-2 text-center font-semibold tabular-nums"
                              />
                            </label>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}

                <Button variant="secondary" block className="min-h-10 text-sm" onClick={() => setPickerOpen(true)}>
                  <Plus className="size-4" aria-hidden="true" /> Add exercise
                </Button>
              </div>
            )}
          </div>
        </div>
      </BottomSheet>

      <ExercisePicker open={pickerOpen} mode="add" location={location} onClose={() => setPickerOpen(false)} onPick={addExercise} />
    </>
  );
}
