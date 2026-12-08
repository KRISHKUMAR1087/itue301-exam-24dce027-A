# MediSlot: Design Document and Task-wise Instructions
ITUE301 · Set B · Clinic Appointment Booking System

> Read the full paper first. Build in this order: **Task 4 (DB) → Task 3 (API) → Task 5 (cache/events) → Task 1 (UI) → Task 2 (API wiring + evidence)**. The frontend depends on the backend, so the paper's task numbers are not the best build order.

---

## 0. Global Setup

### 0.1 Repository
- Public repo named exactly: `itue301-exam-[roll-number]-[batch]` (e.g. `itue301-exam-24it045-A`)
- Commit `.env.example`, never `.env`. Add `.env` and `node_modules` to `.gitignore`.
- Submit via Google Form: repo link + **final commit SHA** + PDF report (name as per your set).

### 0.2 Folder structure

```
itue301-exam-24it045-A/
├── README.md                 # run steps, tables, RMM, scaling analysis
├── DESIGN.md                 # this file
├── backend/
│   ├── server.js
│   ├── app.js                # express app (no listen) – easier to test
│   ├── package.json          # "start": "node server.js"
│   ├── .env.example
│   ├── config/db.js
│   ├── models/               # User.js  Doctor.js  Appointment.js
│   ├── routes/               # auth.js  doctors.js  appointments.js
│   ├── controllers/          # authController.js doctorController.js appointmentController.js
│   ├── middleware/           # requestLogger.js authGuard.js authorize.js
│   │                         # validateAppointment.js notFound.js errorHandler.js
│   ├── events/appointmentEvents.js
│   ├── listeners/reminderListener.js
│   ├── utils/                # cache.js  fee.js  constants.js  generateAppointmentNo.js
│   └── seed/seed.js
└── frontend/
    ├── package.json
    ├── .env                  # VITE_API_URL=http://localhost:5000/api/v1
    └── src/
        ├── main.jsx  App.jsx
        ├── context/AuthContext.jsx
        ├── api/client.js     # fetch wrapper adding Bearer token
        ├── components/       # AppointmentCard.jsx NavBar.jsx ProtectedRoute.jsx
        ├── pages/            # LoginPage BookAppointmentPage MyAppointmentsPage DoctorPanel
        └── utils/            # fee.js  formatDate.js  constants.js
```

### 0.3 Environment
`backend/.env.example`
```
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/medislot
JWT_SECRET=change_me
```
`frontend/.env`
```
VITE_API_URL=http://localhost:5000/api/v1
```

### 0.4 Shared constants (define once, mirror on frontend)
```js
SLOTS = ['09:00','09:30','10:00','10:30','11:00','11:30','12:00','12:30']
VISIT_TYPES = ['in-person','video']
STATUS_FLOW = ['booked','checked-in','in-consultation','completed']  // + 'cancelled'
fee(consultationFee, visitType) = visitType === 'video' ? Math.round(consultationFee * 0.8) : consultationFee
```

### 0.5 Architecture overview

```
React (Vite) ──fetch + Bearer JWT──▶ Express /api/v1
                                       │ requestLogger (global)
                                       │ authGuard → authorize(role) → validateAppointment
                                       ▼
                                   Controllers ──▶ Mongoose ──▶ MongoDB
                                       │  ├─ node-cache (doctors:all, TTL 60s)
                                       │  └─ appointmentEvents.emit('appointment-booked')
                                       ▼                         ▼
                                  201 response           reminderListener (2s async)
```

---

## TASK 4: MongoDB + Mongoose Schemas and Business Rules (build first)

### Schemas (all with `{ timestamps: true }`)

**User**
| Field | Rules |
|---|---|
| name | required, trim |
| email | required, unique, lowercase, match email regex |
| password | required, `select: false`, store bcrypt hash |
| phone | `match: /^\d{10}$/` |
| role | enum patient/doctor/admin, default `patient` |

