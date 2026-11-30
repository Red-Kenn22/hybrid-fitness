# Hybrid Fitness, Nutrition & Cycle-Tracking PWA

## 1. Mission & Hard Constraints
Build a mobile-first, offline-capable Progressive Web App (PWA) that replaces paid hybrid coaching apps (strength, HYROX, running, yoga, macro/barcode food tracking, habit tracking, and menstrual cycle tracking) at **£0/month** operating cost.

### Non-Negotiable Rules
1. **Zero Paid Backend:** Must run entirely on **Firebase Spark (Free) Tier** (Auth + Cloud Firestore only) and **GitHub Pages** static hosting. Do NOT use Firebase Cloud Functions, Cloud Storage, or server-side APIs.
2. **Offline-First:** Use Firestore `persistentLocalCache` (IndexedDB) and `vite-plugin-pwa` (Workbox) so the app loads and logs workouts/meals with zero mobile signal.
3. **Read-Minimized Architecture:** Bundle static reference data (exercises, starter programmes, Learn Hub articles) as local JSON/Markdown in `src/data/` (0 Firestore reads). Consolidate each day's diary, habits, metrics, and cycle check-in into a single `dailyLogs/{YYYY-MM-DD}` document.
4. **UK-First Defaults:** Metric units (`kg`, `km`, `kcal`, `g`, `ml`), DD/MM/YYYY display formatting, UK English spelling, and UK supermarket barcode compatibility via Open Food Facts.
5. **Mobile Ergonomics:** Design for one-handed phone use (390px–430px viewport first). Minimum 44px tap targets, bottom tab navigation with `env(safe-area-inset-bottom)` padding, and dark-mode-friendly high-contrast UI.

---

## 2. Tech Stack
- **Framework:** React 19 + TypeScript (strict mode) + Vite
- **Styling:** Tailwind CSS v4 (clean utility classes, mobile-first layout)
- **Routing:** `react-router-dom` using `HashRouter` (prevents GitHub Pages 404 refresh issues on nested routes)
- **PWA:** `vite-plugin-pwa` (`registerType: 'prompt'` with an in-app "Update" banner so a deploy never reloads the app mid-run/workout; standalone display, icons, maskable manifest, home-screen shortcuts)
- **Database & Auth:** Firebase Modular JS SDK (`firebase/auth`, `firebase/firestore` with `initializeFirestore` + `persistentLocalCache({ tabManager: persistentMultipleTabManager() })`)
- **Barcode Scanning:** `barcode-detector/ponyfill` (`zxing-wasm` fallback for iOS Safari, native `BarcodeDetector` on Android Chrome)
- **Charts:** `recharts` (responsive containers, 7-day rolling averages, lift e1RM curves)
- **Icons:** `lucide-react`
- **Android app (sideloaded):** Capacitor 8 wraps the same web build (`capacitor.config.ts`, `android/`). Native-only code lives in `src/native/` behind `isNative`, with plugins lazy-loaded: native Google sign-in (Capgo social-login → Firebase `signInWithCredential`), background GPS with a native location log (Capgo background-geolocation), Android TTS, an ongoing run notification, share sheet for files, and Health Connect reads (Capgo capacitor-health: steps, sleep, resting HR, weight, watch runs; `src/native/health.ts`, pure maths in `src/engines/healthSync.ts`, Health Connect needs `public/privacypolicy.html`). `.github/workflows/android.yml` builds a signed APK (key in GitHub secrets, never in the repo) and publishes it as the latest GitHub Release. Still £0.

---

## 3. Firestore Data Schema
All user data lives under `users/{uid}` so security rules stay simple and isolated.

```text
users/{uid}                         # UserProfile (biometrics, targets, habitsConfig, cycleSettings, activeProgrammes)
├── dailyLogs/{YYYY-MM-DD}          # DailyLog (meals, totals, metrics, habits, cycle check-in)
├── foods/{foodId}                  # FoodItem (personal cache; ID = ean_{barcode} or custom_{uuid})
├── recipes/{recipeId}              # Recipe (ingredients, perServing macros, steps, tags)
├── mealPlans/{YYYY-Www}            # MealPlan (7-day slots + aisle-grouped shoppingList)
├── savedMeals/{mealId}             # SavedMeal (diary items saved together, macros snapshotted)
├── programmes/{progId}             # Custom/active overrides of bundled training programmes
├── workoutLogs/{logId}             # Completed strength/HYROX/running/yoga session
├── cycles/{cycleId}                # Period startDate, endDate, lengthDays
├── progressPhotos/{photoId}        # Photo metadata (date, pose) + ~10 KB thumbnail as Firestore Bytes
└── progressPhotoData/{photoId}     # Full-size compressed image as Bytes (<850 KB, read one at a time)
```

