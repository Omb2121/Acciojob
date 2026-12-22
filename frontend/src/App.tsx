import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { AuthProvider } from './context/AuthContext';
import { MatchProvider } from './context/MatchContext';
import { Layout } from './components/Layout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { LoadingState } from './components/StatusStates';
import { LandingPage } from './pages/LandingPage';

// Route-level code splitting for fast initial stadium load
const AuthPage = lazy(() => import('./pages/AuthPage').then((m) => ({ default: m.AuthPage })));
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

function AnimatedRoutes() {
  const location = useLocation();
  return (
    <Suspense fallback={<LoadingState label="Loading stadium module..." />}>
      <AnimatePresence mode="wait">
        <motion.div
          key={location.pathname}
          initial={{ opacity: 0, y: 10, scale: 0.994 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -6, scale: 0.996 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        >
          <Routes location={location}>
            <Route path="/" element={<LandingPage />} />
            <Route path="/auth" element={<AuthPage />} />
            <Route path="/live" element={<LiveMatchPage />} />
            <Route path="/predictions" element={<PredictionsPage />} />
            <Route path="/chat" element={<ChatPage />} />
            <Route path="/ask" element={<AskPage />} />
            <Route path="/what-if" element={<WhatIfLabPage />} />
            <Route path="/stream" element={<StreamObservabilityPage />} />
            <Route
              path="/admin"
              element={
                <ProtectedRoute requiredRole="admin">
                  <AdminDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </motion.div>
      </AnimatePresence>
    </Suspense>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <AuthProvider>
          <MatchProvider matchId="demo">
            <Layout>
              <AnimatedRoutes />
            </Layout>
          </MatchProvider>
        </AuthProvider>
      </BrowserRouter>
    </MotionConfig>
  );
}
