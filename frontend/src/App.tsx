import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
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
import { AdminDashboardPage } from './pages/AdminDashboardPage';

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <MatchProvider matchId="demo">
          <Layout>
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/auth" element={<AuthPage />} />
              <Route path="/live" element={<LiveMatchPage />} />
              <Route path="/predictions" element={<PredictionsPage />} />
              <Route path="/chat" element={<ChatPage />} />
              <Route path="/ask" element={<AskPage />} />
              <Route path="/what-if" element={<WhatIfLabPage />} />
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
          </Layout>
        </MatchProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
