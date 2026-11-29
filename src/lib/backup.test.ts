import { describe, expect, it } from 'vitest';
import { backupCounts, base64ToBytes, blobToBase64, emptyBackup, parseBackup, photoFromBackup, photoToBackup } from './backup';

describe('backup files', () => {
  it('rejects files that are not Hybrid backups or are damaged', () => {
    expect(() => parseBackup({ foo: 1 })).toThrow(/isn’t a Hybrid backup/);
    expect(() => parseBackup({ app: 'hybrid', version: 2 })).toThrow(/newer version/);
    expect(() => parseBackup({ app: 'hybrid', version: 1, foods: 'x' })).toThrow(/foods/);
  });
  it('fills in collections missing from older files', () => {
    const b = parseBackup({ app: 'hybrid', version: 1, exportedAt: '2026-11-29T10:00:00Z', dailyLogs: [{ date: '2026-11-01' }] });
    expect(b.savedMeals).toEqual([]);
    expect(b.profile).toBeNull();
    expect(backupCounts(b).days).toBe(1);
    expect(backupCounts(emptyBackup()).photos).toBe(0);
  });
  it('round-trips binary as base64', async () => {
    const bytes = new Uint8Array([0, 1, 2, 250, 255]);
    const b64 = await blobToBase64(new Blob([bytes]));
    expect([...base64ToBytes(b64)]).toEqual([0, 1, 2, 250, 255]);
    const photo = { id: 'p', date: '2026-11-01', pose: 'front' as const, takenAt: 1, width: 3, height: 4, thumb: new Blob([bytes], { type: 'image/webp' }), source: 'camera' as const, updatedAt: 1 };
    const back = photoFromBackup(await photoToBackup(photo, new Blob([bytes], { type: 'image/webp' })));
    expect(back.photo.thumb.type).toBe('image/webp');
    expect([...new Uint8Array(await back.image!.arrayBuffer())]).toEqual([0, 1, 2, 250, 255]);
  });
});
