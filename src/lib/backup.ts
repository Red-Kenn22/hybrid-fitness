import type { BackupData, BackupPhoto, ProgressPhoto } from '../types';

/** Blob ↔ base64 for photos in backup files. */
export async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export function base64ToBytes(data: string): Uint8Array<ArrayBuffer> {
  const bin = atob(data);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export const base64ToBlob = (data: string, type: string) => new Blob([base64ToBytes(data)], { type });

export async function photoToBackup(photo: ProgressPhoto, image?: Blob | null): Promise<BackupPhoto> {
  const { thumb, ...rest } = photo;
  const out: BackupPhoto = { meta: { ...rest, thumb: await blobToBase64(thumb), thumbType: thumb.type } };
  if (image) out.image = { data: await blobToBase64(image), type: image.type };
  return out;
}

export function photoFromBackup(p: BackupPhoto): { photo: ProgressPhoto; image: Blob | null } {
  const { thumb, thumbType, ...rest } = p.meta;
  return { photo: { ...rest, thumb: base64ToBlob(thumb, thumbType) }, image: p.image ? base64ToBlob(p.image.data, p.image.type) : null };
}

const LISTS = ['dailyLogs', 'foods', 'recipes', 'savedMeals', 'mealPlans', 'workouts', 'cycles', 'photos'] as const;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isSafeDocId(v: unknown): v is string {
  return typeof v === 'string' && v.length > 0 && v.length <= 200 && !v.includes('/') && v !== '.' && v !== '..';
}

/** Validate and normalise a parsed backup file (older files may lack newer collections). */
export function parseBackup(json: unknown): BackupData {
  if (!json || typeof json !== 'object' || (json as { app?: unknown }).app !== 'hybrid') {
    throw new Error('This isn’t a Hybrid backup file.');
  }
  const raw = json as Partial<BackupData> & Record<string, unknown>;
  if (raw.version !== 1) throw new Error('This backup was made by a newer version of the app.');
  const out = { ...raw } as BackupData;
  for (const k of LISTS) {
    const v = raw[k];
    if (v !== undefined && !Array.isArray(v)) throw new Error(`The backup’s “${k}” section is damaged.`);
    const items = (v as unknown[] | undefined) ?? [];
    for (const item of items) {
      if (!item || typeof item !== 'object') throw new Error(`The backup’s “${k}” section is damaged.`);
      const rec = item as Record<string, unknown>;
      if (k === 'dailyLogs') {
        if (typeof rec.date !== 'string' || !DATE_RE.test(rec.date)) throw new Error('A daily log in this backup has an invalid date.');
      } else if (k === 'photos') {
        const meta = rec.meta as Record<string, unknown> | undefined;
        if (!meta || typeof meta !== 'object' || !isSafeDocId(meta.id) || typeof meta.thumb !== 'string' || typeof meta.thumbType !== 'string') {
          throw new Error('A photo entry in this backup is damaged.');
        }
      } else if (!isSafeDocId(rec.id)) {
        throw new Error(`An item in the backup’s “${k}” section has an invalid id.`);
      }
    }
    (out[k] as unknown[]) = items;
  }
  out.exportedAt = typeof raw.exportedAt === 'string' && DATE_RE.test(raw.exportedAt.slice(0, 10)) ? raw.exportedAt : '';
  out.profile = raw.profile && typeof raw.profile === 'object' ? (raw.profile as BackupData['profile']) : null;
  return out;
}

export function backupCounts(b: BackupData) {
  return {
    days: b.dailyLogs.length,
    foods: b.foods.length,
    recipes: b.recipes.length,
    meals: b.savedMeals.length,
    plans: b.mealPlans.length,
    workouts: b.workouts.length,
    cycles: b.cycles.length,
    photos: b.photos.length,
  };
}

export function emptyBackup(): BackupData {
  return { app: 'hybrid', version: 1, exportedAt: new Date().toISOString(), profile: null, dailyLogs: [], foods: [], recipes: [], savedMeals: [], mealPlans: [], workouts: [], cycles: [], photos: [] };
}
