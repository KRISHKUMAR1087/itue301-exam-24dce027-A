import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import NavBar from './components/NavBar';
import ProtectedRoute from './components/ProtectedRoute';
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import BookAppointmentPage from './pages/BookAppointmentPage';
import MyAppointmentsPage from './pages/MyAppointmentsPage';
import ProfilePage from './pages/ProfilePage';
import NotFoundPage from './pages/NotFoundPage';

// DoctorPanel is imported ONLY via React.lazy so Vite splits it into a separate on-demand chunk
const DoctorPanel = lazy(() => import('./pages/DoctorPanel'));

function PatientRouteGuard({ children }) {
  const { role } = useAuth();

  if (role === 'doctor') {
    return <Navigate to="/doctor" replace />;
  }

  return children;
}

function DoctorRouteGuard() {
  const { role } = useAuth();

  if (role !== 'doctor') {
    return <Navigate to="/my-appointments" replace />;
  }

  return (
    <Suspense
      fallback={
        <div className="suspense-card">
          <p>Loading doctor tools…</p>
        </div>
      }
    >
      <DoctorPanel />
    </Suspense>
  );
}

function AppRoutes() {
  const { token } = useAuth();

  return (
    <div className="app-shell">
      {token && <NavBar />}
      <Routes>
        <Route path="/" element={<LoginPage />} />
        <Route path="/home" element={<LandingPage />} />
        <Route path="/login" element={<Navigate to="/" replace />} />
        <Route
          path="/book"
          element={
            <ProtectedRoute>
              <PatientRouteGuard>
                <BookAppointmentPage />
              </PatientRouteGuard>
            </ProtectedRoute>
          }
        />
        <Route
          path="/my-appointments"
          element={
            <ProtectedRoute>
              <PatientRouteGuard>
                <MyAppointmentsPage />
              </PatientRouteGuard>
            </ProtectedRoute>
          }
        />
        <Route
          path="/doctor"
          element={
            <ProtectedRoute>
              <DoctorRouteGuard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/profile"
          element={
            <ProtectedRoute>
              <ProfilePage />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AuthProvider>
  );
}
