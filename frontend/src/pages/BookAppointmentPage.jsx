import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { SLOTS, VISIT_TYPES } from '../utils/constants';
import { calculateFee } from '../utils/fee';
import { formatLiveDate, getTodayUTCInput } from '../utils/formatDate';
import './BookAppointmentPage.css';

export default function BookAppointmentPage() {
  const { user, token, role, logout } = useAuth();
  const navigate = useNavigate();

  const [doctors, setDoctors] = useState([]);
  const [doctorsLoading, setDoctorsLoading] = useState(true);
  const [doctorsError, setDoctorsError] = useState('');

  // Controlled booking form state
  const [doctorId, setDoctorId] = useState('');
  const [date, setDate] = useState(getTodayUTCInput);
  const [timeSlot, setTimeSlot] = useState(SLOTS[0]);
  const [visitType, setVisitType] = useState('in-person');

  const [submitting, setSubmitting] = useState(false);
  const [bookingResult, setBookingResult] = useState(null);

  useEffect(() => {
    let active = true;

    async function loadDoctors() {
      try {
        const res = await api('/doctors');
        if (!res.ok) throw new Error();
        const body = await res.json();
        if (active) {
          setDoctors(body.data || []);
        }
      } catch {
        if (active) {
          setDoctorsError('Unable to load doctors list. Please refresh.');
        }
      } finally {
        if (active) {
          setDoctorsLoading(false);
        }
      }
    }

    loadDoctors();
    return () => {
      active = false;
    };
  }, []);

  // CRITICAL: Derived during render from doctor + visitType — NEVER stored in useState/useEffect
  const selectedDoctor = doctors.find((d) => d._id === doctorId);
  const payable = selectedDoctor
    ? calculateFee(selectedDoctor.consultationFee, visitType)
    : 0;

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
        return;
      }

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
        <p className="page-date">{formatLiveDate()}</p>
      </div>

      <div className="book-grid">
        <section className="card">
          <h2 className="card-title">Book an appointment</h2>

          {role === 'doctor' && (
            <p className="doctors-status-msg error" role="note">
              Signed in as a doctor — booking requires a patient account.{' '}
              <Link to="/doctor" style={{ textDecoration: 'underline' }}>
                Go to Doctor panel
              </Link>
            </p>
          )}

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
              <label className="field-label" htmlFor="doctor-select">
                Doctor
              </label>
              <select
                id="doctor-select"
                className="select-control"
                value={doctorId}
                onChange={(e) => setDoctorId(e.target.value)}
                disabled={doctorsLoading}
                required
              >
                <option value="">Select an available doctor</option>
                {doctors.map((doc) => (
                  <option
                    key={doc._id}
                    value={doc._id}
                    disabled={!doc.isAvailable}
                  >
                    {doc.name} — {doc.specialization} (₹{doc.consultationFee})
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
                onChange={(e) => setDate(e.target.value)}
                required
              />
            </div>

            <div className="field-group">
              <span className="field-label">Time slot</span>
              <div className="slot-grid" role="group" aria-label="Time slots">
                {SLOTS.map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    className={`slot-pill ${timeSlot === slot ? 'selected' : ''}`}
                    onClick={() => setTimeSlot(slot)}
                  >
                    {slot}
                  </button>
                ))}
              </div>
            </div>

            <div className="field-group">
              <span className="field-label">Visit type</span>
              <div className="visit-segmented" role="group" aria-label="Visit type">
                {VISIT_TYPES.map((type) => (
                  <button
                    key={type}
                    type="button"
                    className={`visit-segment-btn ${visitType === type ? 'active' : ''}`}
                    onClick={() => setVisitType(type)}
                  >
                    {type === 'in-person' ? 'In-person' : 'Video'}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              className="btn-primary book-submit-btn"
              disabled={submitting || doctorsLoading}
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
              <strong>{selectedDoctor.name}</strong> · {selectedDoctor.specialization} ·{' '}
              {visitType} at {timeSlot}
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