### Key Schema Rules
- **Snapshot macros on log entries:** When adding a food or recipe to `dailyLogs/{YYYY-MM-DD}.meals`, copy its computed `kcal`, `proteinG`, `carbsG`, `fatG`, `fibreG` onto the entry so historical days never mutate if a food item is edited later.
- **Keep `totals` denormalized on `dailyLogs`:** Recompute `totals` client-side on every meal add/edit/delete before writing the document.
- **Watch data lives on `dailyLogs.health`** (`HealthDay`: steps, sleepMin, restingHr, syncedAt), kept apart from what the user typed: typed steps win; scale weight only fills `metrics.weightKg` when there is no manual weigh-in (`metrics.weightFromHealth`). Watch runs become `workoutLogs` with id `hc_{platformId}` and `run.imported`; runs that start within 10 min of an app-tracked run are skipped, and deleted imports are remembered in localStorage (`hybrid:health`).
- **Body measurements live on `dailyLogs`:** `metrics.body` (cm per site) plus a top-level `hasBody: true` flag so the measurements screen queries only measured days.
- **Progress photos without Cloud Storage:** images are resized/compressed on-device (WebP, JPEG fallback) and stored as Firestore `Bytes`, with the thumbnail and the full image in separate collections so galleries never download full photos.
- **Meal sections are per user:** `MealSlot` is a string id. Breakfast/lunch/dinner always exist; extra snack sections live on `profile.mealSlots` (read via `mealSlots()` / `useMealSlots()` in `src/lib/mealSlots.ts`). Diary entries and plan days keyed by a removed section are kept and still shown.
- **Optional AI (BYOK Gemini):** the user's own key lives only in localStorage (`hybrid:gemini`), requests go straight from the browser to `generativelanguage.googleapis.com` with the `x-goog-api-key` header; the model is auto-picked from the key's model list. Replies are validated in `src/engines/aiParse.ts`; plate-photo matching never uses raw/dry foods (`asServed`).
- **Backup:** `store.backup.dump/restore` writes one JSON file (`BackupData`); restore merges by id/date and never deletes.
- **Recipes and meal plans:** recipe ingredients carry a copy of their per-100 g nutrition, plan items snapshot `perServing`, and recipe diary entries snapshot macros (with `servings`). Bundled starter recipes (`src/data/recipes.ts`, ids `starter-*`) are never stored. Shopping-list aisle overrides live on the profile (`aisles`).
- **Top-level `exerciseIds: string[]` on `workoutLogs`:** Required to query previous performance ("Last time: 65kg x 8") using a single Firestore `array-contains` query ordered by `startedAt desc`.
- **Single-user Security Rules:**
```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{uid}/{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }
  }
}
```

---

## 4. Critical Engineering Guardrails

### Open Food Facts API (Client-Side)
- **Cache-First Pipeline:** Barcode scan -> check `users/{uid}/foods/ean_{code}` -> only fetch OFF on cache miss -> save normalized result to `foods` cache immediately.
- **Rate Limits:** OFF enforces 15 product lookups/min and 10 text searches/min per IP. **NEVER trigger OFF text search on input `onChange`.** Search local `foods` cache live; require an explicit "Search Open Food Facts" button click for remote text search.
- **Endpoint & Trimming:**
  `https://world.openfoodfacts.org/api/v2/product/{barcode}.json?fields=product_name,brands,serving_size,serving_quantity,nutriments`
- **Error Handling:** OFF returns HTTP 200 with `{ "status": 0 }` when a barcode is missing. Always validate `data.status === 1 && data.product`.
- **Unit Normalization:** Store all macros as `per100g`. If `nutriments['energy-kcal_100g']` is absent but `nutriments['energy_100g']` (kJ) exists, compute `Math.round(energy_100g * 0.239006)`. Never mix per-serving and per-100g denominators.

### Workout Timers & Mobile Browser Behaviour
- Acquire `navigator.wakeLock.request('screen')` during active workout sessions (fail silently if unsupported) and release on exit.
- Synthesize rest/EMOM/AMRAP countdown beeps with the **Web Audio API** (`AudioContext`) rather than `<audio>` elements so background music (Spotify/Tidal) continues playing uninterrupted.
- Avoid relying on `localStorage` for primary state (iOS Safari evicts script storage after 7 days of inactivity). Store only non-critical UI preferences or optional BYOK API keys locally; persist all health/training data in Firestore.

### Domain Math Modules (`src/engines/`)
- **`macros.ts`:** Mifflin-St Jeor BMR (`10*kg + 6.25*cm - 5*age + (male ? 5 : -161)`), activity multiplier (1.2 to 1.9), goal modifier (fat loss -15% to -20%, maintenance 0%, lean bulk +10%), protein default `1.8–2.0 g/kg`, fat floor `0.7 g/kg`, remainder carbs. Include a 7-day rolling weight average calculator.
- **`cycle.ts`:** Calculate rolling median cycle length from the last 3–6 completed `cycles` (fallback to `cycleSettings.defaultCycleLength`). Classify any date into `menstrual`, `follicular`, `ovulatory`, or `luteal`, predict next period start, and return concise non-medical training/water-retention context cues.
- **`overload.ts`:** Epley e1RM (`weight * (1 + reps / 30)`), PR detection, and progressive overload suggestion when all working sets hit top of target rep range.
- **`mealPlanner.ts`:** Match recipes to daily calorie/protein targets, scale serving multipliers, and aggregate ingredients across 7 days grouped by supermarket aisle.

