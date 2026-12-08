import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatLiveDate } from '../utils/formatDate';
import './LoginPage.css';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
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

      login(payload.data);
      const userRole = payload.data?.user?.role;
      navigate(userRole === 'doctor' ? '/doctor' : '/book');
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
        <p className="page-date">{formatLiveDate()}</p>
      </div>

      <div className="login-center">
        <section className="card login-card" aria-label="Sign in to MediSlot">
          <div className="login-brand">
            <span className="login-logo-circle" aria-hidden="true">
              <span className="login-logo-dot" />
            </span>
            <h2 className="login-title">MediSlot</h2>
            <p className="login-subtitle">Sign in to manage your clinic visits</p>
          </div>

          <form onSubmit={handleSubmit}>
            <div className="field-group">
              <label className="field-label" htmlFor="login-email">
                Email address
              </label>
              <input
                id="login-email"
                type="email"
                className="input-control login-pill-input"
                placeholder="you@medislot.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="login-password">
                Password
              </label>
              <input
                id="login-password"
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
              {submitting ? 'Signing in…' : 'Sign in'}
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}
