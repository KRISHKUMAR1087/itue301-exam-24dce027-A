import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { ALL_STATUSES, STATUS_FLOW } from '../utils/constants';
import { formatDateUTC, getInitials } from '../utils/formatDate';
import './DoctorPanel.css';

const STATUS_COLORS = {
  booked: { bg: '#DCEBFF', text: '#1D5FD1' },
  'checked-in': { bg: '#D5F3EF', text: '#0F766E' },
  'in-consultation': { bg: '#FFE8D2', text: '#C2570C' },
  completed: { bg: '#DDF5DF', text: '#1B7F2E' },
  cancelled: { bg: '#E8EAF0', text: '#6B7280' },
};

const NEXT_ACTION_LABELS = {
  booked: 'Check in',
  'checked-in': 'Start consultation',
  'in-consultation': 'Complete visit',
};

const CLINICAL_CHECKLIST = [
  {
    title: 'Pre-session readiness',
    detail: 'Confirm clinic availability status in Profile before the 09:00 morning window opens.',
  },
  {
    title: 'In-person consultation',
    detail: 'Verify patient check-in confirmation at reception before calling into the room.',
  },
  {
    title: 'Video teleconsultation',
    detail: 'Check audio/video quality and confirm patient identity; 20% telehealth discount applies automatically.',
  },
  {
    title: 'Sequential updates',
    detail: 'Advance each visit forward one stage at a time from booked through completed.',
  },
];

