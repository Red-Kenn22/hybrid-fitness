import { useEffect, useMemo, useState } from 'react';
import { useStore } from '../app/StoreProvider';
import { entriesFrom, type MeasurementEntry } from '../engines/measurements';
import { cachedImageUrl, cacheImageUrl } from '../lib/images';
import type { DailyLog, ProgressPhoto } from '../types';

/** Every measured day (Firestore: only docs with `hasBody == true`). */
export function useMeasurements(): { logs: DailyLog[] | null; entries: MeasurementEntry[] } {
  const store = useStore();
  const [logs, setLogs] = useState<DailyLog[] | null>(null);
  useEffect(() => store.dailyLogs.watchMeasured(setLogs), [store]);
  const entries = useMemo(() => entriesFrom(logs ?? []), [logs]);
  return { logs, entries };
}

export function usePhotos(): ProgressPhoto[] | null {
  const store = useStore();
  const [photos, setPhotos] = useState<ProgressPhoto[] | null>(null);
  useEffect(() => store.photos.watchAll(setPhotos), [store]);
  return photos;
}

export type ImageState = { status: 'loading' } | { status: 'ready'; url: string } | { status: 'missing' };

/** Full-size image for one photo (one document read, then cached for the session). */
export function usePhotoImage(id: string | undefined): ImageState {
  const store = useStore();
  const [state, setState] = useState<ImageState>(() => {
    const url = id ? cachedImageUrl(id) : undefined;
    return url ? { status: 'ready', url } : { status: 'loading' };
  });

  useEffect(() => {
    if (!id) {
      setState({ status: 'missing' });
      return;
    }
    const cached = cachedImageUrl(id);
    if (cached) {
      setState({ status: 'ready', url: cached });
      return;
    }
    let live = true;
    setState({ status: 'loading' });
    void store.photos.getImage(id).then((blob) => {
      if (!live) return;
      setState(blob ? { status: 'ready', url: cacheImageUrl(id, blob) } : { status: 'missing' });
    });
    return () => {
      live = false;
    };
  }, [store, id]);

  return state;
}
