# MediSlot: Clinic Appointment Booking System

ITUE301 · Open-Book Practical Examination · Set B · CSPIT, CHARUSAT

**Student:** krishkumar darji · **Roll No:** 24dce027 · **Batch:** A
**Repository:** `itue301-exam-24DCE027-A`
**Final commit SHA:** `[paste after final commit]`

MediSlot lets patients book and track clinic appointments, lets doctors move patients through the visit, and serves frequently read data quickly using caching and background (event-driven) processing.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React (Vite), React Router, Context API |
| Backend | Node.js, Express.js |
| Database | MongoDB with Mongoose |
| Auth | JWT (1h expiry), bcrypt |
| Caching | node-cache (60s TTL) |
| Async work | Custom Node.js `EventEmitter` |

---

## Project Structure

```
itue301-exam-24DCE027-A/
├── README.md
├── DESIGN.md
├── .gitignore
├── backend/
│   ├── server.js
│   ├── app.js
│   ├── package.json
│   ├── .env.example
│   ├── config/        models/        routes/        controllers/
│   ├── middleware/    events/        listeners/     utils/     seed/
│   └── postman/MediSlot.postman_collection.json
└── frontend/
    ├── .env.example
    ├── index.html
    └── src/  (components/, pages/, context/, api/, utils/)
```

---

## Prerequisites

- Node.js 18 or later and npm
- MongoDB Community Server running locally, **or** a MongoDB Atlas cluster
- (Optional) MongoDB Compass, Postman or Thunder Client

---

## MongoDB Setup

1. Start MongoDB locally (`mongod`), or create a free Atlas cluster and copy its connection string.
2. The database `medislot` is created automatically on first write. No manual setup is needed.
3. Put the connection string in `backend/.env` as `MONGO_URI` (see below).
4. Seed the database (3 doctors, one with `isAvailable: false`, plus a doctor login account and a sample patient):
   ```bash
   cd backend
   node seed/seed.js
   ```
5. Verify in Compass: collections `users`, `doctors`, `appointments`, and the two compound indexes on `appointments`:
   - `{ doctorId: 1, date: 1, timeSlot: 1 }`
   - `{ patientId: 1, date: -1 }`

---

## Environment Variables

Copy `backend/.env.example` to `backend/.env` and `frontend/.env.example` to `frontend/.env`, then fill in values. **Never commit the real `.env` files.**

`backend/.env`:

```env
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/medislot
JWT_SECRET=replace_with_a_long_random_string
```

`frontend/.env`:

```env
VITE_API_URL=http://localhost:5000/api/v1
```

---

## Running the Backend

```bash
cd backend
npm install
cp .env.example .env      # PowerShell: Copy-Item .env.example .env
node seed/seed.js         # first time only
npm start                 # same as: node server.js
```

The API runs at `http://localhost:5000/api/v1`.

## Running the Frontend

```bash
cd frontend
npm install
cp .env.example .env      # PowerShell: Copy-Item .env.example .env
npm run dev               # http://localhost:5173
```

Production build (used for the Task 2 evidence):

```bash
npm run build
```

---

## Test Accounts (from seed script)

| Role | Email | Password |
|---|---|---|
| Patient | `patient@medislot.com` | `MediSlot@123` |
| Doctor | `doctor@medislot.com` | `MediSlot@123` |

Doctor accounts are created only through the seed script or directly in MongoDB. The register endpoint always assigns role `patient`.

---

## API Reference (`/api/v1`)

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| POST | `/auth/register` | Public | Register a patient (bcrypt hash, role always `patient`) |
| POST | `/auth/login` | Public | Verify password, issue JWT `{ id, role }` (1h) |
| GET | `/auth/me` | Authenticated | Return logged-in user profile (and doctor details if `doctor`) |
| GET | `/doctors` | Public | List doctors with fees (cached 60s, `X-Cache` header) |
| PATCH | `/doctors/:id` | Doctor | Toggle `isAvailable` and invalidate cache |
| POST | `/appointments` | Patient | Book an appointment |
| GET | `/appointments/booked-slots` | Authenticated | List active booked slot times for a `(doctorId, date)` |
| GET | `/appointments/my` | Patient | List the logged-in patient's appointments |
| GET | `/appointments/doctor` | Doctor | List clinic appointments for the Doctor Panel |
| PATCH | `/appointments/:id/cancel` | Owner only | Cancel own appointment (403 if not owner) |
| PATCH | `/appointments/:id/status` | Doctor | Move to next status (forward only) |

**Business rules**

- Fee = doctor's `consultationFee`, or 80% of it (rounded) for a `video` visit. Computed on the server; any client-sent fee is ignored.
- Allowed slots: `09:00, 09:30, 10:00, 10:30, 11:00, 11:30, 12:00, 12:30`.
- Same doctor + date + slot with a non-cancelled appointment → **409**.
- Cancel is allowed only when status is `booked`. A cancelled slot can be rebooked.
- Status order: `booked → checked-in → in-consultation → completed`. Backward or skipped moves → **400**.

**Middleware** (each in `backend/middleware/`): `requestLogger` (global), `authGuard`, `authorize(...roles)`, `validateAppointment`, `notFound` (404 handler), and `errorHandler` (JSON only, no stack traces).

A Postman collection is included at [backend/postman/MediSlot.postman_collection.json](backend/postman/MediSlot.postman_collection.json).