**Doctor**
| Field | Rules |
|---|---|
| name | required |
| specialization | required |
| consultationFee | required, min 100, max 5000 |
| isAvailable | Boolean, default true |

**Appointment**
| Field | Rules |
|---|---|
| appointmentNo | required, unique |
| patientId | ObjectId ref `User`, required |
| doctorId | ObjectId ref `Doctor`, required |
| date | Date, required (stored at midnight UTC) |
| timeSlot | enum of 8 slots, required |
| visitType | enum, default `in-person` |
| fee | Number, min 0 |
| status | enum booked/checked-in/in-consultation/completed/cancelled, default `booked` |

Model names must give the collections `users`, `doctors`, `appointments` (use `mongoose.model('User'|'Doctor'|'Appointment', ...)`).

### Indexes
```js
appointmentSchema.index({ doctorId: 1, date: 1, timeSlot: 1 });
appointmentSchema.index({ patientId: 1, date: -1 });
```

### Seed (`seed/seed.js`)
- At least 3 doctors, **one with `isAvailable: false`**, e.g. ₹500, ₹800, ₹1200.
- One user with `role: 'doctor'` (bcrypt-hashed password) for testing the Doctor Panel. Register endpoint can never create it.

### Booking logic: `POST /api/v1/appointments`
Order matters:
1. `validateAppointment` middleware (400, no DB call yet)
2. Find doctor → 400 if missing or `!isAvailable`
3. Normalize date: `new Date(date + 'T00:00:00.000Z')`
4. Clash check → **409**
   ```js
   Appointment.findOne({ doctorId, date, timeSlot, status: { $ne: 'cancelled' } })
   ```
5. `fee = fee(doctor.consultationFee, visitType)`; **ignore `req.body.fee`**
6. `appointmentNo = 'MS' + Date.now() + random 3–4 digits`
7. `patientId = req.user.id` (never from body)
8. Save → emit event (Task 5) → **201**

### Other rules
- **Cancel**: owner only (403 otherwise), allowed only if status is `booked` (else 400). A cancelled slot can be rebooked because the clash check excludes `cancelled`.
- **Status**: forward by exactly one step. Compute `next = STATUS_FLOW[idx+1]`; if the body sends a `status` and it is not `next`, return 400. Cancelled or completed appointments cannot move (400).
- **My appointments**: `find({ patientId: req.user.id }).sort({ date: -1 }).populate('doctorId','name specialization')`

### Error mapping (in `errorHandler.js`)
| Error | Response |
|---|---|
| `err.name === 'ValidationError'` | 400 `{success:false, message:'Validation failed', errors:[...messages]}` |
| `err.code === 11000` | 409 `{success:false, message:'email already exists'}` (use `Object.keys(err.keyValue)`) |
| `err.name === 'CastError'` | 400 `Invalid id` |
| anything else | 500 `Internal server error` (no stack trace) |

### Acceptance checklist
- [ ] Three schemas with all validators, timestamps on all
- [ ] Both compound indexes (verify in Compass → Indexes)
- [ ] Seed runs; one unavailable doctor
- [ ] 400 / 409 / fee / appointmentNo / 201 all verified in Postman
- [ ] Rebook after cancel works
- [ ] Backward and skipped status moves return 400
- [ ] Screenshot of at least one mapped DB error (e.g. duplicate email → 409) in the report

---

## TASK 3: Express REST API, Middleware, JWT (build second)

### Endpoints
| Method | Path | Middleware chain | Success |
|---|---|---|---|
| POST | `/auth/register` | none | 201 (role forced to `patient`) |
| POST | `/auth/login` | none | 200 `{token, user:{id,name,role}}` |
| GET | `/doctors` | none | 200 (cached, Task 5) |
| PATCH | `/doctors/:id` | `authGuard, authorize('doctor')` | 200 (toggle `isAvailable`) |
| POST | `/appointments` | `authGuard, authorize('patient'), validateAppointment` | 201 |
| GET | `/appointments/my` | `authGuard, authorize('patient')` | 200 |
| PATCH | `/appointments/:id/cancel` | `authGuard` (owner check in controller) | 200 |
| PATCH | `/appointments/:id/status` | `authGuard, authorize('doctor')` | 200 |

