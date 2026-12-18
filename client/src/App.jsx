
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

// Production Application Pages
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

// Demo Pages
// These components use default exports.
const DemoEntryPage = lazy(() =>
  import('./pages/demo/DemoEntryPage')
);

const DemoDashboardPage = lazy(() =>
  import('./pages/demo/DemoDashboardPage')
);

const DemoCasesPage = lazy(() =>
  import('./pages/demo/DemoCasesPage')
);

const DemoNewCasePage = lazy(() =>
  import('./pages/demo/DemoNewCasePage')
);

const DemoCaseDetailPage = lazy(() =>
  import('./pages/demo/DemoCaseDetailPage')
);

const DemoMemoryPage = lazy(() =>
  import('./pages/demo/DemoMemoryPage')
);

const DemoSettingsPage = lazy(() =>
  import('./pages/demo/DemoSettingsPage')
);

// Demo Layouts
const DemoAppShell = lazy(() =>
  import('./components/layout/DemoAppShell')
);

const DemoRouteLayout = lazy(() =>
  import('./components/layout/DemoRouteLayout').then((m) => ({
    default: m.DemoRouteLayout,
  }))
);

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <ErrorBoundary>
          <Suspense fallback={<LoadingScreen message="Loading FixLoop AI..." />}>
            <Routes>
              {/* Public Pages */}
              <Route path="/" element={<LandingPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/signup" element={<SignupPage />} />

              {/* Public, read-only demo preview */}
              <Route path="/demo" element={<DemoPage />} />

              {/* Shared isolated demo session */}
              <Route path="/demo/*" element={<DemoRouteLayout />}>
                {/* Creates the isolated demo session */}
                <Route path="start" element={<DemoEntryPage />} />

                {/* Interactive demo workspace */}
                <Route element={<DemoAppShell />}>
                  <Route index element={<DemoDashboardPage />} />
                  <Route path="dashboard" element={<DemoDashboardPage />} />
                  <Route path="cases" element={<DemoCasesPage />} />
                  <Route path="cases/new" element={<DemoNewCasePage />} />
                  <Route
                    path="cases/:caseId"
                    element={<DemoCaseDetailPage />}
                  />
                  <Route path="memory" element={<DemoMemoryPage />} />
                  <Route path="settings" element={<DemoSettingsPage />} />
                </Route>
              </Route>

              {/* Production workspace */}
              <Route element={<ProtectedRoute />}>
                <Route element={<OrgProvider />}>
                  <Route element={<WorkspaceGate />}>
                    <Route element={<AppShell />}>
                      <Route
                        path="/dashboard"
                        element={<DashboardPage />}
                      />
                      <Route path="/cases" element={<CasesPage />} />
                      <Route
                        path="/cases/new"
                        element={<NewCasePage />}
                      />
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
              </Route>

              {/* Not Found */}
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </ErrorBoundary>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
