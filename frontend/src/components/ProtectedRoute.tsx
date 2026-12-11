import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

export const ProtectedRoute: React.FC<{ children: React.ReactNode; requireGerente?: boolean }> = ({
  children,
  requireGerente
}) => {
  const { isAuthenticated, isGerente, initializing } = useAuth();

  if (initializing) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (requireGerente && !isGerente) {
    return <Navigate to="/batches" replace />;
  }

  return <>{children}</>;
};
