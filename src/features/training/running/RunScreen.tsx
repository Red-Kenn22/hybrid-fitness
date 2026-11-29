import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Spinner } from '../../../components/ui';
import { useActiveWorkout } from '../../../hooks/training';
import { LiveRun } from './LiveRun';
import { RunSetup } from './RunSetup';

/** /train/run — the live run if one is active, otherwise the pre-run setup. */
export default function RunScreen() {
  const active = useActiveWorkout();
  const navigate = useNavigate();

  useEffect(() => {
    if (active && active.kind !== 'run') navigate('/train/session', { replace: true });
  }, [active, navigate]);

  if (active === undefined || (active && active.kind !== 'run')) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <Spinner />
      </div>
    );
  }
  return active ? <LiveRun key={active.id} initial={active} /> : <RunSetup />;
}
