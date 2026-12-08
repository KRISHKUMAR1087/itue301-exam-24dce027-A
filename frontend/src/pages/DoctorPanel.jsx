import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import {
  ALL_STATUSES,
  DEFAULT_AVAILABLE_DAYS,
  SLOTS,
  STATUS_FLOW,
  WEEK_DAYS,
} from '../utils/constants';
import { formatDateUTC, getInitials, getTodayUTCInput } from '../utils/formatDate';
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

function getStatusWindowInfo(apptDateValue, timeSlot) {
  const [hh, mm] = String(timeSlot || '00:00').split(':').map(Number);
  const start = hh * 60 + mm - 15;
  const end = hh * 60 + mm + 45;
  const fmt = (mins) => {
    const clamped = Math.max(0, Math.min(24 * 60 - 1, mins));
    return `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(2, '0')}`;
  };
  const now = new Date();
  const todayLocal = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const apptDay = new Date(apptDateValue).toISOString().slice(0, 10);
  const nowMins = now.getHours() * 60 + now.getMinutes();
  const allowedNow = apptDay === todayLocal && nowMins >= start && nowMins <= end;
  return {
    label: `${fmt(start)}–${fmt(end)}`,
    allowedNow,
  };
}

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
  const [timeScope, setTimeScope] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  const [doctorProfile, setDoctorProfile] = useState(null);
  const [selectedSlots, setSelectedSlots] = useState(SLOTS);
  const [selectedDays, setSelectedDays] = useState(DEFAULT_AVAILABLE_DAYS);
  const [blockedDates, setBlockedDates] = useState([]);
  const [blockDateInput, setBlockDateInput] = useState(getTodayUTCInput);
  const [togglingAvailability, setTogglingAvailability] = useState(false);
  const [savingSlots, setSavingSlots] = useState(false);
  const [slotsNotice, setSlotsNotice] = useState(null);

  const loadDoctorAppointments = useCallback(async () => {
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
      setAppointments(body.data || []);
      setError('');
    } catch {
      setError('Unable to load clinic appointments. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [token, logout, navigate]);

  const loadDoctorProfile = useCallback(async () => {
    try {
      const res = await api('/auth/me', { token });
      if (res.status === 401) {
        logout();
        navigate('/');
        return;
      }
      if (!res.ok) return;
      const body = await res.json();
      const profileDoc = body.data?.doctorProfile || null;
      setDoctorProfile(profileDoc);
      if (profileDoc && Array.isArray(profileDoc.availableSlots)) {
        setSelectedSlots(profileDoc.availableSlots);
      }
      if (profileDoc && Array.isArray(profileDoc.availableDays)) {
        setSelectedDays(profileDoc.availableDays);
      }
      if (profileDoc && Array.isArray(profileDoc.blockedDates)) {
        setBlockedDates(profileDoc.blockedDates);
      }
    } catch {
      // Keep appointments queue usable even if profile metadata fails to load
    }
  }, [token, logout, navigate]);

  useEffect(() => {
    loadDoctorAppointments();
    loadDoctorProfile();
  }, [loadDoctorAppointments, loadDoctorProfile]);

  const handleToggleSlot = (slot) => {
    setSlotsNotice(null);
    setSelectedSlots((prev) =>
      prev.includes(slot)
        ? prev.filter((item) => item !== slot)
        : SLOTS.filter((item) => item === slot || prev.includes(item))
    );
  };

  const handleRejectAppointment = async (appointment) => {
    setActionError('');
    setUpdatingId(appointment._id);

    try {
      const res = await api(`/appointments/${appointment._id}/reject`, {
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
        setActionError(body.message || 'Unable to reject appointment.');
        if (res.status === 400 || res.status === 404) {
          loadDoctorAppointments();
        }
        return;
      }

      const updated = body.data;
      setAppointments((prev) =>
        prev.map((item) => (item._id === appointment._id ? updated : item))
      );
    } catch {
      setActionError('Network error while rejecting appointment.');
    } finally {
      setUpdatingId('');
    }
  };

  const handleAddBlockedDate = () => {
    if (!blockDateInput) return;
    setSlotsNotice(null);
    setBlockedDates((prev) =>
      prev.includes(blockDateInput) ? prev : [...prev, blockDateInput].sort()
    );
  };

  const handleRemoveBlockedDate = (targetDate) => {
    setSlotsNotice(null);
    setBlockedDates((prev) => prev.filter((d) => d !== targetDate));
  };

  const handleToggleDay = (dayId) => {
    setSlotsNotice(null);
    setSelectedDays((prev) =>
      prev.includes(dayId)
        ? prev.filter((d) => d !== dayId)
        : [0, 1, 2, 3, 4, 5, 6].filter((d) => d === dayId || prev.includes(d))
    );
  };

  const handleToggleAvailability = async () => {
    if (!doctorProfile?._id) return;
    setTogglingAvailability(true);
    setSlotsNotice(null);

    try {
      const res = await api(`/doctors/${doctorProfile._id}`, {
        method: 'PATCH',
        token,
        body: JSON.stringify({ isAvailable: !doctorProfile.isAvailable }),
      });

      if (res.status === 401) {
        logout();
        navigate('/');
        return;
      }

      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSlotsNotice({
          type: 'error',
          text: body.message || 'Unable to update availability.',
        });
        return;
      }

      setDoctorProfile(body.data);
      setSlotsNotice({
        type: 'success',
        text: body.data?.isAvailable
          ? 'You are now marked Available for bookings.'
          : 'You are now marked Unavailable for bookings.',
      });
    } catch {
      setSlotsNotice({
        type: 'error',
        text: 'Network error while updating availability.',
      });
    } finally {
      setTogglingAvailability(false);
    }
  };

  const handleSaveSlots = async () => {
    if (!doctorProfile?._id) return;
    setSavingSlots(true);
    setSlotsNotice(null);

    try {
      const res = await api(`/doctors/${doctorProfile._id}`, {
        method: 'PATCH',
        token,
        body: JSON.stringify({
          availableSlots: selectedSlots,
          availableDays: selectedDays,
          blockedDates,
        }),
      });

      if (res.status === 401) {
        logout();
        navigate('/');
        return;
      }

      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSlotsNotice({
          type: 'error',
          text: body.message || 'Unable to save schedule.',
        });
        return;
      }

      setDoctorProfile(body.data);
      setSelectedSlots(body.data?.availableSlots || selectedSlots);
      setSelectedDays(body.data?.availableDays || selectedDays);
      setBlockedDates(body.data?.blockedDates || blockedDates);
      setSlotsNotice({
        type: 'success',
        text: `Saved ${selectedDays.length} day${selectedDays.length === 1 ? '' : 's'} and ${selectedSlots.length} slot${selectedSlots.length === 1 ? '' : 's'}.`,
      });
    } catch {
      setSlotsNotice({
        type: 'error',
        text: 'Network error while saving schedule.',
      });
    } finally {
      setSavingSlots(false);
    }
  };

  useEffect(() => {
    const handleFocus = () => {
      if (document.visibilityState && document.visibilityState !== 'visible') return;
      loadDoctorAppointments();
    };
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleFocus);
    return () => {
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleFocus);
    };
  }, [loadDoctorAppointments]);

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
        if (res.status === 400 || res.status === 404) {
          loadDoctorAppointments();
        }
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

  const todayUtc = getTodayUTCInput();
  const query = searchQuery.trim().toLowerCase();
  const visibleAppointments = appointments.filter((a) => {
    const apptDay = String(a.date || '').slice(0, 10);
    const matchesScope =
      timeScope === 'All' ||
      (timeScope === 'Today' && apptDay === todayUtc) ||
      (timeScope === 'Upcoming' &&
        apptDay >= todayUtc &&
        a.status !== 'completed' &&
        a.status !== 'cancelled') ||
      (timeScope === 'History' &&
        (apptDay < todayUtc || a.status === 'completed' || a.status === 'cancelled'));

    return (
      matchesScope &&
      (statusFilter === 'All' || a.status === statusFilter) &&
      (doctorFilter === 'All' || a.doctorId?.name === doctorFilter) &&
      (!query ||
        String(a.patientId?.name || '').toLowerCase().includes(query) ||
        String(a.appointmentNo || '').toLowerCase().includes(query) ||
        String(a.doctorId?.name || '').toLowerCase().includes(query))
    );
  });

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
            <div className="doctor-tools-meta">
              <span className="doctor-queue-count">
                {visibleAppointments.length}{' '}
                {visibleAppointments.length === 1 ? 'appointment' : 'appointments'}
              </span>
              <button
                type="button"
                className="btn-secondary doctor-refresh-btn"
                onClick={loadDoctorAppointments}
                disabled={loading}
              >
                Refresh
              </button>
            </div>
          </div>

          <div className="doctor-filters">
            <input
              type="search"
              className="input-control doctor-filter-select"
              aria-label="Search clinic appointments"
              placeholder="Search patient or MS..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />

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

            <select
              className="select-control doctor-filter-select"
              aria-label="Filter appointments by timeframe"
              value={timeScope}
              onChange={(e) => setTimeScope(e.target.value)}
            >
              <option value="All">All dates</option>
              <option value="Today">Today</option>
              <option value="Upcoming">Upcoming</option>
              <option value="History">History</option>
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
                          {(appt.patientId?.phone || appt.patientId?.email) && (
                            <span className="doctor-appt-meta">
                              {[appt.patientId?.phone, appt.patientId?.email]
                                .filter(Boolean)
                                .join(' · ')}
                            </span>
                          )}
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

                      {actionLabel && (() => {
                        const win = getStatusWindowInfo(appt.date, appt.timeSlot);
                        return (
                          <div className="doctor-advance-wrap">
                            <span
                              className="doctor-window-note"
                              title="Status updates allowed 15 min before to 15 min after the slot"
                            >
                              Window {win.label}
                            </span>
                            {appt.status === 'booked' && (
                              <button
                                type="button"
                                className="btn-danger-outline doctor-reject-btn"
                                disabled={updatingId === appt._id}
                                onClick={() => handleRejectAppointment(appt)}
                              >
                                Reject
                              </button>
                            )}
                            <button
                              type="button"
                              className="btn-primary doctor-advance-btn"
                              disabled={updatingId === appt._id || !win.allowedNow}
                              title={
                                win.allowedNow
                                  ? actionLabel
                                  : `Allowed only on appointment day between ${win.label}`
                              }
                              onClick={() => handleAdvanceStatus(appt)}
                            >
                              {updatingId === appt._id ? 'Updating…' : actionLabel}
                            </button>
                          </div>
                        );
                      })()}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <div className="doctor-side-stack">
          {doctorProfile && (
            <section className="card doctor-slots-card" aria-label="Doctor schedule and availability">
              <div className="doctor-tools-header">
                <h2 className="card-title">My clinic schedule</h2>
                <button
                  type="button"
                  className={`doctor-avail-pill ${doctorProfile.isAvailable ? 'open' : 'closed'}`}
                  onClick={handleToggleAvailability}
                  disabled={togglingAvailability}
                >
                  {togglingAvailability
                    ? 'Updating…'
                    : doctorProfile.isAvailable
                      ? 'Available'
                      : 'Unavailable'}
                </button>
              </div>

              <span className="doctor-slots-hint">Working days (Sun off by default)</span>
              <div className="doctor-days-grid" role="group" aria-label="Configure working days">
                {WEEK_DAYS.map((day) => {
                  const active = selectedDays.includes(day.id);
                  return (
                    <button
                      key={day.id}
                      type="button"
                      className={`doctor-slot-toggle ${active ? 'active' : ''}`}
                      onClick={() => handleToggleDay(day.id)}
                    >
                      {day.short}
                    </button>
                  );
                })}
              </div>

              <div className="doctor-tools-header">
                <span className="doctor-slots-hint">Morning slots</span>
                <span className="doctor-queue-count">
                  {selectedSlots.length}/{SLOTS.length} open
                </span>
              </div>
              <div className="doctor-slots-grid" role="group" aria-label="Configure slot timings">
                {SLOTS.map((slot) => {
                  const active = selectedSlots.includes(slot);
                  return (
                    <button
                      key={slot}
                      type="button"
                      className={`doctor-slot-toggle ${active ? 'active' : ''}`}
                      onClick={() => handleToggleSlot(slot)}
                    >
                      {slot}
                    </button>
                  );
                })}
              </div>

              <span className="doctor-slots-hint">Block holiday / unavailable date</span>
              <div className="doctor-block-row">
                <input
                  type="date"
                  className="input-control doctor-block-input"
                  aria-label="Holiday or blocked date"
                  min={getTodayUTCInput()}
                  value={blockDateInput}
                  onChange={(e) => setBlockDateInput(e.target.value)}
                />
                <button
                  type="button"
                  className="btn-secondary doctor-refresh-btn"
                  onClick={handleAddBlockedDate}
                >
                  Block date
                </button>
              </div>
              {blockedDates.length > 0 && (
                <div className="doctor-blocked-list">
                  {blockedDates.map((d) => (
                    <button
                      key={d}
                      type="button"
                      className="doctor-blocked-chip"
                      onClick={() => handleRemoveBlockedDate(d)}
                      title="Click to unblock date"
                    >
                      {formatDateUTC(d)} ×
                    </button>
                  ))}
                </div>
              )}

              {slotsNotice && (
                <p
                  className={`doctor-slots-notice ${slotsNotice.type}`}
                  role={slotsNotice.type === 'error' ? 'alert' : 'status'}
                >
                  {slotsNotice.text}
                </p>
              )}

              <button
                type="button"
                className="btn-primary doctor-save-slots-btn"
                onClick={handleSaveSlots}
                disabled={savingSlots}
              >
                {savingSlots ? 'Saving…' : 'Save schedule'}
              </button>
            </section>
          )}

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
      </div>
    </main>
  );
}
