import { createContext, use, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { todayKey } from '../engines/dates';

interface DateContextValue {
  date: string;
  setDate(date: string): void;
  today: string;
}

const DateContext = createContext<DateContextValue | null>(null);

/** Selected diary day shared by Today and Food. Rolls over at midnight if left on "today". */
export function DateProvider({ children }: { children: ReactNode }) {
  const [today, setToday] = useState(todayKey);
  const [date, setDate] = useState(today);
  const todayRef = useRef(today);

  useEffect(() => {
    const tick = () => {
      const t = todayKey();
      const prev = todayRef.current;
      if (t === prev) return;
      todayRef.current = t;
      setToday(t);
      setDate((d) => (d === prev ? t : d));
    };
    const id = window.setInterval(tick, 60_000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);

  const value = useMemo(() => ({ date, setDate, today }), [date, today]);
  return <DateContext value={value}>{children}</DateContext>;
}

export function useSelectedDate(): DateContextValue {
  const ctx = use(DateContext);
  if (!ctx) throw new Error('useSelectedDate must be used inside <DateProvider>');
  return ctx;
}
