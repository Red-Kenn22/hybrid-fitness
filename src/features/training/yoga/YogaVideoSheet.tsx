import { Check, WifiOff } from 'lucide-react';
import { useState } from 'react';
import { useProfile, useStore } from '../../../app/StoreProvider';
import { BottomSheet } from '../../../components/BottomSheet';
import { Button, NumberField, parseNum } from '../../../components/ui';
import { YOGA_PROGRAMME } from '../../../data/running';
import { todayKey } from '../../../engines/dates';
import { persist } from '../../../firebase/repositories';
import { useCycles, useOnline } from '../../../hooks/data';
import { yogaLog } from '../../../lib/runs';
import type { YogaSession } from '../../../types';
import { cycleSnapshot } from '../trainingActions';

/** Follow-along yoga video (privacy-enhanced YouTube embed) with "Mark as done". */
export function YogaVideoSheet({ session, onClose }: { session: YogaSession; onClose: () => void }) {
  const store = useStore();
  const { profile, saveProfile } = useProfile();
  const cycles = useCycles();
  const online = useOnline();
  const [minutesText, setMinutesText] = useState(String(session.minutes));
  const [done, setDone] = useState(false);
  const index = YOGA_PROGRAMME.sessions.findIndex((s) => s.id === session.id);
  const inPlan = index >= 0;

  const markDone = () => {
    const minutes = Math.max(1, Math.min(240, Math.round(parseNum(minutesText) ?? session.minutes)));
    persist(
      store.workouts.save(
        yogaLog({ session, minutes, programmeId: inPlan ? YOGA_PROGRAMME.id : undefined, cycle: cycleSnapshot(profile, cycles) }),
      ),
    );
    if (inPlan) {
      const plan = profile.yoga?.plan ?? { programmeId: YOGA_PROGRAMME.id, startedOn: todayKey(), nextIndex: 0 };
      saveProfile({ ...profile, yoga: { plan: { ...plan, nextIndex: Math.max(plan.nextIndex, index + 1) } } });
    }
    setDone(true);
  };

  return (
    <BottomSheet
      open
      onClose={onClose}
      title={session.name}
      footer={
        done ? (
          <Button block variant="secondary" onClick={onClose}>
            <Check className="size-4" aria-hidden="true" /> Logged, close
          </Button>
        ) : (
          <div className="flex items-end gap-2">
            <NumberField label="Minutes" value={minutesText} onChange={setMinutesText} decimal={false} className="w-28" />
            <Button block onClick={markDone}>
              <Check className="size-4" aria-hidden="true" /> Mark as done
            </Button>
          </div>
        )
      }
    >
      <div className="flex flex-col gap-3">
        {online ? (
          <div className="relative aspect-video overflow-hidden rounded-2xl bg-black">
            <iframe
              className="absolute inset-0 size-full"
              src={`https://www.youtube-nocookie.com/embed/${session.youtube}?rel=0&playsinline=1&modestbranding=1`}
              title={`${session.name} video`}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          </div>
        ) : (
          <div className="flex aspect-video flex-col items-center justify-center gap-2 rounded-2xl bg-surface-2 p-4 text-center text-sm text-muted">
            <WifiOff className="size-6" aria-hidden="true" /> Yoga videos need a connection. You can still log the session.
          </div>
        )}
        <p className="text-sm text-muted">
          {session.focus} · about {session.minutes} min · {session.channel}
          {inPlan && ` · week ${session.week}`}
        </p>
        <p className="text-xs text-muted">Videos play from YouTube in privacy-enhanced mode. They belong to their creator, and some may show adverts.</p>
      </div>
    </BottomSheet>
  );
}
