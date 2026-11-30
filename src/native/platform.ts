import { Capacitor } from '@capacitor/core';

/**
 * Android app (Capacitor) helpers. Everything here is a no-op or falls back to the web
 * path in the browser/PWA, and plugin code is loaded lazily so the website stays light.
 */
export const isNative = Capacitor.isNativePlatform();

/* ───────────────────────── Google sign-in ───────────────────────── */

let socialReady: Promise<unknown> | null = null;

/** Native Google sign-in (Android Credential Manager). Returns a Google ID token for Firebase. */
export async function nativeGoogleIdToken(): Promise<string> {
  const webClientId = import.meta.env.VITE_GOOGLE_WEB_CLIENT_ID;
  if (!webClientId) throw new Error('Google sign-in isn’t set up in this build yet. Use email and password.');
  const { SocialLogin } = await import('@capgo/capacitor-social-login');
  socialReady ??= SocialLogin.initialize({ google: { webClientId, skipAuthOnlyAuthorizationAfterSignIn: true } }).catch((err) => {
    socialReady = null;
    throw err;
  });
  await socialReady;
  // No `scopes`: email/profile are included by default, and passing any scopes on a stock
  // BridgeActivity is rejected ("You CANNOT use scopes without modifying the main activity").
  const res = await SocialLogin.login({ provider: 'google', options: {} });
  const result = res.result as { idToken?: string | null };
  if (!result.idToken) throw new Error('Google didn’t return a sign-in token. Please try again.');
  return result.idToken;
}

export async function nativeGoogleSignOut(): Promise<void> {
  if (!isNative) return;
  try {
    const { SocialLogin } = await import('@capgo/capacitor-social-login');
    await SocialLogin.logout({ provider: 'google' });
  } catch {
    /* not signed in with Google */
  }
}

/* ───────────────────────── Speech ───────────────────────── */

/** Android's own text-to-speech (the web view has no speechSynthesis). */
export async function speakNative(text: string): Promise<void> {
  const { TextToSpeech } = await import('@capacitor-community/text-to-speech');
  await TextToSpeech.speak({ text, lang: 'en-GB', rate: 1.0, pitch: 1.0, volume: 1.0, queueStrategy: 1 });
}

export async function stopSpeakingNative(): Promise<void> {
  const { TextToSpeech } = await import('@capacitor-community/text-to-speech');
  await TextToSpeech.stop();
}

/* ───────────────────────── Run notification ───────────────────────── */

const RUN_NOTIFICATION_ID = 4242;
let channelReady: Promise<unknown> | null = null;
let notifPermissionChecked = false;

/** Ongoing, silent notification with the live run status (lock screen and watch). */
export async function showRunNotification(title: string, body: string): Promise<void> {
  if (!isNative) return;
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  const perms = await LocalNotifications.checkPermissions();
  if (perms.display !== 'granted') {
    if (notifPermissionChecked) return;
    notifPermissionChecked = true;
    const req = await LocalNotifications.requestPermissions();
    if (req.display !== 'granted') return;
  }
  channelReady ??= LocalNotifications.createChannel({
    id: 'run',
    name: 'Run in progress',
    description: 'Current block, time and distance during a run',
    importance: 2,
    visibility: 1,
    vibration: false,
  }).catch((err) => {
    channelReady = null;
    throw err;
  });
  await channelReady;
  await LocalNotifications.schedule({
    notifications: [{ id: RUN_NOTIFICATION_ID, title, body, channelId: 'run', ongoing: true, autoCancel: false, silent: true }],
  });
}

export async function clearRunNotification(): Promise<void> {
  if (!isNative) return;
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  await LocalNotifications.cancel({ notifications: [{ id: RUN_NOTIFICATION_ID }] }).catch(() => undefined);
}

/* ───────────────────────── Files ───────────────────────── */

/** Remove stale unencrypted backup files previously written to the Android cache directory. */
export async function cleanBackupCache(): Promise<void> {
  if (!isNative) return;
  try {
    const { Filesystem, Directory } = await import('@capacitor/filesystem');
    const { files } = await Filesystem.readdir({ path: '', directory: Directory.Cache });
    await Promise.all(
      files
        .filter((f) => /^hybrid-backup-.*\.json$/.test(f.name))
        .map((f) => Filesystem.deleteFile({ path: f.name, directory: Directory.Cache }).catch(() => undefined)),
    );
  } catch {
    /* cache directory empty or inaccessible */
  }
}

/** Save a text file via the Android share sheet (to Drive, Files, email…). */
export async function shareTextFile(filename: string, contents: string, title: string): Promise<void> {
  const [{ Filesystem, Directory, Encoding }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')]);
  await cleanBackupCache();
  const written = await Filesystem.writeFile({ path: filename, data: contents, directory: Directory.Cache, encoding: Encoding.UTF8 });
  await Share.share({ title, files: [written.uri], dialogTitle: title });
}

export async function shareText(title: string, text: string): Promise<void> {
  const { Share } = await import('@capacitor/share');
  await Share.share({ title, text, dialogTitle: title });
}

/* ───────────────────────── App version / updates ───────────────────────── */

export const RELEASES_URL = 'https://github.com/Red-Kenn22/hybrid-fitness/releases/latest';
export const APK_URL = `${RELEASES_URL}/download/hybrid.apk`;

/** Installed Android build number (versionCode), or null on the web. */
export async function installedBuild(): Promise<number | null> {
  if (!isNative) return null;
  const { App } = await import('@capacitor/app');
  const info = await App.getInfo();
  return Number(info.build) || null;
}

/** Latest published Android build number from GitHub Releases (tag "android-<n>"). */
export async function latestBuild(): Promise<number | null> {
  try {
    const res = await fetch('https://api.github.com/repos/Red-Kenn22/hybrid-fitness/releases/latest', { headers: { Accept: 'application/vnd.github+json' } });
    if (!res.ok) return null;
    const tag = ((await res.json()) as { tag_name?: string }).tag_name ?? '';
    return Number(/^android-(\d+)$/.exec(tag)?.[1]) || null;
  } catch {
    return null;
  }
}

/** Android back button: go back in the app, or send the app to the background at the root. */
export async function installBackButton(goBack: () => boolean): Promise<() => void> {
  if (!isNative) return () => {};
  const { App } = await import('@capacitor/app');
  const handle = await App.addListener('backButton', () => {
    if (!goBack()) void App.minimizeApp();
  });
  return () => {
    void handle.remove();
  };
}
