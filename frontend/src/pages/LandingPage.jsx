import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { SLOTS, STATUS_FLOW, VISIT_TYPES } from '../utils/constants';
import { calculateFee } from '../utils/fee';
import { getInitials } from '../utils/formatDate';
import './LandingPage.css';

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Pick specialist & morning slot',
    description:
      'Browse live clinic doctor availability and reserve any 30-minute window between 09:00 and 12:30.',
  },
  {
    step: '02',
    title: 'Preview payable fee live',
    description:
      'Switch between in-person and video visits to see your exact consultation fee upfront — video visits get 20% off.',
  },
  {
    step: '03',
    title: 'Track visit progress',
    description:
      'Receive an instant appointment number (MS…) and follow status updates from booked through completed.',
  },
];

export default function LandingPage() {
  const { user, token, role } = useAuth();

  const [doctors, setDoctors] = useState([]);
  const [doctorsLoading, setDoctorsLoading] = useState(true);
  const [doctorsOffline, setDoctorsOffline] = useState(false);

  // Interactive fee & slot preview state (fee itself is always derived during render)
  const [previewDoctorId, setPreviewDoctorId] = useState('');
  const [previewSlot, setPreviewSlot] = useState(SLOTS[0]);
  const [previewVisitType, setPreviewVisitType] = useState('in-person');

  useEffect(() => {
    let active = true;

    async function fetchDoctors() {
      try {
        const res = await api('/doctors');
        if (!res.ok) throw new Error('Request failed');
        const body = await res.json();
        const list = Array.isArray(body.data) ? body.data : [];
        if (active) {
          setDoctors(list);
          const firstAvailable = list.find((d) => d.isAvailable) || list[0];
          if (firstAvailable) {
            setPreviewDoctorId(firstAvailable._id);
          }
        }
      } catch {
        if (active) {
          setDoctorsOffline(true);
        }
      } finally {
        if (active) {
          setDoctorsLoading(false);
        }
      }
    }

    fetchDoctors();
    return () => {
      active = false;
    };
  }, []);

  const availableDoctors = doctors.filter((d) => d.isAvailable);
  const previewDoctor =
    doctors.find((d) => d._id === previewDoctorId) || availableDoctors[0] || doctors[0] || null;
  const previewBaseFee = previewDoctor ? previewDoctor.consultationFee : 500;
  const previewFee = calculateFee(previewBaseFee, previewVisitType);

  const primaryHref = token ? (role === 'doctor' ? '/doctor' : '/book') : '/?mode=signup';
  const primaryLabel = token
    ? role === 'doctor'
      ? 'Open Doctor panel'
      : 'Book an appointment'
    : 'Get started as patient';

  const secondaryHref = token ? (role === 'doctor' ? '/profile' : '/my-appointments') : '/';
  const secondaryLabel = token
    ? role === 'doctor'
      ? 'Manage profile'
      : 'My appointments'
    : 'Sign in';

  return (
    <div className="landing-page">
      {!token && (
        <header className="navbar landing-navbar">
          <Link to="/home" className="navbar-brand" aria-label="MediSlot home">
            <span className="brand-mark" aria-hidden="true">
              <span className="brand-dot" />
            </span>
            <span className="brand-name">MediSlot</span>
          </Link>

          <nav className="navbar-links landing-nav-links" aria-label="Landing sections">
            <a href="#specialists" className="nav-pill">
              Specialists
            </a>
            <a href="#visit-options" className="nav-pill">
              Visit options
            </a>
            <a href="#how-it-works" className="nav-pill">
              How it works
            </a>
          </nav>

          <div className="navbar-right">
            <Link to="/" className="btn-secondary navbar-logout">
              Sign in
            </Link>
            <Link to="/?mode=signup" className="btn-primary landing-nav-cta">
              Book visit
            </Link>
          </div>
        </header>
      )}

      <main className="landing-main">
        {token && (
          <div className="page-header landing-top-bar">
            <p className="landing-welcome-note">
              Welcome back, {user?.name || (role === 'doctor' ? 'Doctor' : 'Patient')}
            </p>
          </div>
        )}

        <section className="landing-hero-grid" aria-label="MediSlot overview">
          <div className="card landing-hero-card">
            <span className="landing-eyebrow">
              <span className="landing-eyebrow-dot" aria-hidden="true" />
              Same-day clinic scheduling · 09:00 – 12:30
            </span>

            <h1 className="landing-hero-title">
              Clinic appointments without the waiting-room guesswork.
            </h1>

            <p className="landing-hero-lead">
              MediSlot connects patients and clinic doctors through clear 30-minute morning
              slots, instant fee calculation, and live visit status tracking from booking to
              consultation.
            </p>

            <div className="landing-hero-actions">
              <Link to={primaryHref} className="btn-primary">
                {primaryLabel}
              </Link>
              <Link to={secondaryHref} className="btn-secondary">
                {secondaryLabel}
              </Link>
            </div>

            <div className="landing-highlights" aria-label="Key clinic highlights">
              <div className="landing-stat-chip">
                <span className="landing-stat-value">{SLOTS.length} morning slots</span>
                <span className="landing-stat-label">09:00 to 12:30 daily</span>
              </div>
              <div className="landing-stat-chip">
                <span className="landing-stat-value">20% off video</span>
                <span className="landing-stat-label">Automatic telehealth pricing</span>
              </div>
              <div className="landing-stat-chip">
                <span className="landing-stat-value">{STATUS_FLOW.length}-step tracking</span>
                <span className="landing-stat-label">Booked to completed</span>
              </div>
            </div>
          </div>

          <aside className="card landing-preview-card" aria-label="Interactive fee and slot preview">
            <div className="landing-preview-head">
              <div>
                <span className="landing-preview-kicker">Transparent fee estimator</span>
                <h2 className="landing-preview-title">
                  {previewDoctor ? previewDoctor.name : 'Clinic Consultation'}
                </h2>
                <p className="landing-preview-sub">
                  {previewDoctor
                    ? previewDoctor.specialization
                    : 'Clinic consultation rate'}
                </p>
              </div>
              <span className="landing-preview-badge">
                {previewVisitType === 'video' ? '20% OFF' : 'IN CLINIC'}
              </span>
            </div>

            <div className="landing-preview-fee-box">
              <span className="landing-preview-fee-label">Estimated payable fee</span>
              <p className="landing-preview-fee">₹{previewFee}</p>
            </div>

            <div className="landing-preview-controls">
              <span className="landing-preview-control-label">Visit type</span>
              <div className="landing-preview-toggle" role="group" aria-label="Preview visit type">
                {VISIT_TYPES.map((type) => (
                  <button
                    key={type}
                    type="button"
                    className={`landing-preview-toggle-btn ${
                      previewVisitType === type ? 'active' : ''
                    }`}
                    onClick={() => setPreviewVisitType(type)}
                  >
                    {type === 'in-person' ? 'In-person' : 'Video (-20%)'}
                  </button>
                ))}
              </div>
            </div>

            <div className="landing-preview-controls">
              <span className="landing-preview-control-label">Morning slot preview</span>
              <div className="landing-preview-slots" role="group" aria-label="Preview time slots">
                {SLOTS.map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    className={`landing-slot-chip ${previewSlot === slot ? 'selected' : ''}`}
                    onClick={() => setPreviewSlot(slot)}
                  >
                    {slot}
                  </button>
                ))}
              </div>
            </div>

            <Link to={token ? (role === 'doctor' ? '/doctor' : '/book') : '/'} className="btn-primary landing-preview-cta">
              {token && role === 'doctor'
                ? 'Go to Doctor panel'
                : `Continue with ${previewSlot} (${previewVisitType})`}
            </Link>
          </aside>
        </section>

        <section id="visit-options" className="landing-section">
          <div className="landing-section-head">
            <div>
              <h2 className="landing-section-title">Two ways to consult</h2>
              <p className="landing-section-sub">
                Choose the visit format that fits your day — server-verified pricing keeps totals
                consistent.
              </p>
            </div>
          </div>

          <div className="landing-options-grid">
            <article className="card landing-option-card">
              <div className="landing-option-top">
                <span className="landing-option-pill">In-person</span>
                <span className="landing-option-rate">Standard fee</span>
              </div>
              <h3 className="landing-option-title">Clinic Examination</h3>
              <p className="landing-option-desc">
                Visit the doctor directly at the clinic for physical checkups, diagnostics, and
                in-room care during your reserved 30-minute morning slot.
              </p>
            </article>

            <article className="card landing-option-card">
              <div className="landing-option-top">
                <span className="video-tag">VIDEO</span>
                <span className="landing-option-rate">20% discount applied</span>
              </div>
              <h3 className="landing-option-title">Video Teleconsultation</h3>
              <p className="landing-option-desc">
                Connect remotely for follow-ups, prescription reviews, or quick consultations with
                an automatic 20% discount on the specialist&apos;s consultation fee.
              </p>
            </article>
          </div>
        </section>

        <section id="specialists" className="landing-section">
          <div className="landing-section-head">
            <div>
              <h2 className="landing-section-title">Clinic specialists</h2>
              <p className="landing-section-sub">
                Live specialist roster and real-time clinic availability.
              </p>
            </div>
            <Link to={token ? (role === 'doctor' ? '/doctor' : '/book') : '/'} className="btn-secondary">
              {token && role === 'doctor' ? 'Open Doctor panel' : 'Reserve a slot'}
            </Link>
          </div>

          {doctorsLoading && (
            <div className="card landing-status-card">
              <p className="landing-status-text">Loading clinic specialists…</p>
            </div>
          )}

          {!doctorsLoading && doctorsOffline && (
            <div className="card landing-status-card">
              <p className="landing-status-text">
                Clinic specialist availability is temporarily unavailable. Please refresh in a
                moment or sign in to continue.
              </p>
            </div>
          )}

          {!doctorsLoading && !doctorsOffline && doctors.length === 0 && (
            <div className="card landing-status-card">
              <p className="landing-status-text">
                No clinic doctors are currently listed. Please check back shortly.
              </p>
            </div>
          )}

          {!doctorsLoading && !doctorsOffline && doctors.length > 0 && (
            <div className="landing-doctors-grid">
              {doctors.map((doc) => (
                <article key={doc._id} className="card landing-doctor-card">
                  <div className="landing-doctor-top">
                    <div className="landing-doctor-identity">
                      <span className="avatar" aria-hidden="true">
                        {getInitials(doc.name)}
                      </span>
                      <div>
                        <h3 className="landing-doctor-name">{doc.name}</h3>
                        <p className="landing-doctor-spec">{doc.specialization}</p>
                      </div>
                    </div>
                    <span
                      className={`availability-pill ${
                        doc.isAvailable ? 'available' : 'unavailable'
                      }`}
                    >
                      {doc.isAvailable ? 'Available' : 'Unavailable'}
                    </span>
                  </div>

                  <hr className="landing-divider" />

                  <div className="landing-doctor-fees">
                    <div className="landing-fee-col">
                      <span className="landing-fee-caption">In-person</span>
                      <span className="landing-fee-val">₹{doc.consultationFee}</span>
                    </div>
                    <div className="landing-fee-col">
                      <span className="landing-fee-caption">Video (20% off)</span>
                      <span className="landing-fee-val">
                        ₹{calculateFee(doc.consultationFee, 'video')}
                      </span>
                    </div>
                  </div>

                  <div className="landing-doctor-footer">
                    <button
                      type="button"
                      className="btn-secondary landing-preview-select-btn"
                      onClick={() => setPreviewDoctorId(doc._id)}
                    >
                      Preview fee
                    </button>
                    {doc.isAvailable ? (
                      <Link
                        to={token ? (role === 'doctor' ? '/doctor' : '/book') : '/'}
                        className="btn-primary landing-book-btn"
                      >
                        {token && role === 'doctor' ? 'Doctor portal' : 'Book slot'}
                      </Link>
                    ) : (
                      <span className="landing-unavailable-note">Next window closed</span>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <section id="how-it-works" className="landing-section">
          <div className="landing-section-head">
            <div>
              <h2 className="landing-section-title">How MediSlot works</h2>
              <p className="landing-section-sub">
                Designed around predictable clinic queues and zero double-booked slots.
              </p>
            </div>
          </div>

          <div className="landing-steps-grid">
            {WORKFLOW_STEPS.map((item) => (
              <article key={item.step} className="card landing-step-card">
                <span className="landing-step-num">{item.step}</span>
                <h3 className="landing-step-title">{item.title}</h3>
                <p className="landing-step-desc">{item.description}</p>
              </article>
            ))}
          </div>
        </section>

        {!token && (
          <section className="landing-section" aria-label="Portal access">
            <div className="landing-portals-grid">
              <div className="card landing-portal-card">
                <h2 className="card-title">For Patients</h2>
                <p className="landing-portal-desc">
                  Create a patient account in seconds, check open slots, book in-person or video
                  visits, and filter or cancel upcoming appointments.
                </p>
                <div className="landing-portal-actions">
                  <Link to="/?mode=signup" className="btn-primary">
                    Create patient account
                  </Link>
                  <Link to="/" className="btn-secondary">
                    Patient sign in
                  </Link>
                </div>
              </div>

              <div className="card landing-portal-card landing-portal-doctor">
                <h2 className="card-title">For Clinic Doctors</h2>
                <p className="landing-portal-desc">
                  Access the dedicated Doctor Portal to manage consultation workflow stages and
                  toggle your live clinic availability.
                </p>
                <div className="landing-portal-actions">
                  <Link to="/?role=doctor" className="btn-primary">
                    Doctor portal sign in
                  </Link>
                </div>
              </div>
            </div>
          </section>
        )}
      </main>

      <footer className="landing-footer">
        <div className="landing-footer-brand">
          <span className="brand-mark" aria-hidden="true">
            <span className="brand-dot" />
          </span>
          <span className="landing-footer-copy">
            MediSlot · Clinic Appointment Booking System
          </span>
        </div>

        <div className="landing-footer-links">
          <Link to="/home">Home</Link>
          {token ? (
            <>
              {role === 'doctor' ? (
                <Link to="/doctor">Doctor panel</Link>
              ) : (
                <>
                  <Link to="/book">Book</Link>
                  <Link to="/my-appointments">My appointments</Link>
                </>
              )}
              <Link to="/profile">Profile</Link>
            </>
          ) : (
            <>
              <Link to="/">Sign in</Link>
              <Link to="/?mode=signup">Sign up</Link>
              <Link to="/?role=doctor">Doctor portal</Link>
            </>
          )}
        </div>
      </footer>
    </div>
  );
}