---

## Task 2: Performance Evidence (Lazy Loading)

Main JS bundle size from `npm run build`, before and after lazy-loading `DoctorPanel` with `React.lazy` + `Suspense`:

| Build | Main JS bundle (kB) | Gzip (kB) | Separate chunk |
|---|---|---|---|
| Before lazy loading | `310.85` | `94.54` | None |
| After lazy loading | `306.24` | `94.05` | `DoctorPanel-C5pz49BX.js` (`6.23` kB) + `DoctorPanel-BOC955Wv.css` (`2.71` kB) |

**Screenshots**

- Build output showing the separate DoctorPanel chunk: `[docs/build-output.png]`
- DevTools Network tab on Slow 3G: chunk downloads only when `/doctor` is opened: `[docs/network-slow3g.png]`

**Observation:** The main JS bundle shrank by `4.61 kB` (and main CSS by `2.71 kB`) because `DoctorPanel` (`6.23 kB` JS + `2.71 kB` CSS) is split into its own chunk and fetched only when a doctor opens `/doctor`.

---

## Task 3: Richardson Maturity Model

**Level 2.** The API models resources as URLs (`/doctors`, `/appointments`) and uses proper HTTP verbs and status codes (200, 201, 400, 401, 403, 404, 409, 500) instead of a single RPC-style endpoint.
It does not reach Level 3 because responses contain no hypermedia links (HATEOAS) that tell clients which actions are available next.

---

## Task 5: Caching and Event-Driven Processing

### (b) Cache response times: `GET /api/v1/doctors`

Measured on the Express server (`requestLogger` handler times). `MISS` is served from MongoDB and `HIT` from node-cache (`X-Cache` header).

| Run | MISS (ms) | HIT (ms) |
|---|---|---|
| 1 | `2` | `0` |
| 2 | `2` | `0` |
| 3 | `1` | `1` |
| **Average** | `1.67` | `0.33` |

**Interpretation:** `HIT` responses skip the MongoDB round trip and were roughly 5× faster than `MISS` responses on average (`0.33 ms` vs `1.67 ms`).

Cache invalidation: `PATCH /doctors/:id` calls `cache.del('doctors:all')`, so the next GET returns `MISS` with updated availability.

### (c) Event-driven reminder: console evidence

`POST /appointments` emits `appointment-booked` after saving and responds immediately. `listeners/reminderListener.js` simulates a 2-second SMS in the background.

```
[REMINDER] start MS17967202117173825 at 2026-12-08T08:56:51.721Z
[POST] [/api/v1/appointments] [201] [10ms]
[REMINDER] done MS17967202117173825 at 2026-12-08T08:56:53.737Z (Dr. Aarav Mehta, 2026-12-28 10:30)
```

The `requestLogger` line (201 with response time) appears **before** `[REMINDER] done`, proving the API does not wait for the reminder. Screenshot: `[docs/reminder-log.png]`

### (d) Scaling analysis (3 instances behind a load balancer)

With three instances behind a load balancer, each Node process has isolated memory. **node-cache** becomes per-instance, so `PATCH /doctors/:id` clears only one instance's cache while the others serve stale availability for up to 60 seconds — replace it with a shared **Redis** cache. The **in-process EventEmitter** only reaches listeners in the same process, so pending reminders are lost on crash and cannot be retried — replace it with a durable message queue (**BullMQ/Redis** or **RabbitMQ**). The **slot-clash check** is a read-then-write race where two instances can simultaneously read "free" and both insert — enforce a **unique partial index** on `{ doctorId, date, timeSlot }` (`partialFilterExpression` matching the four active statuses, since `$ne` is disallowed) and map duplicate-key errors to 409. All three changes externalize state, which is essential for **stateless service design** where any instance can serve any request and instances can scale horizontally.

---

## Error Handling (Task 4)

Database errors are mapped to clean JSON, never raw Mongoose output:

| Error | Response |
|---|---|
| `ValidationError` | 400 with list of messages |
| Duplicate key (code 11000, e.g. email) | 409 |
| `CastError` (invalid ObjectId) | 400 |

Example (duplicate email on register): `[docs/duplicate-email-409.png]`

---

## Routes (Frontend)

| Route | Component | Access |
|---|---|---|
| `/` | `LoginPage` | Public (`Sign in` & `Sign up` with `Patient` / `Doctor` toggle) |
| `/home` | `LandingPage` | Public (Clinic overview & live doctor roster) |
| `/login` | Redirect → `/` | Public |
| `/book` | `BookAppointmentPage` | Protected (Patient only; doctors redirect to `/doctor`) |
| `/my-appointments` | `MyAppointmentsPage` | Protected (Patient only; doctors redirect to `/doctor`) |
| `/doctor` | `DoctorPanel` (lazy-loaded) | Protected (Doctor only; patients redirect to `/my-appointments`) |
| `/profile` | `ProfilePage` | Protected (Patient or Doctor profile view) |
| `*` | `NotFoundPage` | Public 404 fallback |

---

## AI Tool Disclosure

`[State which AI tools, if any, were used and for what. I can explain every part of this code in the viva.]`

---

## Submission

- Public GitHub repository link and final commit SHA
- PDF report (`24DCE027_SetB_Report.pdf`)
- Submitted via the faculty Google Form before the window closes
