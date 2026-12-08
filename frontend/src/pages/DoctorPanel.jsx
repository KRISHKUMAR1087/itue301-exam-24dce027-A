import { useAuth } from '../context/AuthContext';
import { STATUS_FLOW } from '../utils/constants';
import { formatLiveDate } from '../utils/formatDate';
import './DoctorPanel.css';

const STAGE_DESCRIPTIONS = {
  booked: 'Scheduled by patient; awaiting clinic arrival',
  'checked-in': 'Patient arrived at front desk or video lobby',
  'in-consultation': 'Doctor consultation currently underway',
  completed: 'Visit finished; no further transitions allowed',
};

export default function DoctorPanel() {
  const { user } = useAuth();

  return (
    <main>
      <div className="page-header">
        <h1 className="page-greeting">Good morning, {user?.name || 'Doctor'}</h1>
        <p className="page-date">{formatLiveDate()}</p>
      </div>

      <div className="doctor-panel-grid">
        <section className="card">
          <h2 className="card-title">Doctor tools</h2>
          <div className="doctor-placeholder">
            Status updates will appear here.
          </div>

          <ul className="doctor-stage-list">
            {STATUS_FLOW.map((stage, index) => (
              <li key={stage} className="doctor-stage-item">
                <span className="doctor-stage-name">
                  {index + 1}. {stage}
                </span>
                <span className="doctor-stage-desc">
                  {STAGE_DESCRIPTIONS[stage]}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <aside className="card doctor-notes-card">
          <h2 className="card-title">Consultation guidelines</h2>
          <ul className="doctor-notes-list">
            <li>
              Appointment transitions move strictly forward one stage at a time.
            </li>
            <li>
              Toggling doctor availability immediately invalidates the{' '}
              <code>doctors:all</code> cache entry.
            </li>
            <li>
              Video consultations are billed at 80% of standard consultation fee.
            </li>
            <li>
              This panel is lazy-loaded via <code>React.lazy</code> so patients never
              download doctor-only code.
            </li>
          </ul>
        </aside>
      </div>
    </main>
  );
}