All under `/api/v1/`. That is 8 endpoints, which meets the minimum.

### Middleware (each in its own file)

```js
// requestLogger.js
module.exports = (req, res, next) => {
  const start = Date.now();
  res.on('finish', () =>
    console.log(`[${req.method}] [${req.originalUrl}] [${res.statusCode}] [${Date.now()-start}ms]`));
  next();
};

// authGuard.js
const header = req.headers.authorization;
if (!header?.startsWith('Bearer ')) return 401;
try { const p = jwt.verify(token, process.env.JWT_SECRET);
      req.user = { id: p.id, role: p.role }; next(); }
catch { return 401 }   // invalid or expired

// authorize.js
module.exports = (...roles) => (req,res,next) =>
  roles.includes(req.user.role) ? next() : res.status(403).json({success:false,message:'Forbidden'});
```

`validateAppointment`: `mongoose.isValidObjectId(doctorId)`, date parses and is not before today (compare with today at UTC midnight), `SLOTS.includes(timeSlot)`, `VISIT_TYPES.includes(visitType)` → else 400 before any DB call.

**Registration order in `app.js`:**
```
express.json() → requestLogger → routes → notFound (404) → errorHandler
```
`requestLogger` must be first (after body parser) so it covers every request including 404s.

### Auth details
- `register`: ignore `req.body.role`; bcrypt hash (`bcrypt.hash(pw, 10)`); never return password.
- `login`: `User.findOne({email}).select('+password')` (needed because `select:false`); `bcrypt.compare`; sign `{ id, role }` with `expiresIn: '1h'`. Use the same message for wrong email or password.
- Response format everywhere: `{ success: true|false, message?, data? }`.

### README: Richardson Maturity Model (write this)
> **Level 2.** The API uses resource-oriented URLs (`/doctors`, `/appointments`) and proper HTTP verbs with meaningful status codes (201, 400, 401, 403, 404, 409). It does not reach Level 3 because responses carry no hypermedia links (HATEOAS) telling the client what actions are possible next.

### Acceptance checklist
- [ ] All 8 endpoints tested in Postman (export the collection into the repo)
- [ ] 401 for missing, bad and expired token; 403 for wrong role and non-owner cancel
- [ ] Console shows `[GET] [/api/v1/doctors] [200] [12ms]` style lines
- [ ] Unknown route → JSON 404; thrown error → JSON 500 with no stack
- [ ] Password hash never appears in any response (check register response too)
- [ ] RMM level written in README

---

## TASK 5: Caching, Events, Scaling Analysis

### (a) node-cache
```js
// utils/cache.js
const NodeCache = require('node-cache');
module.exports = new NodeCache({ stdTTL: 60 });
```
```js
// GET /doctors
const cached = cache.get('doctors:all');
if (cached) { res.set('X-Cache','HIT'); return res.json({success:true,data:cached}); }
const doctors = await Doctor.find().lean();
cache.set('doctors:all', doctors);
res.set('X-Cache','MISS'); res.json({success:true,data:doctors});
```
`PATCH /doctors/:id`: update `isAvailable`, then `cache.del('doctors:all')`. The next GET must show `MISS` with updated data.

### (b) Evidence table (README)
Record in Postman: restart server or wait 60s → first call is MISS, then repeat for HIT.

| Run | MISS (ms) | HIT (ms) |
|---|---|---|
| 1 | | |
| 2 | | |
| 3 | | |
| **Average** | | |

One-sentence interpretation, e.g. "HIT responses skip the MongoDB round trip, so they were roughly N× faster than MISS."
Take care to record MISS times with a genuinely cold cache each time (call PATCH first, or wait 60s).

