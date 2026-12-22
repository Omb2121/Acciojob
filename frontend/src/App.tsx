import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { AuthProvider } from './context/AuthContext';
import { MatchProvider } from './context/MatchContext';
import { Layout } from './components/Layout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { LandingPage } from './pages/LandingPage';
import { AuthPage } from './pages/AuthPage';
import { LiveMatchPage } from './pages/LiveMatchPage';
import { PredictionsPage } from './pages/PredictionsPage';
import { ChatPage } from './pages/ChatPage';
import { AskPage } from './pages/AskPage';
import { WhatIfLabPage } from './pages/WhatIfLabPage';
import { StreamObservabilityPage } from './pages/StreamObservabilityPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';

function AnimatedRoutes() {
  const location = useLocation();
  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={location.pathname}
        initial={{ opacity: 0, y: 10, scale: 0.994 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -6, scale: 0.996 }}
        transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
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