---

## 5. Architecture & Folder Structure
```text
src/
├── main.tsx
├── App.tsx
├── firebase/
│   ├── config.ts               # Reads VITE_FIREBASE_* env vars, enables persistentLocalCache
│   └── repositories/           # Typed Firestore CRUD: profile, dailyLogs, foods, recipes, workouts, cycles
├── types/                      # Strict TypeScript interfaces for all collections and domain models
├── data/                       # Bundled static JSON/Markdown (0 Firestore reads)
│   ├── exercises.json
│   ├── programmes/
│   └── learn/
├── engines/                    # Pure functions (unit-testable, zero Firebase imports)
│   ├── macros.ts
│   ├── openFoodFacts.ts
│   ├── cycle.ts
│   ├── overload.ts
│   └── mealPlanner.ts
├── components/                 # Shared mobile UI primitives (BottomNav, Modal, MacroRing, DateStrip)
└── features/
    ├── auth/                   # Google + Email/Password sign-in, Onboarding wizard
    ├── today/                  # Dashboard: macros, habits, quick metrics, cycle card, next workout
    ├── nutrition/              # Food diary, BarcodeScanner, Frequent Foods, Copy Yesterday, Quick Add
    ├── training/               # Programmes, active workout logger, Wake Lock + Web Audio timers
    ├── recipes/                # Recipe builder, 7-day meal planner, aisle shopping list
    ├── progress/               # 7-day weight trend, measurements, lift e1RM & running charts
    └── learn/                  # Searchable Markdown education hub + YouTube-nocookie yoga player
```

---

## 6. Phased Delivery Roadmap

### Phase 1: Core Daily Driver (Build First)
- Vite + React + TS + Tailwind + `vite-plugin-pwa` + GitHub Actions deploy workflow for GitHub Pages.
- Firebase Auth (Google + Email) + offline Firestore repositories + Demo/Local fallback mode if `.env.local` is not yet configured.
- Onboarding flow (biometrics -> TDEE & macro targets with manual override + custom habit list + optional cycle tracking toggle).
- **Today Dashboard:** Horizontal date strip, calorie/protein/carb/fat progress rings, daily habit checkboxes, quick-log weight/steps/water, and cycle phase context card.
- **Nutrition & Barcode Scanner:** Meal slots (Breakfast, Lunch, Dinner, Snacks), `barcode-detector/ponyfill` camera scanner, cache-first Open Food Facts lookup, gram/serving adjuster, Frequent Foods tab, Copy Yesterday button, Quick Add Macros, and manual custom food creation.
- **Cycle Tracker:** Log period start/end dates, flow intensity, symptoms, energy score, calendar view, and predicted next period/phase banner.
- **Basic Progress View:** Daily scale weight vs. 7-day rolling trend line chart + body measurement logger.

### Phase 2: Hybrid Training Engine
- Bundled static `exercises.json` (with gym & home swap alternatives) and starter programmes: 3/4/5-day Progressive Strength, 20-min Time-Crunch, 8-week HYROX, 5k/10k/Half Marathon Running, and 4-week YouTube Yoga (`youtube-nocookie.com` embeds).
- Active workout logger showing previous session sets/weights, Epley e1RM & PR indicators, exercise swap picker, and Wake Lock + Web Audio rest/EMOM/AMRAP timers.
- Running: Zero to 5k / 5k / 10k / Half Marathon plans (timed segments, `src/data/running.ts`), live GPS run screen (pace, distance, km splits, pocket mode) with Web Speech voice coaching (block changes, countdown beeps, pace nudges against targets derived from a recent race via Riegel), treadmill mode and manual run logging. Runs and yoga are `workoutLogs` with `kind: 'run' | 'yoga'`.
- HYROX: deferred at the user's request (not built).
- Progress charts for per-exercise e1RM, weekly training volume, and cycle-phase overlay on RPE.

### Phase 3: Recipes, 7-Day Meal Planner & Polish
- Multi-ingredient Recipe Builder using the personal `foods` cache with auto-calculated per-serving macros and 1-tap diary logging.
- 7-day Meal Planner with daily macro totals, macro-gap filler, and auto-generated aisle-grouped shopping checklist.
- Bundled Learn Hub (searchable Markdown guides on nutrition, progressive overload, recovery, and cycle literacy).
- Full JSON backup/export, optional BYOK Gemini Vision nutrition-label scanner for missing barcodes, and PWA polish.

---

## 7. Coding & Verification Standards
- Keep all domain maths in `src/engines/` as pure TypeScript functions and write Vitest unit tests for `macros.ts`, `openFoodFacts.ts` (including kJ fallback and `status: 0` handling), and `cycle.ts`.
- Never hardcode Firebase secrets; read from `import.meta.env.VITE_FIREBASE_*` and maintain `.env.example`.
- Before finishing any phase, run `npm run typecheck`, `npm test`, and `npm run build` and fix all errors.