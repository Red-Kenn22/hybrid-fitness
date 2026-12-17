import { BookOpen } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useProfile } from '../../app/StoreProvider';
import { useSelectedDate } from '../../app/DateProvider';
import { ScreenHeader } from '../../components/AppShell';
import { DateStrip } from '../../components/DateStrip';
import { formatUK, relativeDayLabel } from '../../engines/dates';
import { useDailyLog } from '../../hooks/data';
import { CycleCard } from './CycleCard';
import { HabitsCard } from './HabitsCard';
import { InstallBanner } from '../../components/InstallBanner';
import { MacroRingsCard } from './MacroRingsCard';
import { NextWorkoutCard } from './NextWorkoutCard';
import { QuickMetricsCard } from './QuickMetricsCard';
import { RecoveryCard } from './RecoveryCard';

function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

export function TodayScreen() {
  const { date, setDate, today } = useSelectedDate();
  const { profile } = useProfile();
  const { log, update } = useDailyLog(date);

  return (
    <div className="flex flex-col gap-4">
      <ScreenHeader
        title={relativeDayLabel(date, today)}
        subtitle={date === today ? `${greeting()}, ${profile.displayName.split(' ')[0]}` : formatUK(date)}
        actions={
          <Link
            to="/learn"
            aria-label="Learn: guides"
            className="inline-flex size-10 items-center justify-center rounded-full bg-surface/80 text-text transition hover:bg-surface-2 active:scale-95"
          >
            <BookOpen className="size-5" strokeWidth={1.9} aria-hidden="true" />
          </Link>
        }
      />
      <DateStrip selected={date} onSelect={setDate} />
      <InstallBanner />
      <MacroRingsCard totals={log.totals} targets={profile.targets} />
      <RecoveryCard date={date} />
      <NextWorkoutCard date={date} />
      {profile.cycleSettings.enabled && <CycleCard date={date} />}
      <QuickMetricsCard log={log} update={update} targets={profile.targets} />
      <HabitsCard habits={profile.habitsConfig} log={log} update={update} />
    </div>
  );
}