### (c) EventEmitter
```js
// events/appointmentEvents.js
const EventEmitter = require('events');
class AppointmentEvents extends EventEmitter {}
module.exports = new AppointmentEvents();   // single shared instance
```
```js
// listeners/reminderListener.js
const events = require('../events/appointmentEvents');
const delay = ms => new Promise(r => setTimeout(r, ms));
events.on('appointment-booked', async ({ appointmentNo, doctorName, date, timeSlot }) => {
  try {
    console.log(`[REMINDER] start ${appointmentNo} at ${new Date().toISOString()}`);
    await delay(2000);
    console.log(`[REMINDER] done ${appointmentNo} at ${new Date().toISOString()}`);
  } catch (e) { console.error('[REMINDER] failed', e.message); }
});
```
- `server.js`: `require('./listeners/reminderListener')` once at startup.
- In the controller: `events.emit('appointment-booked', {...})` **then** `res.status(201).json(...)`. Do not `await` the listener.
- Add `events.on('error', ...)` as a safety net so an unhandled `error` event cannot crash the process.

**Evidence:** paste or screenshot terminal output in this order:
```
[REMINDER] start MS17... at ...
[POST] [/api/v1/appointments] [201] [48ms]
[REMINDER] done MS17... at ...      ← ~2s later
```
The requestLogger line must appear before `[REMINDER] done`.

### (d) Scaling analysis (3–5 lines for README, template)
> With 3 instances, each has its own memory. **node-cache** becomes per-instance: PATCH invalidates only one instance's cache, so others serve stale availability for up to 60s → replace with **Redis** (shared cache, shared invalidation). The **in-process EventEmitter** only reaches listeners in the same process; if an instance crashes, pending reminders are lost and nothing is retried → use a durable queue (**BullMQ/Redis, RabbitMQ**). The **slot-clash check** is a read-then-write race: two instances can both see "free" and both insert → add a **unique partial index** on `{doctorId, date, timeSlot}` with `partialFilterExpression: {status: {$ne:'cancelled'}}` (or a transaction) and map duplicate-key to 409. All three fixes move state out of the process, which is the point of **stateless service design**: any instance can serve any request, and instances can be added or killed freely.

Note: `$ne` is not supported inside partial indexes. Use `status: { $in: ['booked','checked-in','in-consultation','completed'] }` instead.

### Acceptance checklist
- [ ] `X-Cache` header visible in Postman
- [ ] Invalidation proven (PATCH → MISS with new value)
- [ ] 3+3 timing table with averages and interpretation
- [ ] Log screenshot showing 201 line before `[REMINDER] done`
- [ ] Scaling answer relates to stateless design

---

## TASK 1: React Architecture, Routing, State

### Setup
`npm create vite@latest frontend -- --template react`, then `npm i react-router-dom`.

### Components
| File | Responsibility |
|---|---|
| `AuthContext.jsx` | `{ user, token, role }`, `login(data)`, `logout()`. Optionally persist to `localStorage` so refresh keeps the session. |
| `ProtectedRoute.jsx` | `if (!token) return <Navigate to="/" replace />; return children;` |
| `NavBar.jsx` | `<Link>` to `/book`, `/my-appointments`, `/doctor` (doctor only) and Logout |
| `AppointmentCard.jsx` | **Presentational only**, no API calls |
| `LoginPage.jsx` | Email/password form → `POST /auth/login` → `login()` → navigate |
| `BookAppointmentPage.jsx` | Controlled form (Task 1 fee + Task 2 submit) |
| `MyAppointmentsPage.jsx` | Task 2 |
| `DoctorPanel.jsx` | Heading + "Status updates will appear here" placeholder |

### AppointmentCard spec
Props: `appointmentNo, doctorName, date, timeSlot, visitType, status, fee, onCancel`

