import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { calculateFee } from '../utils/fee';
import { formatDateUTC, getInitials } from '../utils/formatDate';
import './ProfilePage.css';

export default function ProfilePage() {
  const { user, token, role, updateUser, logout } = useAuth();
  const navigate = useNavigate();

  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toggling, setToggling] = useState(false);

  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordNotice, setPasswordNotice] = useState(null);

  const [editingDoctorMeta, setEditingDoctorMeta] = useState(false);
  const [editSpecialization, setEditSpecialization] = useState('');
  const [editExperience, setEditExperience] = useState('5');
  const [editConsultationFee, setEditConsultationFee] = useState('500');
  const [savingDoctorMeta, setSavingDoctorMeta] = useState(false);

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
          setEditName(body.data?.name || '');
          setEditPhone(body.data?.phone || '');
          setEditSpecialization(body.data?.doctorProfile?.specialization || '');
          setEditExperience(String(body.data?.doctorProfile?.experience ?? 5));
          setEditConsultationFee(String(body.data?.doctorProfile?.consultationFee ?? 500));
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

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileNotice(null);

    try {
      const res = await api('/auth/me', {
        method: 'PATCH',
        token,
        body: JSON.stringify({ name: editName, phone: editPhone }),
      });

      if (res.status === 401) {
        logout();
        navigate('/');
        return;
      }

      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg =
          Array.isArray(body.errors) && body.errors.length > 0
            ? body.errors.join(' · ')
            : body.message;
        setProfileNotice({
          type: 'error',
          text: msg || 'Could not update your details.',
        });
        return;
      }

      setProfile(body.data);
      updateUser({
        id: body.data.id,
        name: body.data.name,
        email: body.data.email,
        phone: body.data.phone,
        role: body.data.role,
      });
      setEditing(false);
      setProfileNotice({
        type: 'success',
        text: 'Profile details updated.',
      });
    } catch {
      setProfileNotice({
        type: 'error',
        text: 'Network error while updating your details.',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setSavingPassword(true);
    setPasswordNotice(null);

    try {
      const res = await api('/auth/password', {
        method: 'PATCH',
        token,
        body: JSON.stringify({ currentPassword, newPassword }),
      });

      if (res.status === 401) {
        logout();
        navigate('/');
        return;
      }

      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPasswordNotice({
          type: 'error',
          text: body.message || 'Could not update password.',
        });
        return;
      }

      setCurrentPassword('');
      setNewPassword('');
      setPasswordNotice({
        type: 'success',
        text: body.message || 'Password updated successfully.',
      });
    } catch {
      setPasswordNotice({
        type: 'error',
        text: 'Network error while updating password.',
      });
    } finally {
      setSavingPassword(false);
    }
  };

  const handleSaveDoctorMeta = async (e) => {
    e.preventDefault();
    const doctorId = profile?.doctorProfile?._id;
    if (!doctorId) return;

    setSavingDoctorMeta(true);
    setError('');
    try {
      const res = await api(`/doctors/${doctorId}`, {
        method: 'PATCH',
        token,
        body: JSON.stringify({
          specialization: editSpecialization,
          experience: Number(editExperience),
          consultationFee: Number(editConsultationFee),
        }),
      });

      if (res.status === 401) {
        logout();
        navigate('/');
        return;
      }

      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body.message || 'Could not update doctor details.');
        return;
      }

      setProfile((prev) => ({
        ...prev,
        doctorProfile: body.data,
      }));
      setEditingDoctorMeta(false);
    } catch {
      setError('Network error while updating doctor details.');
    } finally {
      setSavingDoctorMeta(false);
    }
  };

  const displayName = profile?.name || user?.name || 'User';
  const doctorInfo = profile?.doctorProfile;

  return (
    <main>
      <div className="page-header">
        <h1 className="page-greeting">Good morning, {displayName}</h1>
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

            {profileNotice && (
              <p
                className={`profile-status-msg ${profileNotice.type === 'error' ? 'error' : ''}`}
                role={profileNotice.type === 'error' ? 'alert' : 'status'}
              >
                {profileNotice.text}
              </p>
            )}

            {!editing ? (
              <div className="profile-actions">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    setEditName(displayName);
                    setEditPhone(profile?.phone || user?.phone || '');
                    setProfileNotice(null);
                    setEditing(true);
                  }}
                >
                  Edit details
                </button>
              </div>
            ) : (
              <form className="profile-edit-form" onSubmit={handleSaveProfile}>
                <div className="field-group">
                  <label className="field-label" htmlFor="profile-edit-name">
                    Full name
                  </label>
                  <input
                    id="profile-edit-name"
                    type="text"
                    className="input-control"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    required
                  />
                </div>
                <div className="field-group">
                  <label className="field-label" htmlFor="profile-edit-phone">
                    Phone number (10 digits)
                  </label>
                  <input
                    id="profile-edit-phone"
                    type="tel"
                    className="input-control"
                    placeholder="9876543210"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                  />
                </div>
                <div className="profile-actions">
                  <button type="submit" className="btn-primary" disabled={savingProfile}>
                    {savingProfile ? 'Saving…' : 'Save changes'}
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => setEditing(false)}
                    disabled={savingProfile}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
            <hr className="profile-divider" />

            <h3 className="card-title">Security</h3>
            <form className="profile-edit-form" onSubmit={handleChangePassword}>
              <div className="field-group">
                <label className="field-label" htmlFor="profile-curr-pw">
                  Current password
                </label>
                <input
                  id="profile-curr-pw"
                  type="password"
                  className="input-control"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  required
                />
              </div>
              <div className="field-group">
                <label className="field-label" htmlFor="profile-new-pw">
                  New password (min 6 characters)
                </label>
                <input
                  id="profile-new-pw"
                  type="password"
                  className="input-control"
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
              </div>
              {passwordNotice && (
                <p
                  className={`profile-status-msg ${passwordNotice.type === 'error' ? 'error' : ''}`}
                  role={passwordNotice.type === 'error' ? 'alert' : 'status'}
                >
                  {passwordNotice.text}
                </p>
              )}
              <div className="profile-actions">
                <button type="submit" className="btn-secondary" disabled={savingPassword}>
                  {savingPassword ? 'Updating…' : 'Update password'}
                </button>
              </div>
            </form>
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
                      <span className="profile-label">Experience</span>
                      <strong>{doctorInfo.experience ?? 5} years</strong>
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
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => {
                        setEditSpecialization(doctorInfo.specialization || '');
                        setEditExperience(String(doctorInfo.experience ?? 5));
                        setEditConsultationFee(String(doctorInfo.consultationFee ?? 500));
                        setEditingDoctorMeta((prev) => !prev);
                      }}
                    >
                      {editingDoctorMeta ? 'Close edit' : 'Edit clinical details'}
                    </button>
                  </div>

                  {editingDoctorMeta && (
                    <form className="profile-edit-form" onSubmit={handleSaveDoctorMeta}>
                      <div className="field-group">
                        <label className="field-label" htmlFor="doctor-edit-spec">
                          Specialization
                        </label>
                        <input
                          id="doctor-edit-spec"
                          type="text"
                          className="input-control"
                          value={editSpecialization}
                          onChange={(e) => setEditSpecialization(e.target.value)}
                          required
                        />
                      </div>
                      <div className="field-group">
                        <label className="field-label" htmlFor="doctor-edit-exp">
                          Experience (years)
                        </label>
                        <input
                          id="doctor-edit-exp"
                          type="number"
                          min={0}
                          max={60}
                          className="input-control"
                          value={editExperience}
                          onChange={(e) => setEditExperience(e.target.value)}
                          required
                        />
                      </div>
                      <div className="field-group">
                        <label className="field-label" htmlFor="doctor-edit-fee">
                          Consultation fee (₹100 – ₹5000)
                        </label>
                        <input
                          id="doctor-edit-fee"
                          type="number"
                          min={100}
                          max={5000}
                          className="input-control"
                          value={editConsultationFee}
                          onChange={(e) => setEditConsultationFee(e.target.value)}
                          required
                        />
                      </div>
                      <button
                        type="submit"
                        className="btn-primary"
                        disabled={savingDoctorMeta}
                      >
                        {savingDoctorMeta ? 'Saving…' : 'Save clinical details'}
                      </button>
                    </form>
                  )}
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
