import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { LoadingState } from './StatusStates';
import type { UserRole } from '../types';

export function ProtectedRoute({
  children,
  requiredRole,
}: {
  children: React.ReactNode;
  requiredRole?: UserRole;
}) {
  const { user, loading } = useAuth();
  if (loading) return <LoadingState label="Checking session..." />;
  if (!user) return <Navigate to="/auth" replace />;
  if (requiredRole && user.role !== requiredRole) {
    return (
      <div className="glass-panel p-10 text-center space-y-2">
        <h2 className="font-display text-xl font-bold text-rose-300">Admin Access Required</h2>
        <p className="text-sm text-slate-400">
          Your account has the <strong className="text-white">{user.role}</strong> role. Public signups cannot self-assign admin privileges.
        </p>
      </div>
    );
  }
  return <>{children}</>;
}
