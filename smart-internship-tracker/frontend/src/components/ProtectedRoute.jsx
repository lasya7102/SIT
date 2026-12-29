import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

function FullScreenLoader() {
  return (
    <div className="flex h-screen items-center justify-center bg-bg">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-border border-t-brand" aria-label="Loading" />
    </div>
  );
}

// Logged-out users are sent to /login.
export function ProtectedRoute() {
  const { user, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  return user ? <Outlet /> : <Navigate to="/login" replace />;
}

// Logged-in users visiting /login or /register are sent to the dashboard.
export function PublicOnlyRoute() {
  const { user, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  return user ? <Navigate to="/" replace /> : <Outlet />;
}
