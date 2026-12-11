import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { MainLayout } from './components/Layout/MainLayout';

import Login from './pages/Login';
import IdpLogin from './pages/IdpLogin';
import OAuthCallback from './pages/OAuthCallback';
import Dashboard from './pages/Dashboard';
import Products from './pages/Products';
import Suppliers from './pages/Suppliers';
import Inbound from './pages/Inbound';
import Outbound from './pages/Outbound';
import PurchaseOrders from './pages/PurchaseOrders';
import Batches from './pages/Batches';
import AuditLogs from './pages/AuditLogs';
import Users from './pages/Users';
import Operations from './pages/Operations';

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
          <div className="max-w-md w-full bg-white rounded-xl border border-slate-200 p-6 text-center shadow-sm">
            <h1 className="text-lg font-bold text-slate-900">Algo inesperado aconteceu</h1>
            <p className="text-sm text-slate-500 mt-2">
              Ocorreu uma falha ao renderizar esta tela. Recarregue a página para continuar.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 px-4 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-blue-700"
            >
              Recarregar Aplicação
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const IndexRedirect = () => {
  const { isGerente, user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={isGerente ? '/dashboard' : '/batches'} replace />;
};

function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/sso/idp-login" element={<IdpLogin />} />
            <Route path="/oauth/callback" element={<OAuthCallback />} />
            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <MainLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<IndexRedirect />} />
              <Route
                path="dashboard"
                element={
                  <ProtectedRoute requireGerente>
                    <Dashboard />
                  </ProtectedRoute>
                }
              />
              <Route path="products" element={<Products />} />
              <Route
                path="suppliers"
                element={
                  <ProtectedRoute requireGerente>
                    <Suppliers />
                  </ProtectedRoute>
                }
              />
              <Route path="inbound" element={<Inbound />} />
              <Route path="outbound" element={<Outbound />} />
              <Route path="batches" element={<Batches />} />
              <Route path="operations" element={<Operations />} />
              <Route
                path="purchase-orders"
                element={
                  <ProtectedRoute requireGerente>
                    <PurchaseOrders />
                  </ProtectedRoute>
                }
              />
              <Route
                path="audit"
                element={
                  <ProtectedRoute requireGerente>
                    <AuditLogs />
                  </ProtectedRoute>
                }
              />
              <Route
                path="users"
                element={
                  <ProtectedRoute requireGerente>
                    <Users />
                  </ProtectedRoute>
                }
              />
              <Route path="*" element={<IndexRedirect />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          <Toaster position="top-right" />
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}

export default App;
