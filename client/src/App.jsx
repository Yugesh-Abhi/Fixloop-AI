
import { Suspense, lazy } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';

import { AuthProvider } from './context/AuthContext';
import { OrgProvider } from './context/OrgContext';

import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { WorkspaceGate } from './components/workspace/WorkspaceGate';
import { AppShell } from './components/layout/AppShell';

import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { LoadingScreen } from './components/ui/LoadingScreen';

// Public Pages
const LandingPage = lazy(() =>
  import('./pages/public/LandingPage').then((m) => ({
    default: m.LandingPage,
  }))
);

const LoginPage = lazy(() =>
  import('./pages/public/LoginPage').then((m) => ({
    default: m.LoginPage,
  }))
);

const SignupPage = lazy(() =>
  import('./pages/public/SignupPage').then((m) => ({
    default: m.SignupPage,
  }))
);

const DemoPage = lazy(() =>
  import('./pages/public/DemoPage').then((m) => ({
    default: m.DemoPage,
  }))
);

// Application Pages
const DashboardPage = lazy(() =>
  import('./pages/app/DashboardPage').then((m) => ({
    default: m.DashboardPage,
  }))
);

const CasesPage = lazy(() =>
  import('./pages/app/CasesPage').then((m) => ({
    default: m.CasesPage,
  }))
);

const NewCasePage = lazy(() =>
  import('./pages/app/NewCasePage').then((m) => ({
    default: m.NewCasePage,
  }))
);

const CaseDetailPage = lazy(() =>
  import('./pages/app/CaseDetailPage').then((m) => ({
    default: m.CaseDetailPage,
  }))
);

const MemoryEvolutionPage = lazy(() =>
  import('./pages/app/MemoryEvolutionPage').then((m) => ({
    default: m.MemoryEvolutionPage,
  }))
);

const SettingsPage = lazy(() =>
  import('./pages/app/SettingsPage').then((m) => ({
    default: m.SettingsPage,
  }))
);

const NotFoundPage = lazy(() =>
  import('./pages/NotFoundPage').then((m) => ({
    default: m.NotFoundPage,
  }))
);

export function App() {
  return (
    <AuthProvider>
      <OrgProvider>
        <BrowserRouter>
          <ErrorBoundary>
            <Suspense
              fallback={
                <LoadingScreen message="Loading FixLoop AI..." />
              }
            >
              <Routes>
                {/* Public Routes */}
                <Route path="/" element={<LandingPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/signup" element={<SignupPage />} />
                <Route path="/demo" element={<DemoPage />} />

                {/* Protected Application Routes */}
                <Route element={<ProtectedRoute />}>
                  <Route element={<WorkspaceGate />}>
                    <Route element={<AppShell />}>
                      <Route
                        path="/dashboard"
                        element={<DashboardPage />}
                      />

                      {/* All Incidents */}
                      <Route
                        path="/cases"
                        element={<CasesPage />}
                      />

                      {/* Create Incident */}
                      <Route
                        path="/cases/new"
                        element={<NewCasePage />}
                      />

                      {/* Incident Details */}
                      <Route
                        path="/cases/:caseId"
                        element={<CaseDetailPage />}
                      />

                      <Route
                        path="/memory"
                        element={<MemoryEvolutionPage />}
                      />

                      <Route
                        path="/settings"
                        element={<SettingsPage />}
                      />
                    </Route>
                  </Route>
                </Route>

                {/* Fallback */}
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </Suspense>
          </ErrorBoundary>
        </BrowserRouter>
      </OrgProvider>
    </AuthProvider>
  );
}

export default App;
