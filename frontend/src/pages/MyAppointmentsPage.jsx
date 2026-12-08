import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import AppointmentCard from '../components/AppointmentCard';
import { ALL_STATUSES, SLOTS, VISIT_TYPES } from '../utils/constants';
import { getTodayUTCInput } from '../utils/formatDate';
import './MyAppointmentsPage.css';

export default function MyAppointmentsPage() {
  const { user, token, logout } = useAuth();
  const navigate = useNavigate();

  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionError, setActionError] = useState('');

  const [statusFilter, setStatusFilter] = useState('All');
  const [typeFilter, setTypeFilter] = useState('All');
  const [timeScope, setTimeScope] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  const [rescheduleTarget, setRescheduleTarget] = useState(null);
  const [rescheduleDate, setRescheduleDate] = useState(getTodayUTCInput);
  const [rescheduleSlot, setRescheduleSlot] = useState(SLOTS[0]);
  const [rescheduling, setRescheduling] = useState(false);

  const fetchMyAppointments = useCallback(async () => {
    try {
      const res = await api('/appointments/my', { token });
      if (res.status === 401) {
        logout();
        navigate('/');
        return;
      }
      if (!res.ok) {
        throw new Error('Request failed');
      }
      const body = await res.json();
      setAppointments(body.data || []);
      setError(null);
    } catch {
      setError('Unable to load your appointments. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [token, logout, navigate]);

  useEffect(() => {
    fetchMyAppointments();
  }, [fetchMyAppointments]);

  useEffect(() => {
    const handleFocus = () => {
      if (document.visibilityState && document.visibilityState !== 'visible') return;
      fetchMyAppointments();
    };
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleFocus);
    return () => {
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleFocus);
    };
  }, [fetchMyAppointments]);

  // Client-side filter — combines status, visit type, date scope, and search without any extra API request
  const todayUtc = getTodayUTCInput();
  const query = searchQuery.trim().toLowerCase();
  const visible = appointments.filter((a) => {
    const apptDate = String(a.date || '').slice(0, 10);
    const matchesScope =
      timeScope === 'All' ||
      (timeScope === 'Upcoming' && apptDate >= todayUtc && a.status !== 'completed' && a.status !== 'cancelled') ||
      (timeScope === 'Past' && (apptDate < todayUtc || a.status === 'completed' || a.status === 'cancelled'));

    return (
      matchesScope &&
      (statusFilter === 'All' || a.status === statusFilter) &&
      (typeFilter === 'All' || a.visitType === typeFilter) &&
      (!query ||
        String(a.appointmentNo || '').toLowerCase().includes(query) ||
        String(a.doctorId?.name || '').toLowerCase().includes(query))
    );
  });

  const openReschedule = (appointmentNo) => {
    const target = appointments.find((a) => a.appointmentNo === appointmentNo);
    if (!target) return;
    setActionError('');
    setRescheduleTarget(target);
    setRescheduleDate(String(target.date || '').slice(0, 10) || getTodayUTCInput());
    setRescheduleSlot(target.timeSlot || SLOTS[0]);
  };

  const handleRescheduleSubmit = async (e) => {
    e.preventDefault();
    if (!rescheduleTarget) return;
    setActionError('');
    setRescheduling(true);

    try {
      const res = await api(`/appointments/${rescheduleTarget._id}/reschedule`, {
        method: 'PATCH',
        token,
        body: JSON.stringify({ date: rescheduleDate, timeSlot: rescheduleSlot }),
      });

      if (res.status === 401) {
        logout();
        navigate('/');
        return;
      }

      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setActionError(body.message || 'Unable to reschedule appointment.');
        if (res.status === 400 || res.status === 404) {
          fetchMyAppointments();
        }
        return;
      }

      const updated = body.data;
      setAppointments((prev) =>
        prev.map((a) => (a._id === updated._id ? updated : a))
      );
      setRescheduleTarget(null);
    } catch {
      setActionError('Network error while rescheduling appointment.');
    } finally {
      setRescheduling(false);
    }
  };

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
        if (res.status === 400 || res.status === 404) {
          fetchMyAppointments();
        }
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
      </div>

      <section className="filter-bar" aria-label="Filter appointments">
        <div className="filter-controls">
          <input
            type="search"
            className="input-control filter-select"
            aria-label="Search appointments"
            placeholder="Search MS... or doctor"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />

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

          <select
            className="select-control filter-select"
            aria-label="Filter by timeframe"
            value={timeScope}
            onChange={(e) => setTimeScope(e.target.value)}
          >
            <option value="All">All dates</option>
            <option value="Upcoming">Upcoming</option>
            <option value="Past">Past &amp; closed</option>
          </select>
        </div>

        <span className="filter-count">
          {visible.length} {visible.length === 1 ? 'appointment' : 'appointments'}
        </span>
      </section>

      {rescheduleTarget && (
        <section className="card reschedule-card" aria-label="Reschedule appointment">
          <h2 className="card-title">
            Reschedule {rescheduleTarget.appointmentNo} ({rescheduleTarget.doctorId?.name || 'Doctor'})
          </h2>
          <form className="filter-controls" onSubmit={handleRescheduleSubmit}>
            <input
              type="date"
              className="input-control filter-select"
              aria-label="New appointment date"
              min={getTodayUTCInput()}
              value={rescheduleDate}
              onChange={(e) => setRescheduleDate(e.target.value)}
              required
            />
            <select
              className="select-control filter-select"
              aria-label="New time slot"
              value={rescheduleSlot}
              onChange={(e) => setRescheduleSlot(e.target.value)}
            >
              {SLOTS.map((slot) => (
                <option key={slot} value={slot}>
                  {slot}
                </option>
              ))}
            </select>
            <button type="submit" className="btn-primary" disabled={rescheduling}>
              {rescheduling ? 'Saving…' : 'Save new slot'}
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setRescheduleTarget(null)}
              disabled={rescheduling}
            >
              Close
            </button>
          </form>
        </section>
      )}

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
              onReschedule={openReschedule}
            />
          ))}
        </div>
      )}
    </main>
  );
}
