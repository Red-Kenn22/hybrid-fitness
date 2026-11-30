import { CheckCircle2, Circle, PlayCircle, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useProfile, useStore } from '../../../app/StoreProvider';
import { Card, cx, EmptyState, SectionTitle, Spinner } from '../../../components/ui';
import { RUN_YOGA_EXTRAS, YOGA_PROGRAMME } from '../../../data/running';
import { relativeDayLabel } from '../../../engines/dates';
import { persist } from '../../../firebase/repositories';
import { useRecentWorkouts } from '../../../hooks/training';
import type { YogaSession } from '../../../types';
import { YogaVideoSheet } from './YogaVideoSheet';

/** Yoga tab of Train: the 4-week plan, runner extras and recent sessions. */
export function YogaSection() {
  const store = useStore();
  const { profile } = useProfile();
  const recent = useRecentWorkouts(40);
  const [open, setOpen] = useState<YogaSession | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const nextIndex = profile.yoga?.plan?.nextIndex ?? 0;
  const next = YOGA_PROGRAMME.sessions[nextIndex];
  const yogaLogs = (recent ?? []).filter((w) => w.kind === 'yoga' && w.status === 'completed');
  const weeks = Array.from({ length: YOGA_PROGRAMME.weeks }, (_, w) => YOGA_PROGRAMME.sessions.map((s, i) => ({ s, i })).filter(({ s }) => s.week === w + 1));

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <p className="text-xs font-semibold tracking-wide text-muted uppercase">{YOGA_PROGRAMME.name}</p>
        {next ? (
          <>
            <p className="text-xl font-extrabold">
              Week {next.week}: {next.name}
            </p>
            <p className="mb-3 text-sm text-muted">
              {next.focus} · about {next.minutes} min
            </p>
            <button
              type="button"
              onClick={() => setOpen(next)}
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-accent text-[15px] font-semibold text-accent-ink active:scale-[0.98]"
            >
              <PlayCircle className="size-5" aria-hidden="true" /> Start session
            </button>
          </>
        ) : (
          <p className="mt-1 text-sm text-muted">Plan complete 🎉 Repeat any session below whenever you like.</p>
        )}
        <p className="mt-3 text-xs text-muted">{YOGA_PROGRAMME.summary}</p>
      </Card>

      {weeks.map((week, w) => (
        <section key={w} aria-labelledby={`yoga-week-${w}`}>
          <h2 id={`yoga-week-${w}`} className="mb-2 text-sm font-semibold tracking-wide text-muted uppercase">
            Week {w + 1} · {week[0]?.s.focus}
          </h2>
          <ul className="flex flex-col gap-1.5">
            {week.map(({ s, i }) => {
              const done = i < nextIndex;
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => setOpen(s)}
                    className={cx('flex min-h-14 w-full items-center gap-3 rounded-2xl border px-3 text-left', i === nextIndex ? 'border-accent/60 bg-accent/5' : 'border-border/60 bg-surface')}
                  >
                    {done ? <CheckCircle2 className="size-5 shrink-0 text-accent" aria-label="done" /> : <Circle className="size-5 shrink-0 text-muted" aria-hidden="true" />}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{s.name}</span>
                      <span className="block text-xs text-muted">about {s.minutes} min</span>
                    </span>
                    <PlayCircle className="size-5 shrink-0 text-muted" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      <section aria-labelledby="yoga-extras">
        <h2 id="yoga-extras" className="mb-2 text-sm font-semibold tracking-wide text-muted uppercase">
          Before and after runs
        </h2>
        <div className="grid grid-cols-3 gap-2">
          {RUN_YOGA_EXTRAS.map((s) => (
            <button key={s.id} type="button" onClick={() => setOpen(s)} className="flex min-h-20 flex-col justify-center rounded-2xl border border-border/60 bg-surface p-2 text-left">
              <span className="text-sm leading-tight font-medium">{s.name}</span>
              <span className="mt-1 text-[11px] text-muted">{s.focus}</span>
            </button>
          ))}
        </div>
      </section>

      <Card className="p-0">
        <div className="px-4 pt-4">
          <SectionTitle>Recent yoga</SectionTitle>
        </div>
        {recent === null ? (
          <Spinner />
        ) : yogaLogs.length === 0 ? (
          <EmptyState title="No yoga logged yet">Tap “Mark as done” after a video to log it.</EmptyState>
        ) : (
          <ul className="divide-y divide-border/60">
            {yogaLogs.map((w) => (
              <li key={w.id} className="flex min-h-12 items-center justify-between gap-2 py-2 pr-2 pl-4 text-sm">
                <div className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{w.name}</span>
                  <span className="block text-xs text-muted">
                    {relativeDayLabel(w.date)} · {w.yoga?.minutes} min
                  </span>
                </div>
                {confirmId === w.id ? (
                  <button
                    type="button"
                    onClick={() => {
                      persist(store.workouts.remove(w.id));
                      setConfirmId(null);
                    }}
                    className="min-h-9 shrink-0 rounded-lg bg-danger px-2.5 text-xs font-semibold text-white"
                  >
                    Delete
                  </button>
                ) : (
                  <button
                    type="button"
                    aria-label={`Delete ${w.name}`}
                    onClick={() => setConfirmId(w.id)}
                    className="inline-flex size-10 shrink-0 items-center justify-center rounded-full text-muted hover:bg-surface-2 hover:text-text"
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      {open && <YogaVideoSheet session={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
