import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import './NotFoundPage.css';

export default function NotFoundPage() {
  const { token, role } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const portalLinks = token
    ? role === 'doctor'
      ? [
          { to: '/doctor', label: 'Doctor panel', primary: true },
          { to: '/profile', label: 'Profile', primary: false },
          { to: '/', label: 'Home', primary: false },
        ]
      : [
          { to: '/book', label: 'Book appointment', primary: true },
          { to: '/my-appointments', label: 'My appointments', primary: false },
          { to: '/', label: 'Home', primary: false },
        ]
    : [
        { to: '/', label: 'Sign in', primary: true },
        { to: '/?mode=signup', label: 'Create account', primary: false },
        { to: '/home', label: 'Clinic overview', primary: false },
      ];

  return (
    <div className="notfound-wrap">
      {!token && (
        <header className="navbar notfound-navbar">
          <Link to="/" className="navbar-brand" aria-label="MediSlot home">
            <span className="brand-mark" aria-hidden="true">
              <span className="brand-dot" />
            </span>
            <span className="brand-name">MediSlot</span>
          </Link>

          <div className="navbar-right">
            <Link to="/" className="btn-secondary navbar-logout">
              Sign in
            </Link>
            <Link to="/home" className="btn-primary notfound-nav-home">
              Home
            </Link>
          </div>
        </header>
      )}

      <main className="notfound-main">
        <div className="page-header">
          <h1 className="page-greeting">Page not found</h1>
        </div>

        <section className="notfound-grid" aria-label="404 error details">
          <div className="card notfound-card">
            <span className="notfound-status-pill">
              <span className="notfound-status-dot" aria-hidden="true" />
              Error 404 · Unrecognized route
            </span>

            <h2 className="notfound-heading">This clinic slot doesn&apos;t exist.</h2>

            <p className="notfound-message">
              We couldn&apos;t find a MediSlot page matching{' '}
              <code className="notfound-path">{location.pathname}</code>. The link may be
              outdated or mistyped.
            </p>

            <div className="notfound-actions">
              {portalLinks.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  className={item.primary ? 'btn-primary' : 'btn-secondary'}
                >
                  {item.label}
                </Link>
              ))}
              <button
                type="button"
                className="btn-secondary"
                onClick={() => navigate(-1)}
              >
                Go back
              </button>
            </div>
          </div>

          <aside className="card notfound-visual-card" aria-hidden="true">
            <div className="notfound-code-row">
              <span className="notfound-code">404</span>
              <span className="notfound-badge">NO SLOT</span>
            </div>

            <div className="notfound-illustration">
              <svg
                viewBox="0 0 260 150"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="notfound-svg"
              >
                <rect
                  x="12"
                  y="14"
                  width="236"
                  height="122"
                  rx="18"
                  fill="#FFFFFF"
                />
                <rect x="30" y="34" width="74" height="10" rx="5" fill="#1B2340" />
                <rect x="30" y="52" width="118" height="8" rx="4" fill="#E3E7EF" />
                <rect x="176" y="32" width="54" height="22" rx="11" fill="#B6E52B" />
                <line
                  x1="30"
                  y1="76"
                  x2="230"
                  y2="76"
                  stroke="#E3E7EF"
                  strokeWidth="1.5"
                />
                <rect
                  x="30"
                  y="92"
                  width="58"
                  height="26"
                  rx="13"
                  fill="#EEF1F6"
                />
                <rect
                  x="98"
                  y="92"
                  width="58"
                  height="26"
                  rx="13"
                  fill="#EEF1F6"
                />
                <rect
                  x="166"
                  y="92"
                  width="64"
                  height="26"
                  rx="13"
                  stroke="#E5484D"
                  strokeWidth="1.5"
                  strokeDasharray="4 4"
                  fill="#FFF5F5"
                />
              </svg>
            </div>

            <p className="notfound-visual-caption">
              Use the navigation links to return to an active MediSlot page.
            </p>
          </aside>
        </section>
      </main>
    </div>
  );
}