```js
const STATUS_COLORS = {
  booked: '#2563eb', 'checked-in': '#0d9488', 'in-consultation': '#f97316',
  completed: '#16a34a', cancelled: '#6b7280'
};
```
- Show all seven values; date as `DD/MM/YYYY` (`new Date(date)` with `getUTCDate/Month/FullYear`, padded, to avoid timezone shift).
- Status = pill with `background: STATUS_COLORS[status]`.
- `{visitType === 'video' && <span>VIDEO</span>}`
- `{status === 'booked' && <button onClick={() => onCancel(appointmentNo)}>Cancel</button>}`

### Routes
```jsx
<Route path="/" element={<LoginPage/>} />
<Route path="/book" element={<ProtectedRoute><BookAppointmentPage/></ProtectedRoute>} />
<Route path="/my-appointments" element={<ProtectedRoute><MyAppointmentsPage/></ProtectedRoute>} />
<Route path="/doctor" element={<ProtectedRoute><Suspense ...><DoctorPanel/></Suspense></ProtectedRoute>} />
```

### Live fee (derived, not state)
```jsx
const [doctorId, setDoctorId] = useState('');
const [visitType, setVisitType] = useState('in-person');
const doctor = doctors.find(d => d._id === doctorId);
const payable = doctor ? (visitType === 'video' ? Math.round(doctor.consultationFee * 0.8) : doctor.consultationFee) : 0;
// <p>Payable fee: ₹{payable}</p>
```
**Do not** create `useState` for fee or sync it in `useEffect`. This is the exact point the examiner will check.

Form state: `doctorId, date, timeSlot, visitType` (all controlled). Time slot as `<select>` with the 8 slots; doctor list excludes or disables unavailable doctors.

### Acceptance checklist
- [ ] All pages and components exist in `/pages` and `/components`
- [ ] Routes work with `Link`, with no full reload
- [ ] Unauthenticated `/book` and `/my-appointments` redirect to `/`
- [ ] Card renders 7 values, colour pill, conditional VIDEO tag and Cancel button
- [ ] Fee updates live; no fee state variable

---

## TASK 2: API Consumption, Lazy Loading, Performance Evidence

### API helper
```js
// api/client.js
export const api = (path, { token, ...opts } = {}) =>
  fetch(`${import.meta.env.VITE_API_URL}${path}`, {
    ...opts,
    headers: { 'Content-Type':'application/json',
               ...(token && { Authorization: `Bearer ${token}` }), ...opts.headers },
  });
```

### MyAppointmentsPage
States: `appointments` (`[]`), `loading` (`true`), `error` (`null`) plus `statusFilter` and `typeFilter` (`'All'`).

```jsx
useEffect(() => {
  (async () => {
    try {
      const res = await api('/appointments/my', { token });
      if (res.status === 401) { logout(); navigate('/'); return; }
      if (!res.ok) throw new Error();
      setAppointments((await res.json()).data);
    } catch { setError('Unable to load your appointments. Please try again.'); }
    finally { setLoading(false); }
  })();
}, []);
```
- Render: loading indicator → error message → list of `AppointmentCard`.
- Filter (no new request):
  ```js
  const visible = appointments.filter(a =>
    (status==='All' || a.status===status) && (type==='All' || a.visitType===type));
  ```
- Map API → card props: `doctorName={a.doctorId?.name}`.
- **Cancel:** `PATCH /appointments/:id/cancel` → replace that item in state from the response:
  `setAppointments(prev => prev.map(a => a.appointmentNo === no ? updated : a))`.
  Note: the route needs the Mongo `_id`; look it up from the appointment, since the card only passes `appointmentNo`. Keep `_id` in the page's array and find by `appointmentNo`. Also make sure the cancel response still includes populated `doctorId` (re-populate on the server) so the card does not lose the doctor name.