export default function DoctorPanel() {
  const { user, token, logout } = useAuth();
  const navigate = useNavigate();

  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [updatingId, setUpdatingId] = useState('');

  const [statusFilter, setStatusFilter] = useState('All');
  const [doctorFilter, setDoctorFilter] = useState('All');

  useEffect(() => {
    let active = true;

    async function loadDoctorAppointments() {
      try {
        const res = await api('/appointments/doctor', { token });
        if (res.status === 401) {
          logout();
          navigate('/');
          return;
        }
        if (!res.ok) {
          throw new Error('Request failed');
        }
        const body = await res.json();
        if (active) {
          setAppointments(body.data || []);
        }
      } catch {
        if (active) {
          setError('Unable to load clinic appointments. Please try again.');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadDoctorAppointments();
    return () => {
      active = false;
    };
  }, [token, logout, navigate]);

  const handleAdvanceStatus = async (appointment) => {
    const currentIdx = STATUS_FLOW.indexOf(appointment.status);
    if (currentIdx === -1 || currentIdx >= STATUS_FLOW.length - 1) return;

    const nextStatus = STATUS_FLOW[currentIdx + 1];
    setActionError('');
    setUpdatingId(appointment._id);

    try {
      const res = await api(`/appointments/${appointment._id}/status`, {
        method: 'PATCH',
        token,
        body: JSON.stringify({ status: nextStatus }),
      });

      if (res.status === 401) {
        logout();
        navigate('/');
        return;
      }

      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setActionError(body.message || 'Unable to update appointment status.');
        return;
      }

      const updated = body.data;
      setAppointments((prev) =>
        prev.map((item) => (item._id === appointment._id ? updated : item))
      );
    } catch {
      setActionError('Network error while updating appointment status.');
    } finally {
      setUpdatingId('');
    }
  };

  // Client-side filters combined without extra API requests
  const doctorNames = Array.from(
    new Set(appointments.map((a) => a.doctorId?.name).filter(Boolean))
  );

  const visibleAppointments = appointments.filter(
    (a) =>
      (statusFilter === 'All' || a.status === statusFilter) &&
      (doctorFilter === 'All' || a.doctorId?.name === doctorFilter)
  );

  // Live summary counts derived during render
  const bookedCount = appointments.filter((a) => a.status === 'booked').length;
  const activeCount = appointments.filter(
    (a) => a.status === 'checked-in' || a.status === 'in-consultation'
  ).length;
  const completedCount = appointments.filter((a) => a.status === 'completed').length;

  return (
    <main>
      <div className="page-header">
        <h1 className="page-greeting">Good morning, {user?.name || 'Doctor'}</h1>
      </div>

      <div className="doctor-panel-grid">
        <section className="card">
          <div className="doctor-tools-header">
            <h2 className="card-title">Doctor tools</h2>
            <span className="doctor-queue-count">
              {visibleAppointments.length}{' '}
              {visibleAppointments.length === 1 ? 'appointment' : 'appointments'}
            </span>
          </div>

          <div className="doctor-filters">
            <select
              className="select-control doctor-filter-select"
              aria-label="Filter appointments by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="All">All statuses</option>
              {ALL_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>

            <select
              className="select-control doctor-filter-select"
              aria-label="Filter appointments by doctor"
              value={doctorFilter}
              onChange={(e) => setDoctorFilter(e.target.value)}
            >
              <option value="All">All clinic doctors</option>
              {doctorNames.map((docName) => (
                <option key={docName} value={docName}>
                  {docName}
                </option>
              ))}
            </select>
          </div>

          {actionError && (
            <p className="doctor-error-msg" role="alert">
              {actionError}
            </p>
          )}

          {loading && (
            <div className="doctor-placeholder">Loading clinic appointments…</div>
          )}

          {!loading && error && (
            <p className="doctor-error-msg" role="alert">
              {error}
            </p>
          )}

          {!loading && !error && visibleAppointments.length === 0 && (
            <div className="doctor-placeholder">
              No appointments scheduled yet. Status updates will appear here.
            </div>
          )}

          {!loading && !error && visibleAppointments.length > 0 && (
            <div className="doctor-queue-list">
              {visibleAppointments.map((appt) => {
                const pillStyle = STATUS_COLORS[appt.status] || STATUS_COLORS.cancelled;
                const actionLabel = NEXT_ACTION_LABELS[appt.status];
                const patientName = appt.patientId?.name || 'Patient';

                return (
                  <article key={appt._id} className="doctor-appt-row">
                    <div className="doctor-appt-top">
                      <div className="doctor-patient-info">
                        <span className="avatar" aria-hidden="true">
                          {getInitials(patientName)}
                        </span>
                        <div className="doctor-patient-text">
                          <span className="doctor-patient-name">{patientName}</span>
                          <span className="doctor-appt-meta">
                            {appt.appointmentNo} · {appt.doctorId?.name || 'Doctor'}
                          </span>
                        </div>
                      </div>

                      <span
                        className="status-pill"
                        style={{ backgroundColor: pillStyle.bg, color: pillStyle.text }}
                      >
                        {appt.status}
                      </span>
                    </div>

                    <div className="doctor-appt-bottom">
                      <div className="doctor-appt-schedule">
                        <span>{formatDateUTC(appt.date)}</span>
                        <span>·</span>
                        <span>{appt.timeSlot}</span>
                        <span>·</span>
                        <span className="doctor-visit-label">{appt.visitType}</span>
                        {appt.visitType === 'video' && (
                          <span className="video-tag">VIDEO</span>
                        )}
                        <span>·</span>
                        <strong>₹{appt.fee}</strong>
                      </div>

                      {actionLabel && (
                        <button
                          type="button"
                          className="btn-primary doctor-advance-btn"
                          disabled={updatingId === appt._id}
                          onClick={() => handleAdvanceStatus(appt)}
                        >
                          {updatingId === appt._id ? 'Updating…' : actionLabel}
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <aside className="card doctor-notes-card">
          <h2 className="card-title">Clinic overview</h2>

          <div className="doctor-metrics-grid">
            <div className="doctor-metric-tile">
              <span className="doctor-metric-value">{bookedCount}</span>
              <span className="doctor-metric-label">Waiting</span>
            </div>
            <div className="doctor-metric-tile">
              <span className="doctor-metric-value">{activeCount}</span>
              <span className="doctor-metric-label">In progress</span>
            </div>
            <div className="doctor-metric-tile">
              <span className="doctor-metric-value">{completedCount}</span>
              <span className="doctor-metric-label">Completed</span>
            </div>
          </div>

          <h3 className="doctor-guidelines-heading">Consultation guidelines</h3>
          <ul className="doctor-notes-list">
            {CLINICAL_CHECKLIST.map((item) => (
              <li key={item.title}>
                <strong>{item.title}:</strong> {item.detail}
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </main>
  );
}
