import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, Outlet, useLocation } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';

import { AuthProvider, useAuth } from './context/AuthContext';
import { CareerProvider } from './context/CareerContext';
import { Sidebar } from './components/Sidebar';
import { AuthPage } from './pages/AuthPage';
import { DashboardPage } from './pages/DashboardPage';
import { MyCVPage } from './pages/MyCVPage';
import { CareerPathsPage } from './pages/CareerPathsPage';
import { LiveJobsPage } from './pages/LiveJobsPage';
import { SkillGapPage } from './pages/SkillGapPage';
import { ApplicationsPage } from './pages/ApplicationsPage';
import { AdminPage } from './pages/AdminPage';
import { LandingPage } from './pages/LandingPage';

const PublicRootRoute = () => {
  const { isAuthenticated, isLoadingAuth, user } = useAuth();

  if (isLoadingAuth) {
    return (
      <div className="min-h-screen bg-base-200 flex flex-col items-center justify-center gap-3 text-base-content/70">
        <span className="loading loading-spinner loading-md text-primary" />
        <p className="text-xs font-semibold uppercase tracking-wider">
          Verifying secure session...
        </p>
      </div>
    );
  }

  if (isAuthenticated) {
    return <Navigate to={user?.role === 'admin' ? '/admin' : '/my-cv'} replace />;
  }

  return <LandingPage />;
};

const RoleBasedHome = () => {
  const { user } = useAuth();
  return user?.role === 'admin' ? <AdminPage /> : <DashboardPage />;
};

const AdminRoute = ({ children }) => {
  const { isAuthenticated, isLoadingAuth, user } = useAuth();
  const location = useLocation();

  if (isLoadingAuth) {
    return (
      <div className="min-h-screen bg-base-200 flex flex-col items-center justify-center gap-3 text-base-content/70">
        <span className="loading loading-spinner loading-md text-primary" />
        <p className="text-xs font-semibold uppercase tracking-wider">
          Verifying administrator access...
        </p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (user?.role !== 'admin') {
    return <Navigate to="/" replace />;
  }

  return children || <AdminPage />;
};

const ProtectedShell = () => {
  const { isAuthenticated, isLoadingAuth } = useAuth();
  const location = useLocation();

  if (isLoadingAuth) {
    return (
      <div className="min-h-screen bg-base-200 flex flex-col items-center justify-center gap-3 text-base-content/70">
        <span className="loading loading-spinner loading-md text-primary" />
        <p className="text-xs font-semibold uppercase tracking-wider">
          Verifying secure session...
        </p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return (
    <div className="flex min-h-screen bg-base-200 text-base-content antialiased print-shell-reset">
      {/* Persistent Left Sidebar */}
      <Sidebar />

      {/* Spacious Main Area */}
      <main className="flex-1 bg-base-200 min-h-screen p-8 overflow-y-auto print-shell-reset">
        <Outlet />
      </main>
    </div>
  );
};

export function App() {
  return (
    <AuthProvider>
      <CareerProvider>
        <BrowserRouter>
          <Routes>
            {/* Public Overview Landing & Progressive Auth Routes */}
            <Route path="/" element={<PublicRootRoute />} />
            <Route path="/login" element={<AuthPage />} />
            <Route path="/register" element={<AuthPage />} />

            {/* Protected Workspace Routes */}
            <Route element={<ProtectedShell />}>
              <Route path="/dashboard" element={<RoleBasedHome />} />
              <Route
                path="/admin"
                element={
                  <AdminRoute>
                    <AdminPage />
                  </AdminRoute>
                }
              />
              <Route path="/my-cv" element={<MyCVPage />} />
              <Route path="/career-paths" element={<CareerPathsPage />} />
              <Route path="/jobs" element={<LiveJobsPage />} />
              <Route path="/skill-gap" element={<SkillGapPage />} />
              <Route path="/applications" element={<ApplicationsPage />} />
              <Route path="/interview" element={<Navigate to="/my-cv" replace />} />
              <Route path="/mock-interview" element={<Navigate to="/my-cv" replace />} />
              <Route path="/radar-progress" element={<Navigate to="/my-cv" replace />} />
              <Route path="/radar" element={<Navigate to="/my-cv" replace />} />
              <Route path="/progress" element={<Navigate to="/my-cv" replace />} />
            </Route>

            {/* Fallback to Dashboard (redirects to /login if unauthenticated) */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>

          {/* Global Toast Notifications */}
          <Toaster
            position="top-right"
            toastOptions={{
              duration: 3500,
              style: {
                background: '#111827',
                color: '#FFFFFF',
                borderRadius: '0.75rem',
                border: '1px solid #374151',
                fontSize: '0.875rem'
              }
            }}
          />
        </BrowserRouter>
      </CareerProvider>
    </AuthProvider>
  );
}

export default App;
