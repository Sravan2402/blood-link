import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext';

import SplashScreen from './pages/SplashScreen';
import AuthPage from './pages/AuthPage';
import DonorDashboard from './pages/DonorDashboard';
import HospitalDashboard from './pages/HospitalDashboard';
import AdminDashboard from './pages/AdminDashboard';
import RequestDetail from './pages/RequestDetail';
import DonorPassport from './pages/DonorPassport';
import Leaderboard from './pages/Leaderboard';
import NotFound from './pages/NotFound';

// Loading spinner
function Loader() {
  return (
    <div className="loader-container" style={{ minHeight: '100vh' }}>
      <div>
        <div className="spinner" style={{ margin: '0 auto 16px' }}></div>
        <p style={{ color: 'var(--gray-500)', textAlign: 'center' }}>Loading BloodLink...</p>
      </div>
    </div>
  );
}

// Protected route wrapper
function ProtectedRoute({ children, allowedRoles }) {
  const { user, loading } = useAuth();
  if (loading) return <Loader />;
  if (!user) return <Navigate to="/login" replace />;
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to="/dashboard" replace />;
  }
  return children;
}

// Dashboard router — sends user to the right dashboard based on role
function DashboardRouter() {
  const { user, loading } = useAuth();
  if (loading) return <Loader />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === 'admin') return <Navigate to="/admin" replace />;
  if (user.role === 'hospital') return <Navigate to="/hospital" replace />;
  return <Navigate to="/donor" replace />;
}

export default function App() {
  const { loading } = useAuth();
  if (loading) return <Loader />;

  return (
    <Router>
      <Routes>
        {/* Public routes */}
        <Route path="/" element={<SplashScreen />} />
        <Route path="/login" element={<AuthPage mode="login" />} />
        <Route path="/register" element={<AuthPage mode="register" />} />
        <Route path="/leaderboard" element={<Leaderboard />} />

        {/* Dashboard router */}
        <Route path="/dashboard" element={<DashboardRouter />} />

        {/* Donor routes */}
        <Route
          path="/donor/*"
          element={
            <ProtectedRoute allowedRoles={['donor']}>
              <DonorDashboard />
            </ProtectedRoute>
          }
        />

        {/* Hospital routes */}
        <Route
          path="/hospital/*"
          element={
            <ProtectedRoute allowedRoles={['hospital']}>
              <HospitalDashboard />
            </ProtectedRoute>
          }
        />

        {/* Admin routes */}
        <Route
          path="/admin/*"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AdminDashboard />
            </ProtectedRoute>
          }
        />

        {/* Shared detail routes */}
        <Route
          path="/requests/:id"
          element={
            <ProtectedRoute>
              <RequestDetail />
            </ProtectedRoute>
          }
        />
        <Route
          path="/passport/:donorId"
          element={
            <ProtectedRoute>
              <DonorPassport />
            </ProtectedRoute>
          }
        />

        <Route path="*" element={<NotFound />} />
      </Routes>
    </Router>
  );
}
