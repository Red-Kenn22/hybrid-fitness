import type { BackupData, CycleRecord, DailyLog, FoodItem, MealPlan, ProgressPhoto, Recipe, SavedMeal, UserProfile, WorkoutLog } from '../../types';

export type AppMode = 'firebase' | 'demo';
export type Unsubscribe = () => void;

/**
 * Storage contract shared by the Firestore and Local Demo implementations.
 *
 * Writes return promises, but UI code must NOT await them: Firestore only resolves a
 * write once the server acknowledges it, which never happens offline. Watchers fire
 * immediately from the local cache, so the UI updates either way.
 */
export interface DataStore {
  readonly mode: AppMode;
  profile: {
    watch(cb: (profile: UserProfile | null) => void): Unsubscribe;
    save(profile: UserProfile): Promise<void>;
  };
  dailyLogs: {
    watch(date: string, cb: (log: DailyLog | null) => void): Unsubscribe;
    /** Inclusive date range, sorted ascending. */
    watchRange(from: string, to: string, cb: (logs: DailyLog[]) => void): Unsubscribe;
    get(date: string): Promise<DailyLog | null>;
    /**
     * Authoritative read: returns the log, `null` when confirmed absent, or `undefined`
     * when offline/unreadable for an uncached day (callers must NOT overwrite on `undefined`).
     */
    getChecked(date: string): Promise<DailyLog | null | undefined>;
    /**
     * Authoritative range read (inclusive): returns all existing logs in `[from, to]`,
     * or `null` when offline/unreadable so callers can fall back to per-day `getChecked`.
     */
    getRangeChecked(from: string, to: string): Promise<DailyLog[] | null>;
    save(log: DailyLog): Promise<void>;
    /** Every day with body measurements (`hasBody == true`), sorted ascending. */
    watchMeasured(cb: (logs: DailyLog[]) => void): Unsubscribe;
  };
  foods: {
    /** Personal food cache, most recently used first. */
    watchAll(cb: (foods: FoodItem[]) => void): Unsubscribe;
    get(id: string): Promise<FoodItem | null>;
    save(food: FoodItem): Promise<void>;
    remove(id: string): Promise<void>;
  };
  recipes: {
    /** Your recipes, most recently updated first. */
    watchAll(cb: (recipes: Recipe[]) => void): Unsubscribe;
    save(recipe: Recipe): Promise<void>;
    remove(id: string): Promise<void>;
  };
  savedMeals: {
    /** Most recently used first. */
    watchAll(cb: (meals: SavedMeal[]) => void): Unsubscribe;
    save(meal: SavedMeal): Promise<void>;
    remove(id: string): Promise<void>;
  };
  mealPlans: {
    watch(weekId: string, cb: (plan: MealPlan | null) => void): Unsubscribe;
    save(plan: MealPlan): Promise<void>;
  };
  backup: {
    /** Read every collection (one-off reads). Full-size photos only when asked. */
    dump(opts: { photos: boolean }): Promise<BackupData>;
    /** Write a backup into this account: same ids are replaced, nothing is deleted. */
    restore(data: BackupData, opts: { profile: boolean }): Promise<number>;
  };
  cycles: {
    watchAll(cb: (cycles: CycleRecord[]) => void): Unsubscribe;
    save(cycle: CycleRecord): Promise<void>;
    remove(id: string): Promise<void>;
  };
  workouts: {
    /** The in-progress session, if any (resumes after a reload). */
    watchActive(cb: (log: WorkoutLog | null) => void): Unsubscribe;
    /** Most recent sessions (any status), newest first. */
    watchRecent(max: number, cb: (logs: WorkoutLog[]) => void): Unsubscribe;
    get(id: string): Promise<WorkoutLog | null>;
    save(log: WorkoutLog): Promise<void>;
    remove(id: string): Promise<void>;
    /**
     * Latest completed session containing an exercise — one `array-contains` query on
     * `exerciseIds` ordered by `startedAt desc` (composite index in firestore.indexes.json).
     */
    lastWithExercise(exerciseId: string, excludeId?: string): Promise<WorkoutLog | null>;
    /** All completed sessions containing an exercise (single-field array-contains index). */
    allWithExercise(exerciseId: string, excludeId?: string): Promise<WorkoutLog[]>;
    /** Every session started at or after `fromMs`, oldest first (charts). */
    watchSince(fromMs: number, cb: (logs: WorkoutLog[]) => void): Unsubscribe;
  };
  photos: {
    /** Metadata + thumbnails, newest first. Full images are fetched one at a time. */
    watchAll(cb: (photos: ProgressPhoto[]) => void): Unsubscribe;
    getImage(id: string): Promise<Blob | null>;
    /** Saves metadata and the full image (separate documents, one batch). */
    save(photo: ProgressPhoto, image: Blob): Promise<void>;
    /** Metadata-only update (date / pose). */
    update(photo: ProgressPhoto): Promise<void>;
    remove(id: string): Promise<void>;
  };
}

/** Logs (but never throws) write failures from fire-and-forget calls. */
export function persist(p: Promise<unknown>): void {
  p.catch((err: unknown) => console.error('[store] write failed', err));
}
