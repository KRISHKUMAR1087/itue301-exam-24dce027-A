import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getInitials } from '../utils/formatDate';
import './NavBar.css';

export default function NavBar() {
  const { user, role, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  return (
    <header className="navbar">
      <Link
        to={role === 'doctor' ? '/doctor' : '/book'}
        className="navbar-brand"
        aria-label="MediSlot dashboard"
      >
        <span className="brand-mark" aria-hidden="true">
          <span className="brand-dot" />
        </span>
        <span className="brand-name">MediSlot</span>
      </Link>

      {/* Strict portal separation: doctors only see Doctor Portal links; patients only see Patient Portal links */}
      <nav className="navbar-links" aria-label="Main navigation">
        {role === 'doctor' ? (
          <>
            <NavLink
              to="/doctor"
              className={({ isActive }) => (isActive ? 'nav-pill active' : 'nav-pill')}
            >
              Doctor panel
            </NavLink>
            <NavLink
              to="/profile"
              className={({ isActive }) => (isActive ? 'nav-pill active' : 'nav-pill')}
            >
              Profile
            </NavLink>
          </>
        ) : (
          <>
            <NavLink
              to="/book"
              className={({ isActive }) => (isActive ? 'nav-pill active' : 'nav-pill')}
            >
              Book
            </NavLink>
            <NavLink
              to="/my-appointments"
              className={({ isActive }) => (isActive ? 'nav-pill active' : 'nav-pill')}
            >
              My appointments
            </NavLink>
            <NavLink
              to="/profile"
              className={({ isActive }) => (isActive ? 'nav-pill active' : 'nav-pill')}
            >
              Profile
            </NavLink>
          </>
        )}
      </nav>

      <div className="navbar-right">
        <span className="avatar" title={user?.name || 'User'}>
          {getInitials(user?.name)}
        </span>
        <button
          type="button"
          className="btn-secondary navbar-logout"
          onClick={handleLogout}
        >
          Logout
        </button>
      </div>
    </header>
  );
}
