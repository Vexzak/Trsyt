import { BrowserRouter, Navigate, Outlet, Route, Routes, Link } from 'react-router-dom';
import { Heart } from 'lucide-react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ToastProvider } from './contexts/ToastContext';
import { AppShell } from './components/layout/AppShell';
import { FullPageLoader } from './components/ui/Spinner';
import LoginPage from './pages/LoginPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import AcceptInvitePage from './pages/AcceptInvitePage';
import HomePage from './pages/HomePage';
import MapPage from './pages/MapPage';
import LocationDetailPage from './pages/LocationDetailPage';
import CalendarPage from './pages/CalendarPage';
import DateDetailPage from './pages/DateDetailPage';
import UpcomingPage from './pages/UpcomingPage';
import DreamsPage from './pages/DreamsPage';
import MemoriesPage from './pages/MemoriesPage';
import FavoritesPage from './pages/FavoritesPage';
import NotificationsPage from './pages/NotificationsPage';
import ActivityPage from './pages/ActivityPage';
import SecurityPage from './pages/SecurityPage';
import SettingsPage from './pages/SettingsPage';

function RequireAuth() {
  const { session, profile, coupleId, loading, signOut } = useAuth();

  if (loading) return <FullPageLoader />;
  if (!session) return <Navigate to="/login" replace />;

  if (!profile || !coupleId) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-ivory px-6 text-center">
        <Heart className="h-8 w-8 text-rose-400" />
        <h1 className="mt-4 font-serif text-3xl font-semibold text-charcoal">Almost there</h1>
        <p className="mt-2 max-w-sm text-sm leading-relaxed text-charcoal-muted">
          Your account is signed in, but it isn't linked to a Tryst couple yet. If you were invited, open your invitation link
          again, or ask the superuser to check your access.
        </p>
        <button
          type="button"
          onClick={() => void signOut()}
          className="mt-5 rounded-full bg-rose-500 px-5 py-2.5 text-sm font-medium text-white"
        >
          Sign out
        </button>
      </div>
    );
  }

  return <Outlet />;
}

function NotFoundPage() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
      <Heart className="h-8 w-8 text-rose-300" />
      <h1 className="mt-4 font-serif text-3xl font-semibold text-charcoal">This page wandered off</h1>
      <p className="mt-2 text-sm text-charcoal-muted">Let's get you back to your little world.</p>
      <Link to="/" className="mt-5 rounded-full bg-rose-500 px-5 py-2.5 text-sm font-medium text-white">
        Back home
      </Link>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/accept-invite" element={<AcceptInvitePage />} />

            <Route element={<RequireAuth />}>
              <Route element={<AppShell />}>
                <Route index element={<HomePage />} />
                <Route path="/map" element={<MapPage />} />
                <Route path="/map/:id" element={<LocationDetailPage />} />
                <Route path="/calendar" element={<CalendarPage />} />
                <Route path="/calendar/:id" element={<DateDetailPage />} />
                <Route path="/upcoming" element={<UpcomingPage />} />
                <Route path="/dreams" element={<DreamsPage />} />
                <Route path="/memories" element={<MemoriesPage />} />
                <Route path="/favorites" element={<FavoritesPage />} />
                <Route path="/notifications" element={<NotificationsPage />} />
                <Route path="/activity" element={<ActivityPage />} />
                <Route path="/security" element={<SecurityPage />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </Route>
          </Routes>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
