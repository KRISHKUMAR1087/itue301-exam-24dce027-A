import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import AppointmentCard from '../components/AppointmentCard';
import { ALL_STATUSES, VISIT_TYPES } from '../utils/constants';
import { formatLiveDate } from '../utils/formatDate';
import './MyAppointmentsPage.css';

export default function MyAppointmentsPage() {
  const { user, token, role, logout } = useAuth();
  const navigate = useNavigate();

  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isForbidden, setIsForbidden] = useState(false);
  const [actionError, setActionError] = useState('');

  const [statusFilter, setStatusFilter] = useState('All');
  const [typeFilter, setTypeFilter] = useState('All');

  useEffect(() => {
    let active = true;

    async function fetchMyAppointments() {
      try {
        const res = await api('/appointments/my', { token });
        if (res.status === 401) {
          logout();
          navigate('/');
          return;
        }
        if (res.status === 403) {
          if (active) {
            setIsForbidden(true);
            setError(
              'Patient appointments are only available to patient accounts. Switch to Doctor panel or sign in as a patient.'
            );
          }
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
          setError('Unable to load your appointments. Please try again.');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    fetchMyAppointments();
    return () => {
      active = false;
    };
  }, [token, logout, navigate]);

  // Client-side filter — combines status and visit type without any extra API request
  const visible = appointments.filter(
    (a) =>
      (statusFilter === 'All' || a.status === statusFilter) &&
      (typeFilter === 'All' || a.visitType === typeFilter)
  );

  // Cancels an appointment and replaces only that entry in state from the server response
  const handleCancel = async (appointmentNo) => {
    setActionError('');
    const target = appointments.find((a) => a.appointmentNo === appointmentNo);
    if (!target) return;

    try {
      const res = await api(`/appointments/${target._id}/cancel`, {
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
        setActionError(body.message || 'Unable to cancel appointment.');
        return;
      }

      const updated = body.data;
      setAppointments((prev) =>
        prev.map((a) => (a.appointmentNo === appointmentNo ? updated : a))
      );
    } catch {
      setActionError('Network error while cancelling appointment.');
    }
  };

  return (
    <main>
      <div className="page-header">
        <h1 className="page-greeting">Good morning, {user?.name || 'Patient'}</h1>
        <p className="page-date">{formatLiveDate()}</p>
      </div>

      <section className="filter-bar" aria-label="Filter appointments">
        <div className="filter-controls">
          <select
            className="select-control filter-select"
            aria-label="Filter by status"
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
            className="select-control filter-select"
            aria-label="Filter by visit type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
          >
            <option value="All">All visit types</option>
            {VISIT_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </div>

        <span className="filter-count">
          {visible.length} {visible.length === 1 ? 'appointment' : 'appointments'}
        </span>
      </section>

      {actionError && (
        <p className="appointments-error" role="alert">
          {actionError}
        </p>
      )}

      {loading && (
        <div className="card">
          <p className="appointments-loading">Loading your appointments…</p>
        </div>
      )}

      {!loading && error && (
        <div className="card">
          <p className="appointments-error" role="alert">
            {error}
          </p>
          {isForbidden && role === 'doctor' && (
            <Link to="/doctor" className="btn-primary">
              Go to Doctor panel
            </Link>
          )}
        </div>
      )}

      {!loading && !error && visible.length === 0 && (
        <div className="card appointments-empty">
          <p>No appointments match your current filter.</p>
        </div>
      )}

      {!loading && !error && visible.length > 0 && (
        <div className="appointments-grid">
          {visible.map((appt) => (
            <AppointmentCard
              key={appt._id || appt.appointmentNo}
              appointmentNo={appt.appointmentNo}
              doctorName={appt.doctorId?.name}
              date={appt.date}
              timeSlot={appt.timeSlot}
              visitType={appt.visitType}
              status={appt.status}
              fee={appt.fee}
              onCancel={handleCancel}
            />
          ))}
        </div>
      )}
    </main>
  );
}
