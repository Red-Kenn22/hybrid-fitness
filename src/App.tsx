import { lazy, Suspense } from 'react';
import { HashRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { DateProvider } from './app/DateProvider';
import { StoreProvider, useStoreContext } from './app/StoreProvider';
import { AppShell } from './components/AppShell';
import { Spinner } from './components/ui';
import { UpdateBanner } from './components/UpdateBanner';
import { NativeBridge } from './native/NativeBridge';
import { HealthAutoSync } from './native/HealthAutoSync';
import { isNative } from './native/platform';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthProvider, useAuth } from './features/auth/AuthProvider';
import { OnboardingWizard } from './features/auth/onboarding/OnboardingWizard';
import { SignInScreen } from './features/auth/SignInScreen';
import { TodayScreen } from './features/today/TodayScreen';

// Route-level code splitting keeps the first paint small on mobile data.
const NutritionScreen = lazy(() => import('./features/nutrition/NutritionScreen'));
const CycleScreen = lazy(() => import('./features/cycle/CycleScreen'));
const ProgressScreen = lazy(() => import('./features/progress/ProgressScreen'));
const SettingsScreen = lazy(() => import('./features/settings/SettingsScreen'));
const TrainScreen = lazy(() => import('./features/training/TrainScreen'));
const WorkoutScreen = lazy(() => import('./features/training/WorkoutScreen'));
const RunScreen = lazy(() => import('./features/training/running/RunScreen'));
const RecipeEditor = lazy(() => import('./features/recipes/RecipeEditor'));
const ShoppingScreen = lazy(() => import('./features/recipes/ShoppingScreen'));
const LearnScreen = lazy(() => import('./features/learn/LearnScreen'));
const MeasurementsScreen = lazy(() => import('./features/progress/body/MeasurementsScreen'));
const PhotosScreen = lazy(() => import('./features/progress/photos/PhotosScreen'));
const CompareScreen = lazy(() => import('./features/progress/photos/CompareScreen'));
const CameraScreen = lazy(() => import('./features/progress/photos/CameraScreen'));

function FullScreenSpinner() {
  return (
    <div className="flex min-h-dvh items-center justify-center">
      <Spinner />
    </div>
  );
}

function EditOnboarding() {
  const navigate = useNavigate();
  return <OnboardingWizard onDone={() => navigate('/settings')} />;
}

function ProfileGate() {
  const { profile } = useStoreContext();
  const { mode } = useAuth();
  const navigate = useNavigate();
  if (profile === undefined) return <FullScreenSpinner />;
  if (profile === null || !profile.onboarded) return <OnboardingWizard onDone={() => navigate('/', { replace: true })} />;
  return (
    <DateProvider>
      {isNative && mode === 'firebase' && <HealthAutoSync />}
      <Suspense fallback={<FullScreenSpinner />}>
        <Routes>
          <Route path="/onboarding" element={<EditOnboarding />} />
          {/* Full-screen logger (no bottom nav). */}
          <Route path="/train/session" element={<WorkoutScreen />} />
          <Route path="/train/run" element={<RunScreen />} />
          <Route path="/progress/photos/camera" element={<CameraScreen />} />
          <Route element={<AppShell />}>
            <Route index element={<TodayScreen />} />
            <Route path="food" element={<NutritionScreen />} />
            <Route path="food/recipes/new" element={<RecipeEditor />} />
            <Route path="food/recipes/:id" element={<RecipeEditor />} />
            <Route path="food/shopping" element={<ShoppingScreen />} />
            <Route path="learn" element={<LearnScreen />} />
            <Route path="learn/:slug" element={<LearnScreen />} />
            <Route path="train" element={<TrainScreen />} />
            <Route path="cycle" element={profile.cycleSettings.enabled ? <CycleScreen /> : <Navigate to="/" replace />} />
            <Route path="progress" element={<ProgressScreen />} />
            <Route path="progress/measurements" element={<MeasurementsScreen />} />
            <Route path="progress/photos" element={<PhotosScreen />} />
            <Route path="progress/photos/compare" element={<CompareScreen />} />
            <Route path="settings" element={<SettingsScreen />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </Suspense>
    </DateProvider>
  );
}

function AuthGate() {
  const { status, user, mode } = useAuth();
  if (status === 'loading') return <FullScreenSpinner />;
  if (status === 'signedOut' || !user) return <SignInScreen />;
  return (
    <StoreProvider key={`${mode}:${user.uid}`} user={user} mode={mode} fallback={<FullScreenSpinner />}>
      <ProfileGate />
    </StoreProvider>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <HashRouter>
        {/* Website: service-worker updates. Android app: new APKs + back button. */}
        {isNative ? <NativeBridge /> : <UpdateBanner />}
        <AuthProvider>
          <AuthGate />
        </AuthProvider>
      </HashRouter>
    </ErrorBoundary>
  );
}
