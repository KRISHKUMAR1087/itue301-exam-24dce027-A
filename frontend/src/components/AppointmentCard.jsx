import { formatDateUTC, getInitials } from '../utils/formatDate';
import './AppointmentCard.css';

// Presentational component only: status color-map lives inside the component, zero API calls.
const STATUS_COLORS = {
  booked: { bg: '#DCEBFF', text: '#1D5FD1' },
  'checked-in': { bg: '#D5F3EF', text: '#0F766E' },
  'in-consultation': { bg: '#FFE8D2', text: '#C2570C' },
  completed: { bg: '#DDF5DF', text: '#1B7F2E' },
  cancelled: { bg: '#E8EAF0', text: '#6B7280' },
};

export default function AppointmentCard({
  appointmentNo,
  doctorName,
  date,
  timeSlot,
  visitType,
  status,
  fee,
  onCancel,
  onReschedule,
}) {
  const pillStyle = STATUS_COLORS[status] || STATUS_COLORS.cancelled;

  return (
    <article className="card appointment-card">
      <div className="appt-row-top">
        <div className="appt-doctor-info">
          <span className="avatar" aria-hidden="true">
            {getInitials(doctorName)}
          </span>
          <div className="appt-doctor-text">
            <span className="appt-doctor-name">{doctorName || 'Doctor'}</span>
            <span className="appt-no">{appointmentNo}</span>
          </div>
        </div>
        <span
          className="status-pill"
          style={{ backgroundColor: pillStyle.bg, color: pillStyle.text }}
        >
          {status}
        </span>
      </div>

      <hr className="appt-divider" />

      <div className="appt-row-schedule">
        <div className="appt-meta-item">
          <span className="appt-meta-caption">Date</span>
          <span className="appt-meta-value">{formatDateUTC(date)}</span>
        </div>
        <div className="appt-meta-item">
          <span className="appt-meta-caption">Time slot</span>
          <span className="appt-meta-value">{timeSlot}</span>
        </div>
      </div>

      <hr className="appt-divider" />

      <div className="appt-row-bottom">
        <div className="appt-type-group">
          <span className="appt-visit-type">{visitType}</span>
          {visitType === 'video' && <span className="video-tag">VIDEO</span>}
        </div>

        <div className="appt-actions">
          <span className="appt-fee">₹{fee}</span>
          {status === 'booked' && onReschedule && (
            <button
              type="button"
              className="btn-secondary appt-reschedule-btn"
              onClick={() => onReschedule(appointmentNo)}
            >
              Reschedule
            </button>
          )}
          {status === 'booked' && (
            <button
              type="button"
              className="btn-danger-outline"
              onClick={() => onCancel(appointmentNo)}
            >
              Cancel
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
