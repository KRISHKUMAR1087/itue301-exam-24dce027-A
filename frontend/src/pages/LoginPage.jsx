import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import './LoginPage.css';

export default function LoginPage() {
  const [searchParams] = useSearchParams();
  const initialRole = searchParams.get('role') === 'doctor' ? 'doctor' : 'patient';
  const initialMode =
    searchParams.get('mode') === 'signup' && initialRole !== 'doctor'
      ? 'signup'
      : 'signin';

  const [mode, setMode] = useState(initialMode); // 'signin' | 'signup'
  const [portalRole, setPortalRole] = useState(initialRole); // 'patient' | 'doctor'

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');

  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const { token, role, user, login } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    const paramRole = searchParams.get('role');
    const paramMode = searchParams.get('mode');
    if (paramRole === 'doctor') {
      setPortalRole('doctor');
      setMode('signin');
    } else if (paramMode === 'signup') {
      setPortalRole('patient');
      setMode('signup');
    }
  }, [searchParams]);

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError('');
    setSuccessMsg('');
  };

  const switchRole = (nextRole) => {
    setPortalRole(nextRole);
    setError('');
  };

  const handleSignIn = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setSubmitting(true);

    try {
      const res = await api('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });

      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(payload.message || 'Sign in failed. Please check your credentials.');
        return;
      }

      const actualRole = payload.data?.user?.role;
      if (actualRole !== portalRole) {
        const expectedLabel = actualRole === 'doctor' ? 'Doctor' : 'Patient';
        setError(
          `This account belongs to the ${expectedLabel} portal. Please select ${expectedLabel} above.`
        );
        return;
      }

      login(payload.data);
      navigate(actualRole === 'doctor' ? '/doctor' : '/book');
    } catch {
      setError('Unable to reach server. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignUp = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setSubmitting(true);

    try {
      const res = await api('/auth/register', {
        method: 'POST',
        body: JSON.stringify({ name, email, phone, password }),
      });

      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        const detail =
          Array.isArray(payload.errors) && payload.errors.length > 0
            ? payload.errors.join(' · ')
            : payload.message;
        setError(detail || 'Registration failed. Please review your details.');
        return;
      }

      setPassword('');
      setMode('signin');
      setSuccessMsg('Patient account created! Please sign in.');
    } catch {
      setError('Unable to reach server. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="login-page-wrap">
      <div className="page-header">
        <h1 className="page-greeting">Good morning, Guest</h1>
      </div>

      <div className="login-center">
        <section className="card login-card" aria-label="MediSlot authentication">
          <div className="login-top-link-row">
            <Link to="/home" className="login-back-link">
              View clinic overview →
            </Link>
          </div>

          {token && (
            <div className="login-active-session">
              <span>Signed in as {user?.name || role}</span>
              <Link
                to={role === 'doctor' ? '/doctor' : '/book'}
                className="login-active-link"
              >
                Open {role === 'doctor' ? 'Doctor panel' : 'Booking'} →
              </Link>
            </div>
          )}

          <div className="login-brand">
            <span className="login-logo-circle" aria-hidden="true">
              <span className="login-logo-dot" />
            </span>
            <h2 className="login-title">MediSlot</h2>
            <p className="login-subtitle">
              {mode === 'signin'
                ? `Sign in to your ${portalRole === 'doctor' ? 'Doctor' : 'Patient'} portal`
                : 'Create your MediSlot account'}
            </p>
          </div>

          <div className="auth-tabs" role="tablist" aria-label="Authentication mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signin'}
              className={`auth-tab-btn ${mode === 'signin' ? 'active' : ''}`}
              onClick={() => switchMode('signin')}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              className={`auth-tab-btn ${mode === 'signup' ? 'active' : ''}`}
              onClick={() => switchMode('signup')}
            >
              Sign up
            </button>
          </div>

          <div className="role-toggle-wrap">
            <span className="role-toggle-label">Continue as</span>
            <div className="role-toggle" role="group" aria-label="Account role">
              <button
                type="button"
                className={`role-option-btn ${portalRole === 'patient' ? 'active' : ''}`}
                onClick={() => switchRole('patient')}
              >
                Patient
              </button>
              <button
                type="button"
                className={`role-option-btn ${portalRole === 'doctor' ? 'active' : ''}`}
                onClick={() => switchRole('doctor')}
              >
                Doctor
              </button>
            </div>
          </div>

          {successMsg && (
            <p className="login-success" role="status">
              {successMsg}
            </p>
          )}

          {mode === 'signup' && portalRole === 'doctor' ? (
            <div className="doctor-signup-notice">
              <p>
                Doctor accounts are provisioned directly by clinic administrators.
                Please sign in with your doctor credentials or choose Patient to
                register a new patient account.
              </p>
              <button
                type="button"
                className="btn-primary login-submit"
                onClick={() => switchMode('signin')}
              >
                Go to Doctor Sign in
              </button>
            </div>
          ) : (
            <form onSubmit={mode === 'signin' ? handleSignIn : handleSignUp}>
              {mode === 'signup' && (
                <div className="field-group">
                  <label className="field-label" htmlFor="signup-name">
                    Full name
                  </label>
                  <input
                    id="signup-name"
                    type="text"
                    className="input-control login-pill-input"
                    placeholder="Enter your full name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                </div>
              )}

              <div className="field-group">
                <label className="field-label" htmlFor="auth-email">
                  {mode === 'signin' ? 'Email or 10-digit mobile' : 'Email address'}
                </label>
                <input
                  id="auth-email"
                  type={mode === 'signin' ? 'text' : 'email'}
                  className="input-control login-pill-input"
                  placeholder={
                    portalRole === 'doctor'
                      ? 'doctor@medislot.com or mobile'
                      : mode === 'signin'
                        ? 'patient@medislot.com or 9876543210'
                        : 'patient@medislot.com'
                  }
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              {mode === 'signup' && (
                <div className="field-group">
                  <label className="field-label" htmlFor="signup-phone">
                    Phone number (10 digits)
                  </label>
                  <input
                    id="signup-phone"
                    type="tel"
                    className="input-control login-pill-input"
                    placeholder="9876543210"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    required
                  />
                </div>
              )}

              <div className="field-group">
                <label className="field-label" htmlFor="auth-password">
                  Password
                </label>
                <input
                  id="auth-password"
                  type="password"
                  className="input-control login-pill-input"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>

              {error && (
                <p className="login-error" role="alert">
                  {error}
                </p>
              )}

              <button
                type="submit"
                className="btn-primary login-submit"
                disabled={submitting}
              >
                {submitting
                  ? mode === 'signin'
                    ? 'Signing in…'
                    : 'Creating account…'
                  : mode === 'signin'
                    ? 'Sign in'
                    : 'Create patient account'}
              </button>
            </form>
          )}
        </section>
      </div>
    </main>
  );
}
