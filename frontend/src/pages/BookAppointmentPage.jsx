import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import {
  DEFAULT_AVAILABLE_DAYS,
  SLOTS,
  VISIT_TYPES,
  WEEK_DAYS,
} from '../utils/constants';
import { calculateFee } from '../utils/fee';
import { getTodayUTCInput } from '../utils/formatDate';
import './BookAppointmentPage.css';

export default function BookAppointmentPage() {
  const { user, token, logout } = useAuth();
  const navigate = useNavigate();

  const [doctors, setDoctors] = useState([]);
  const [doctorsLoading, setDoctorsLoading] = useState(true);
  const [doctorsError, setDoctorsError] = useState('');

  // Controlled booking form state
  const [doctorSearch, setDoctorSearch] = useState('');
  const [doctorId, setDoctorId] = useState('');
  const [date, setDate] = useState(getTodayUTCInput);
  const [timeSlot, setTimeSlot] = useState(SLOTS[0]);
  const [visitType, setVisitType] = useState('in-person');

  const [bookedSlots, setBookedSlots] = useState([]);
  const [slotsLoading, setSlotsLoading] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [bookingResult, setBookingResult] = useState(null);

  const docQuery = doctorSearch.trim().toLowerCase();
  const filteredDoctors = doctors.filter(
    (doc) =>
      !docQuery ||
      String(doc.name || '').toLowerCase().includes(docQuery) ||
      String(doc.specialization || '').toLowerCase().includes(docQuery)
  );

  // CRITICAL: Derived during render from doctor + visitType — NEVER stored in useState/useEffect.
  // Declared before callbacks/effects that read offeredSlots to avoid a TDZ ReferenceError.
  const selectedDoctor = doctors.find((d) => d._id === doctorId);
  const offeredSlots = useMemo(
    () =>
      selectedDoctor
        ? Array.isArray(selectedDoctor.availableSlots)
          ? selectedDoctor.availableSlots
          : SLOTS
        : SLOTS,
    [selectedDoctor]
  );
  const offeredDays = useMemo(
    () =>
      selectedDoctor
        ? Array.isArray(selectedDoctor.availableDays)
          ? selectedDoctor.availableDays
          : DEFAULT_AVAILABLE_DAYS
        : WEEK_DAYS.map((d) => d.id),
    [selectedDoctor]
  );

  const selectedDayOfWeek = date ? new Date(`${date}T00:00:00.000Z`).getUTCDay() : null;
  const isSelectedDayOpen =
    !selectedDoctor || selectedDayOfWeek === null || offeredDays.includes(selectedDayOfWeek);
  const isDateBlocked =
    Boolean(selectedDoctor) &&
    Boolean(date) &&
    Array.isArray(selectedDoctor.blockedDates) &&
    selectedDoctor.blockedDates.includes(date);
  const selectedDayLabel =
    selectedDayOfWeek !== null
      ? WEEK_DAYS.find((d) => d.id === selectedDayOfWeek)?.label || ''
      : '';

  const payable = selectedDoctor
    ? calculateFee(selectedDoctor.consultationFee, visitType)
    : 0;

  const allSlotsBooked =
    Boolean(doctorId) &&
    offeredSlots.length > 0 &&
    offeredSlots.every((slot) => bookedSlots.includes(slot));

  const refreshDoctors = useCallback(async ({ showSpinner = false } = {}) => {
    if (showSpinner) setDoctorsLoading(true);
    try {
      const res = await api('/doctors');
      if (!res.ok) throw new Error();
      const body = await res.json();
      const list = body.data || [];
      setDoctors(list);
      setDoctorsError('');
      // Clear selected doctor if it was marked unavailable on the server
      setDoctorId((prevId) => {
        if (!prevId) return prevId;
        const match = list.find((d) => d._id === prevId);
        return match && !match.isAvailable ? '' : prevId;
      });
    } catch {
      setDoctorsError('Unable to load doctors list. Please refresh.');
    } finally {
      if (showSpinner) setDoctorsLoading(false);
    }
  }, []);

  const refreshBookedSlots = useCallback(
    async (targetDoctorId = doctorId, targetDate = date) => {
      if (!targetDoctorId || !targetDate) {
        setBookedSlots([]);
        setSlotsLoading(false);
        return;
      }

      setSlotsLoading(true);
      try {
        const res = await api(
          `/appointments/booked-slots?doctorId=${encodeURIComponent(targetDoctorId)}&date=${encodeURIComponent(targetDate)}`,
          { token }
        );
        if (res.status === 401) {
          logout();
          navigate('/');
          return;
        }
        if (!res.ok) return;
        const body = await res.json();
        const taken = body.data || [];
        setBookedSlots(taken);
        // Move selection off a newly booked/unoffered slot, or onto the first slot that reopens
        setTimeSlot((prev) => {
          const allowed = offeredSlots;
          if (prev && allowed.includes(prev) && !taken.includes(prev)) return prev;
          return allowed.find((slot) => !taken.includes(slot)) || '';
        });
      } catch {
        // Keep booking usable; server clash check still protects against double-booking
      } finally {
        setSlotsLoading(false);
      }
    },
    [doctorId, date, offeredSlots, token, logout, navigate]
  );

  // Keep selected timeSlot aligned whenever the selected doctor's offeredSlots list changes
  useEffect(() => {
    setTimeSlot((prev) => {
      if (prev && offeredSlots.includes(prev) && !bookedSlots.includes(prev)) return prev;
      return offeredSlots.find((slot) => !bookedSlots.includes(slot)) || '';
    });
  }, [offeredSlots, bookedSlots]);

  useEffect(() => {
    refreshDoctors({ showSpinner: true });
  }, [refreshDoctors]);

  // Clear previous doctor's slots immediately and fetch fresh booked slots for doctor + date
  useEffect(() => {
    if (!doctorId || !date) {
      setBookedSlots([]);
      setSlotsLoading(false);
      if (!doctorId) setTimeSlot((prev) => prev || SLOTS[0]);
      return;
    }

    setBookedSlots([]);
    refreshBookedSlots(doctorId, date);
  }, [doctorId, date, refreshBookedSlots]);

  // Re-sync doctors & slot availability when returning to the tab (e.g. after cancellation elsewhere)
  useEffect(() => {
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState && document.visibilityState !== 'visible') return;
      refreshDoctors();
      if (doctorId && date) {
        refreshBookedSlots(doctorId, date);
      }
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    return () => {
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [refreshDoctors, refreshBookedSlots, doctorId, date]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setBookingResult(null);

    if (!doctorId) {
      setBookingResult({
        type: 'error',
        text: 'Please select an available doctor first.',
      });
      return;
    }

    if (!date) {
      setBookingResult({
        type: 'error',
        text: 'Please choose a valid appointment date.',
      });
      return;
    }

    if (!isSelectedDayOpen) {
      setBookingResult({
        type: 'error',
        text: `${selectedDoctor?.name || 'Selected doctor'} is not available on ${selectedDayLabel}. Please pick another date.`,
      });
      return;
    }

    if (isDateBlocked) {
      setBookingResult({
        type: 'error',
        text: `${selectedDoctor?.name || 'Selected doctor'} has blocked ${date} (holiday/unavailable). Please choose another date.`,
      });
      return;
    }

    if (!timeSlot || bookedSlots.includes(timeSlot)) {
      setBookingResult({
        type: 'error',
        text: 'Please select an available time slot.',
      });
      return;
    }

    setSubmitting(true);
    try {
      // Send only booking fields — never send fee from the client
      const res = await api('/appointments', {
        method: 'POST',
        token,
        body: JSON.stringify({ doctorId, date, timeSlot, visitType }),
      });

      if (res.status === 401) {
        logout();
        navigate('/');
        return;
      }

      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBookingResult({
          type: 'error',
          text: body.message || 'Could not complete booking.',
        });
        if (res.status === 409 || res.status === 400) {
          refreshBookedSlots(doctorId, date);
          refreshDoctors();
        }
        return;
      }

      const nextTaken = bookedSlots.includes(timeSlot)
        ? bookedSlots
        : [...bookedSlots, timeSlot];
      setBookedSlots(nextTaken);
      setTimeSlot(offeredSlots.find((slot) => !nextTaken.includes(slot)) || '');

      setBookingResult({
        type: 'success',
        text: `Booked! Appointment No: ${body.data?.appointmentNo}`,
      });
    } catch {
      setBookingResult({
        type: 'error',
        text: 'Network error while booking appointment. Please try again.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main>
      <div className="page-header">
        <h1 className="page-greeting">Good morning, {user?.name || 'Patient'}</h1>
      </div>

      <div className="book-grid">
        <section className="card">
          <h2 className="card-title">Book an appointment</h2>

          {doctorsLoading && (
            <p className="doctors-status-msg">Loading doctors…</p>
          )}
          {doctorsError && (
            <p className="doctors-status-msg error" role="alert">
              {doctorsError}
            </p>
          )}

          <form onSubmit={handleSubmit}>
            <div className="field-group">
              <label className="field-label" htmlFor="doctor-search">
                Search doctor (name or specialization)
              </label>
              <input
                id="doctor-search"
                type="search"
                className="input-control"
                placeholder="e.g. Cardiologist or Aarav"
                value={doctorSearch}
                onChange={(e) => setDoctorSearch(e.target.value)}
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="doctor-select">
                Doctor
              </label>
              <select
                id="doctor-select"
                className="select-control"
                value={doctorId}
                onChange={(e) => {
                  setDoctorId(e.target.value);
                  setBookingResult(null);
                }}
                disabled={doctorsLoading}
                required
              >
                <option value="">Select an available doctor</option>
                {filteredDoctors.map((doc) => (
                  <option
                    key={doc._id}
                    value={doc._id}
                    disabled={!doc.isAvailable}
                  >
                    {doc.name} — {doc.specialization} ({doc.experience ?? 5} yrs, ₹{doc.consultationFee})
                    {!doc.isAvailable ? ' [Unavailable]' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="appointment-date">
                Date
              </label>
              <input
                id="appointment-date"
                type="date"
                className="input-control"
                min={getTodayUTCInput()}
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  setBookingResult(null);
                }}
                required
              />
              {selectedDoctor && (
                <p className="slot-helper-note">
                  Available days:{' '}
                  {offeredDays.length === 0
                    ? 'None'
                    : WEEK_DAYS.filter((d) => offeredDays.includes(d.id))
                        .map((d) => d.short)
                        .join(', ')}
                </p>
              )}
              {!isSelectedDayOpen && (
                <p className="doctors-status-msg error" role="alert">
                  {selectedDoctor.name} does not consult on {selectedDayLabel}. Choose another date.
                </p>
              )}
              {isSelectedDayOpen && isDateBlocked && (
                <p className="doctors-status-msg error" role="alert">
                  {selectedDoctor.name} has marked {date} as unavailable (holiday). Choose another date.
                </p>
              )}
            </div>

            <div className="field-group">
              <span className="field-label">Time slot</span>
              {!isSelectedDayOpen || isDateBlocked ? (
                <p className="slot-helper-note">
                  No slots are open on {isDateBlocked ? date : selectedDayLabel} for this doctor.
                </p>
              ) : offeredSlots.length === 0 ? (
                <p className="slot-helper-note">
                  This doctor currently has no open slot timings configured.
                </p>
              ) : (
                <div className="slot-grid" role="group" aria-label="Time slots">
                  {offeredSlots.map((slot) => {
                    const isBooked = Boolean(doctorId) && bookedSlots.includes(slot);
                    return (
                      <button
                        key={slot}
                        type="button"
                        disabled={isBooked || slotsLoading}
                        className={`slot-pill ${
                          isBooked ? 'booked' : timeSlot === slot ? 'selected' : ''
                        }`}
                        onClick={() => {
                          setTimeSlot(slot);
                          setBookingResult(null);
                        }}
                      >
                        <span>{slot}</span>
                        {isBooked && <span className="slot-booked-tag">Booked</span>}
                      </button>
                    );
                  })}
                </div>
              )}
              {allSlotsBooked && (
                <p className="slot-helper-note">
                  All slots are booked for this doctor on {date}. Choose another date or doctor.
                </p>
              )}
            </div>

            <div className="field-group">
              <span className="field-label">Visit type</span>
              <div className="visit-segmented" role="group" aria-label="Visit type">
                {VISIT_TYPES.map((type) => (
                  <button
                    key={type}
                    type="button"
                    className={`visit-segment-btn ${visitType === type ? 'active' : ''}`}
                    onClick={() => {
                      setVisitType(type);
                      setBookingResult(null);
                    }}
                  >
                    {type === 'in-person' ? 'In-person' : 'Video'}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              className="btn-primary book-submit-btn"
              disabled={
                submitting ||
                doctorsLoading ||
                slotsLoading ||
                !isSelectedDayOpen ||
                isDateBlocked ||
                !timeSlot ||
                (Boolean(doctorId) && bookedSlots.includes(timeSlot))
              }
            >
              {submitting ? 'Booking…' : 'Confirm appointment'}
            </button>
          </form>
        </section>

        <aside className="card fee-card" aria-live="polite">
          <h2 className="fee-card-title">Payable fee</h2>
          <p className="fee-amount">₹{payable}</p>
          <p className="fee-note">Video visits get 20% off</p>

          {selectedDoctor && (
            <p className="fee-summary-line">
              <strong>{selectedDoctor.name}</strong> · {selectedDoctor.specialization} (
              {selectedDoctor.experience ?? 5} yrs exp.) · {visitType}{' '}
              {timeSlot ? `at ${timeSlot}` : '(no free slot selected)'}
            </p>
          )}

          {bookingResult && (
            <div
              className={`booking-result ${bookingResult.type}`}
              role={bookingResult.type === 'error' ? 'alert' : 'status'}
            >
              {bookingResult.text}
            </div>
          )}
        </aside>
      </div>
    </main>
  );
}
