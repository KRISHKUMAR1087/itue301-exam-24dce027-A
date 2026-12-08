import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { calculateFee } from '../utils/fee';
import { formatDateUTC, formatLiveDate, getInitials } from '../utils/formatDate';
import './ProfilePage.css';

export default function ProfilePage() {
  const { user, token, role, logout } = useAuth();
  const navigate = useNavigate();

  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toggling, setToggling] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadProfile() {
      try {
        const res = await api('/auth/me', { token });
        if (res.status === 401) {
          logout();
          navigate('/');
          return;
        }
        if (!res.ok) {
          throw new Error('Failed to load profile');
        }
        const body = await res.json();
        if (active) {
          setProfile(body.data);
        }
      } catch {
        if (active) {
          setError('Unable to load your profile right now.');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadProfile();
    return () => {
      active = false;
    };
  }, [token, logout, navigate]);

  const handleToggleAvailability = async () => {
    const doctorId = profile?.doctorProfile?._id;
    if (!doctorId) return;

    setToggling(true);
    setError('');
    try {
      const res = await api(`/doctors/${doctorId}`, {
        method: 'PATCH',
        token,
      });

      if (res.status === 401) {
        logout();
        navigate('/');
        return;
      }

      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body.message || 'Could not update availability.');
        return;
      }

      setProfile((prev) => ({
        ...prev,
        doctorProfile: body.data,
      }));
    } catch {
      setError('Network error while updating availability.');
    } finally {
      setToggling(false);
    }
  };

  const displayName = profile?.name || user?.name || 'User';
  const doctorInfo = profile?.doctorProfile;

  return (
    <main>
      <div className="page-header">
        <h1 className="page-greeting">Good morning, {displayName}</h1>
        <p className="page-date">{formatLiveDate()}</p>
      </div>

      {loading ? (
        <div className="card">
          <p className="profile-status-msg">Loading profile…</p>
        </div>
      ) : (
        <div className="profile-grid">
          <section className="card">
            <div className="profile-identity">
              <span className="avatar profile-avatar-lg" aria-hidden="true">
                {getInitials(displayName)}
              </span>
              <div>
                <h2 className="profile-name">{displayName}</h2>
                <span className="profile-role-pill">{profile?.role || role}</span>
              </div>
            </div>

            <hr className="profile-divider" />

            {error && (
              <p className="profile-status-msg error" role="alert">
                {error}
              </p>
            )}

            <div className="profile-details-grid">
              <div className="profile-field">
                <span className="profile-label">Full name</span>
                <span className="profile-value">{displayName}</span>
              </div>
              <div className="profile-field">
                <span className="profile-label">Email address</span>
                <span className="profile-value">{profile?.email || user?.email || '—'}</span>
              </div>
              <div className="profile-field">
                <span className="profile-label">Phone number</span>
                <span className="profile-value">{profile?.phone || user?.phone || 'Not provided'}</span>
              </div>
              <div className="profile-field">
                <span className="profile-label">Member since</span>
                <span className="profile-value">
                  {profile?.createdAt ? formatDateUTC(profile.createdAt) : '—'}
                </span>
              </div>
            </div>
          </section>

          {role === 'doctor' ? (
            <aside className="card profile-side-card">
              <h2 className="card-title">Doctor profile</h2>
              {doctorInfo ? (
                <>
                  <div className="profile-doctor-meta">
                    <div className="profile-meta-row">
                      <span className="profile-label">Specialization</span>
                      <strong>{doctorInfo.specialization}</strong>
                    </div>
                    <div className="profile-meta-row">
                      <span className="profile-label">In-person fee</span>
                      <strong>₹{doctorInfo.consultationFee}</strong>
                    </div>
                    <div className="profile-meta-row">
                      <span className="profile-label">Video visit fee</span>
                      <strong>₹{calculateFee(doctorInfo.consultationFee, 'video')}</strong>
                    </div>
                    <div className="profile-meta-row">
                      <span className="profile-label">Clinic status</span>
                      <span
                        className={`availability-pill ${
                          doctorInfo.isAvailable ? 'available' : 'unavailable'
                        }`}
                      >
                        {doctorInfo.isAvailable ? 'Available' : 'Unavailable'}
                      </span>
                    </div>
                  </div>

                  <div className="profile-actions">
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={handleToggleAvailability}
                      disabled={toggling}
                    >
                      {toggling
                        ? 'Updating…'
                        : doctorInfo.isAvailable
                          ? 'Mark unavailable'
                          : 'Mark available'}
                    </button>
                    <Link to="/doctor" className="btn-secondary">
                      Open Doctor panel
                    </Link>
                  </div>
                </>
              ) : (
                <>
                  <p className="profile-side-note">
                    Signed in to the Doctor portal. Manage patient consultation
                    stages from your Doctor panel.
                  </p>
                  <div className="profile-actions">
                    <Link to="/doctor" className="btn-primary">
                      Open Doctor panel
                    </Link>
                  </div>
                </>
              )}
            </aside>
          ) : (
            <aside className="card profile-side-card">
              <h2 className="card-title">Patient portal</h2>
              <p className="profile-side-note">
                Book in-person or video consultations and track your upcoming clinic
                visits from one place.
              </p>
              <div className="profile-actions">
                <Link to="/book" className="btn-primary">
                  Book appointment
                </Link>
                <Link to="/my-appointments" className="btn-secondary">
                  My appointments
                </Link>
              </div>
            </aside>
          )}
        </div>
      )}
    </main>
  );
}
