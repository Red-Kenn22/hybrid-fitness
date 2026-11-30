# Hybrid — Fitness, Nutrition & Cycle PWA

Mobile-first, offline-first PWA for macros, barcode food logging, habits, weight trend and cycle tracking.
Runs at **£0/month** on Firebase Spark (Auth + Firestore) and GitHub Pages. See `CLAUDE.md` for the full spec.

## Quick start

```bash
npm install
npm run dev          # http://localhost:5173
```

With no `.env.local` the app runs in **Local Demo Mode**: everything is stored in this browser's IndexedDB.
- **Explore with sample data** loads 6 weeks of meals, weigh-ins, measurements and 4 logged cycles.
- **Start blank** clears the demo data and starts at onboarding.

You can reset either one from **Settings → Account & data**.

| Script | What it does |
| --- | --- |
| `npm run typecheck` | Strict TypeScript check (app + config) |
| `npm test` | Vitest unit tests for `src/engines/` |
| `npm run build` | Production build + service worker into `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run icons` | Regenerate PWA icons from `public/favicon.svg` |

## Firebase setup (one-off)

1. **Create the project.** Go to [console.firebase.google.com](https://console.firebase.google.com), choose **Add project**, and stay on the free **Spark** plan. Google Analytics is optional.
2. **Register a web app.** Open **Project settings → General → Your apps → Web (`</>`)**. Skip Firebase Hosting. Copy the config values into `.env.local` (copy `.env.example` first).
3. **Turn on sign-in methods.** Open **Build → Authentication → Get started → Sign-in method** and enable:
   - **Google**: pick a support email.
   - **Email/Password**.
4. **Authorise your domains.** Open **Authentication → Settings → Authorized domains** and add `<your-github-username>.github.io`. `localhost` is already listed.
5. **Create the Firestore database.** Open **Build → Firestore Database → Create database**.
   - Choose **Standard edition** and a location such as `europe-west2` (London) or `eur3`. You can't change the location later.
   - Start in **production mode**.
6. **Publish the security rules.** Open **Firestore → Rules**, paste the contents of [`firestore.rules`](firestore.rules), and click **Publish**.
7. **Restart and sign in.** Restart `npm run dev` and sign in. Onboarding creates `users/{uid}`.

Deploy the training composite index in [`firestore.indexes.json`](firestore.indexes.json) with `npx firebase deploy --only firestore:indexes` so "Last time" lift lookups work online.

## Deploy to GitHub Pages

1. **Push the repo.** Create a GitHub repository and push to `main`.
2. **Turn on Pages.** Go to **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.
3. **Add the Firebase secrets.** Go to **Settings → Secrets and variables → Actions → New repository secret** and add each `VITE_FIREBASE_*` value from `.env.local`. If they're missing, the deployed site runs in Demo Mode.
4. **Deploy.** Push to `main`, or run the **Deploy to GitHub Pages** workflow manually. The workflow sets the base path to `/<repo-name>/` and runs typecheck and tests before building.

## Architecture notes

- **One storage contract, two implementations.** `src/firebase/repositories/types.ts` defines `DataStore`, implemented by:
  - `firestore.ts`: IndexedDB `persistentLocalCache`, multi-tab.
  - `local.ts`: the demo store, using IndexedDB plus BroadcastChannel.

  The Firebase SDK is lazy-loaded only in Firebase mode.
- **Fire-and-forget writes.** The UI never awaits a write. Offline, a Firestore write promise doesn't resolve until it reaches the server, but `onSnapshot` listeners fire immediately from the local cache.
- **One document per day.** `dailyLogs/{YYYY-MM-DD}` holds meals (with copied macros), `totals` (recomputed on every write), `metrics`, `habits` and the cycle check-in.
- **Barcode scanning.**
  - **Detector:** the native `BarcodeDetector` where it supports EAN-13 (Android Chrome); otherwise the `barcode-detector/ponyfill` zxing-wasm fallback (iOS Safari).
  - **Offline:** the WASM is bundled and precached rather than loaded from a CDN, so scanning works without a connection.
- **Open Food Facts.**
  - **Lookup order:** your cache (`foods/ean_{code}`) → OFF v2 product endpoint → saved to the cache straight away.
  - **Search:** remote text search runs only when you tap the button, and is limited client-side (10/min for search, 15/min for product lookups).
  - **Units:** values are normalised to per 100 g, using kJ × 0.239006 when kcal is missing.
- **Dates.** Day keys use the local calendar day (never `toISOString()`) and display as DD/MM/YYYY.

## Body measurements & progress photos

- **Body measurements** (Progress → Body measurements): waist, hips, chest, arms, thighs, plus optional neck, shoulders and calves. View 7/30/90/365-day windows with average, change and all-time change, a chart with a least-squares trend line, and an editable history.
  - Stored on that day's `dailyLogs` document (`metrics.body`), with a `hasBody` flag so only measured days are read. Phase 1 `waistCm`/`hipCm` values are migrated automatically.
- **Progress photos**: front, side and back.
  - **Camera:** shows a faint "ghost" of your last photo in the same pose to help you line up, with a 3 s/10 s self-timer. You can also add photos from your gallery.
  - **Compare:** any two dates side by side or with a wipe slider, along with the weight and tape changes between them.
  - **Storage:** no Cloud Storage. Each photo is compressed on the phone and saved as Firestore `Bytes`: a ~10 KB thumbnail in `progressPhotos/{id}` and the full image (<850 KB) in `progressPhotoData/{id}`.
  - **Cost:** about 200 KB per photo, so thousands fit in the free 1 GiB.

## Training (Phase 2a)

- **Train tab.** Choose a programme: 3/4/5-day Progressive Strength or the 20-min Time-Crunch. Pick gym or home; home mode swaps each exercise for the nearest home-friendly alternative automatically.
- **Workout logger.** Shows "Last time" for each exercise, a double-progression suggestion, and set rows with live e1RM PR badges. It also has a warm-up toggle, last-set RPE, swap/add/remove, and autosave, so a reload resumes the session.
- **Timers.** Rest timer, EMOM, AMRAP and countdown. Time is worked out from timestamps, so timers stay accurate when the screen locks. Beeps use the Web Audio API so music keeps playing, and Wake Lock keeps the screen on.
- **PR tracking.** PRs compare against `liftBests` on the profile, so there are no extra reads. The "last time" lookup is one `array-contains` query per exercise and needs the composite index in `firestore.indexes.json`; deploy it with `npx firebase deploy --only firestore:indexes`.

## Android app

The same app wrapped with Capacitor, sideloaded rather than published on the Play Store.

- **Install:** on your phone, open `https://github.com/Red-Kenn22/hybrid-fitness/releases/latest/download/hybrid.apk` (or Settings → Android app on the website). Allow installs from Chrome when asked. Sign in with the same account and your data is already there.
- **Updates:** every push to `main` builds a new signed APK (`.github/workflows/android.yml`). The app shows a banner when a newer build exists, and the new APK installs over the old one.
- **What it adds over the website:**
  - **Runs with the screen off:** a foreground location service keeps GPS going, and the run screen replays any fixes logged while the app was paused.
  - **Ongoing run notification** (current block, time, distance).
  - **Android's own voice** for coaching.
  - **Native Google sign-in.**
  - **The back button** closes sheets.
  - **Share sheet** for backups and shopping lists.
- **Signing:** the release key is a PKCS12 keystore kept outside the repo, with a backup on the owner's machine. CI gets it from the `ANDROID_KEYSTORE_BASE64` and `ANDROID_KEYSTORE_PASSWORD` secrets. Its SHA-1 and SHA-256 are registered on the Firebase Android app for Google sign-in.
- **Local tasks:**
  - `npm run android:sync` copies the web build into `android/`.
  - `npm run android:icons` regenerates the launcher icons from `public/favicon.svg`.
  - No Java or Android Studio is needed unless you want to build locally.

## Learn, backup, AI and app updates (Phase 3b)

- **Learn** (`/learn`, from the Today header or Settings): 12 searchable guides written as Markdown in `src/data/learn/`, bundled and readable offline. They're rendered by a small built-in Markdown subset (`src/lib/markdown.ts`), never as raw HTML.
- **Backup & restore** (Settings): download everything as one JSON file, with photo previews or full-size photos. Restore merges into the current account: same ids and dates are replaced, nothing is deleted. This is also how to move Demo Mode data into a real account.
- **AI helpers** (optional, Settings → AI helpers): paste a free Google AI Studio key. It's stored on the device only, and the app chooses the newest stable Gemini Flash model the key can use.
  - **Label scanner:** Add food → Custom → Photograph the nutrition label fills the per-100 g form (kJ is converted).
  - **Plate photo:** Add food → Photo returns an itemised estimate you can edit. Items are matched to your saved foods (never raw/dry ones, since photos show cooked food), with one-tap oil/butter extras.
  - **Recipe from a link:** Recipes → From link. Gemini reads the page (URL context tool), converts ingredients to grams, and opens the recipe editor to check before saving.
  - Photos and links are sent to Google; on the free tier Google may use them to improve its products.
- **Updates:** a banner offers "Update" when a new version has downloaded, rather than reloading on its own, so a live run is never interrupted. Installed apps check hourly.
- **Home-screen shortcuts** (long-press the app icon): Log food, Scan a barcode, Start a run.

## Diary extras

- **Custom meal sections:** add, rename, reorder or remove snack sections (Breakfast, Lunch and Dinner always stay), or use the "Snack between each meal" preset. The diary, planner and meal pickers all follow the layout (`profile.mealSlots`).
- **Swipe left to delete** a diary entry, with Undo.
- **Copy to another day:** from an entry or a meal's ⋯ menu, with a date picker and an optional "eaten as" meal.
- **Saved meals** (`savedMeals/{id}`): ⋯ → Save as a meal; add it back in one tap from Add food → Meals, which also lists recipes so you can log a portion straight from the diary.
- **Cycle:** tap a logged period to edit its dates (validated against overlaps; cycle lengths recalculate) or delete it.

## Recipes, meal planner & shopping list (Phase 3a)

The Food tab has **Diary | Recipes | Plan** tabs.

- **Recipes** (`recipes/{id}`):
  - Build from your saved foods, Open Food Facts search or a barcode scan, with live per-serving macros. Ingredient nutrition is copied in, so later edits to a saved food don't change the recipe.
  - Log ½–2 portions to any meal (macros copied to the diary), or add to the plan.
  - 13 bundled starter recipes (`src/data/recipes.ts`, typical UK values) can be used directly or copied and edited.
- **7-day planner** (`mealPlans/{YYYY-Www}`):
  - **Fill my week:** `fillWeek` in `src/engines/mealPlanner.ts` picks a recipe per slot by tag, scales portions in half steps towards each slot's share of your calorie target while meeting protein, penalises repeats, and reuses batch-cook dinners as next-day lunches.
  - **Locking:** locked meals survive Shuffle.
  - **Gap filler:** suggests snack recipes or frequent foods (in pack servings) to close a short day.
  - **Logging:** log a meal or a whole day to the diary.
- **Shopping list:**
  - Aggregates the week's ingredients by portions and groups them into UK supermarket aisles (keyword guess, overridable and remembered).
  - Tick items off, add extras, and share as text.

## Running & yoga (Phase 2b)

- **Running plans:** Zero to 5k (9 weeks), 5k improver (6), 10k (8) and Half marathon (10). Every session is a list of timed blocks, so it works outdoors with GPS or on a treadmill.
- **Pace targets:** enter a recent race time and the app predicts your 5k equivalent (Riegel), then derives easy/steady/tempo/interval ranges. Without one, the coach describes effort instead.
- **Live run screen** (`/train/run`):
  - Shows current block countdown, target, next block, session progress, moving time, distance, live and average pace.
  - Pause/resume, skip a block, and pocket mode (near-black screen; tap twice to return).
- **Voice coaching** (Web Speech API, en-GB, with a Web Audio beep before each line):
  - Block starts, halfway, "one minute left" and "thirty seconds", plus 3-2-1 beeps before effort changes.
  - Km splits, and pace nudges when you're out of range for 20 s (at most every 75 s, or 45 s on Chatty).
  - Quiet / Normal / Chatty levels.
- **Limitation:** a web app pauses when the phone locks, so the run screen keeps the screen awake. If the screen does go off, it warns that distance may be short and re-orients you when you return.
- **Storage:** runs and yoga are `workoutLogs` with `kind: 'run' | 'yoga'`. A live run is saved every 15 s (and when the app is hidden), so a reload resumes it. Routes are stored as a simplified flat `[lat, lng, …]` list and drawn as an outline, with no map tiles.
- **Yoga:** a 4-week follow-along plan (12 sessions), plus pre-/post-run extras, played with privacy-enhanced YouTube embeds.
- **Progress → Training:** weekly sessions/volume/km, estimated 1RM per lift, and average RPE by cycle phase.

### Exercise media credits

- **Photos.** Start and finish photos come from [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (public domain / Unlicense). They are imported with `node scripts/import-exercise-media.mjs <download-dir>`, stored as WebP in `public/exercises/`, and precached for offline use.
- **Yoga videos.** Follow-along sessions are by [Yoga With Adriene](https://www.youtube.com/@yogawithadriene), embedded via `youtube-nocookie.com`; each ID was checked with YouTube's oEmbed endpoint as existing and embeddable.
- **Videos.** Optional demo videos are embedded from YouTube via `youtube-nocookie.com` (privacy-enhanced mode). Each ID was checked with YouTube's oEmbed endpoint as existing and embeddable. Videos belong to their creators, whose channels may show adverts.