### BookAppointmentPage submit
`POST /appointments` with `{doctorId, date, timeSlot, visitType}` only (don't send fee). Show `Booked! Appointment No: MS...` on 201; show `data.message` on 409/400.

### Lazy loading
```jsx
const DoctorPanel = lazy(() => import('./pages/DoctorPanel'));
<Suspense fallback={<p>Loading doctor tools…</p>}> ... </Suspense>
```
Role guard inside the route: `role !== 'doctor' ? <Navigate to="/my-appointments" replace /> : <DoctorPanel/>`.
The lazy import must be the **only** import of DoctorPanel in the project.

### Performance evidence (README + report)
1. **Before:** import `DoctorPanel` normally → `npm run build` → note `index-*.js` size.
2. **After:** switch to `React.lazy` → `npm run build` → note size and the extra `DoctorPanel-*.js` chunk.

| Build | Main JS bundle (kB) | Separate chunks |
|---|---|---|
| Before lazy loading | | none |
| After lazy loading | | DoctorPanel-xxxx.js (x kB) |

3. **Screenshot A:** terminal output of build showing the DoctorPanel chunk.
4. **Screenshot B:** Chrome DevTools → Network → throttle **Slow 3G** → load `/my-appointments` (chunk absent) → navigate to `/doctor` (chunk appears).
   Tip: the DoctorPanel is small; to make the saving visible, add a modest amount of placeholder content or import a small library inside it, but do not fake sizes.

### Acceptance checklist
- [ ] Loading, error, and success states all work (test error by stopping the backend)
- [ ] 401 → logout and redirect
- [ ] Both filters combine without network calls (verify in Network tab)
- [ ] Cancel updates in place without re-fetch
- [ ] Booking shows the `appointmentNo` or the server error
- [ ] Non-doctor hitting `/doctor` ends up at `/my-appointments`
- [ ] Table + two screenshots present

---

## README.md Skeleton (required content)

```
# MediSlot
## Prerequisites (Node 18+, MongoDB running locally or Atlas)
## MongoDB setup (create DB, set MONGO_URI, run `node seed/seed.js`)
## Run backend:  cd backend && npm i && cp .env.example .env && npm start
## Run frontend: cd frontend && npm i && npm run dev
## Test accounts (patient / doctor credentials from seed)
## Task 2: bundle size table + screenshot refs
## Task 3: Richardson Maturity Model level + 2-line justification
## Task 5: MISS/HIT table + interpretation + scaling analysis (3–5 lines)
```

## PDF Report Outline
1. Cover (name, roll no., batch, repo link, final commit SHA)
2. Task 1: component tree screenshot, fee demo
3. Task 2: build output, Network tab, bundle table
4. Task 3: Postman results (200/401/403/404), logger output
5. Task 4: schema/index screenshots from Compass, one mapped DB error
6. Task 5: X-Cache headers, timing table, event log ordering, scaling analysis
7. Note any AI tool use (permitted) and what you understood and modified

---

## Viva Preparation (you must explain every line)
| Topic | Be ready to explain |
|---|---|
| Derived state | Why `payable` is computed in render, not stored |
| `res.on('finish')` | Why status code is only known after the response |
| 401 vs 403 | Unauthenticated vs unauthorized |
| `select:false` | Why login needs `.select('+password')` |
| 409 clash | Why check-then-insert is racy (ties to Task 5d) |
| Midnight UTC date | Why same-day bookings compare equal |
| Lazy loading | How Vite creates a chunk; when it downloads |
| Cache invalidation | Why `cache.del('doctors:all')` on PATCH |
| EventEmitter | Why 201 is not blocked by the 2 s listener |
| Statelessness | Why Redis / queue / unique index at 3 instances |

## Final Submission Checklist
- [ ] Repo public, correctly named, `.env` not committed, `.env.example` committed
- [ ] `npm start` works from a fresh clone
- [ ] README complete (tables, RMM, scaling, run steps)
- [ ] PDF report named as per Set B instructions
- [ ] Google Form submitted with repo link, **final commit SHA** and PDF before the deadline
