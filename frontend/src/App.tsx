import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { AuthProvider } from './context/AuthContext';
import { MatchProvider } from './context/MatchContext';
import { Layout } from './components/Layout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { LoadingState } from './components/StatusStates';
import { ErrorBoundary } from './components/ErrorBoundary';
import { CinematicHomePage } from './pages/CinematicHomePage';
import { LandingPage } from './pages/LandingPage';

// Route-level code splitting for fast initial stadium load
const AuthPage = lazy(() => import('./pages/AuthPage').then((m) => ({ default: m.AuthPage })));
const ApproveLoginPage = lazy(() =>
  import('./pages/ApproveLoginPage').then((m) => ({ default: m.ApproveLoginPage }))
);
const LiveMatchPage = lazy(() => import('./pages/LiveMatchPage').then((m) => ({ default: m.LiveMatchPage })));
const PredictionsPage = lazy(() => import('./pages/PredictionsPage').then((m) => ({ default: m.PredictionsPage })));
const ChatPage = lazy(() => import('./pages/ChatPage').then((m) => ({ default: m.ChatPage })));
const AskPage = lazy(() => import('./pages/AskPage').then((m) => ({ default: m.AskPage })));
const WhatIfLabPage = lazy(() => import('./pages/WhatIfLabPage').then((m) => ({ default: m.WhatIfLabPage })));
const StreamObservabilityPage = lazy(() =>
  import('./pages/StreamObservabilityPage').then((m) => ({ default: m.StreamObservabilityPage }))
);
const AdminDashboardPage = lazy(() =>
  import('./pages/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage }))
);

function AppRoutes() {
  // GSAP owns page entrances & ScrollTrigger inside each page via useStadiumPageMotion
  // so there is zero competing Framer Motion route wrapper delaying mounts.
  return (
    <Suspense fallback={<LoadingState label="Loading stadium module..." />}>
      <Routes>
        <Route path="/" element={<CinematicHomePage />} />
        <Route path="/centre" element={<Layout><LandingPage /></Layout>} />
        <Route path="/auth" element={<Layout><AuthPage /></Layout>} />
        <Route path="/auth/approve" element={<ApproveLoginPage />} />
        <Route path="/live" element={<Layout><LiveMatchPage /></Layout>} />
        <Route path="/predictions" element={<Layout><PredictionsPage /></Layout>} />
        <Route path="/chat" element={<Layout><ChatPage /></Layout>} />
        <Route path="/ask" element={<Layout><AskPage /></Layout>} />
        <Route path="/what-if" element={<Layout><WhatIfLabPage /></Layout>} />
        <Route path="/stream" element={<Layout><StreamObservabilityPage /></Layout>} />
        <Route
          path="/admin"
          element={
            <Layout>
              <ProtectedRoute requiredRole="admin">
                <AdminDashboardPage />
              </ProtectedRoute>
            </Layout>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <AuthProvider>
          <MatchProvider matchId="demo">
            <ErrorBoundary>
              <AppRoutes />
            </ErrorBoundary>
          </MatchProvider>
        </AuthProvider>
      </BrowserRouter>
    </MotionConfig>
  );
}
