import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import Layout from './components/layout/Layout';
import { ProtectedRoute, PublicOnlyRoute } from './components/ProtectedRoute';
import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import Profile from './pages/Profile';
import Internships from './pages/Internships';
import InternshipDetail from './pages/InternshipDetail';
import Recommended from './pages/Recommended';
import InternshipManagement from './pages/InternshipManagement';
import Notifications from './pages/Notifications';
// loaded on demand: it is the only page that needs the charting library
const Analytics = lazy(() => import('./pages/Analytics'));
const SkillAnalysis = lazy(() => import('./pages/SkillAnalysis'));

export default function App() {
  return (
    <Routes>
      <Route element={<PublicOnlyRoute />}>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
      </Route>

      <Route element={<ProtectedRoute />}>
        <Route element={<Layout />}>
          <Route index element={<Dashboard />} />
          <Route path="/internships" element={<Internships />} />
          <Route path="/internships/:id" element={<InternshipDetail />} />
          <Route path="/recommended" element={<Recommended />} />
          <Route path="/management" element={<InternshipManagement />} />
          <Route path="/skills" element={<Suspense fallback={<div className="h-40 skeleton rounded-2xl" aria-hidden="true" />}><SkillAnalysis /></Suspense>} />
          <Route path="/analytics" element={<Suspense fallback={<div className="h-40 skeleton rounded-2xl" aria-hidden="true" />}><Analytics /></Suspense>} />
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/profile" element={<Profile />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
