# Human Resource Management System (HRMS)

A modern HRMS built with **React**, **Node.js**, and **MongoDB**. Provides employee management, authentication, leave management, attendance tracking, and HR workflows.

---

## 🏗️ Architecture

**Backend**: Node.js (TS), Express, MongoDB (Mongoose), JWT + bcrypt, Helmet, CORS, rate limiting, Access DB migration  
**Frontend**: React 18 (TS), MUI v5, Context API, Axios, React Hook Form + Yup, Vite  
**Infrastructure**: Docker, Nginx, MongoDB, Docker Compose

---

## 🚀 Quick Start

### Prerequisites

- Docker & Compose
- Node.js 18+
- `PGA.mdb` in `./data/` only when importing Access data

### Production

```
git clone <repo>
cd HRMS
./download_and_extract.sh --target-dir "$PWD" --preserve-launcher
./start.sh
```

`download_and_extract.sh` is the only tool that downloads, verifies, extracts, and retains the latest `release.zip`. With `--preserve-launcher`, it updates release files with matching names while retaining the local `start.sh`, `download_and_extract.sh`, `docker-compose.yml`, and `.env.example`. The archive is retained at `./release.zip` and served from `/public/release.zip`.

`start.sh` starts an already prepared release: it creates `.env` from `.env.example` when needed, adds `DATA=./data` to existing environment files that lack it, creates the default `./data/` directory, builds and starts Docker services, and runs health checks. It does not download or extract releases. Put `PGA.mdb` in `./data/` before importing data.

On Linux, the current user needs Docker socket access. If the script reports a permission error, review the security implications of Docker group membership and run:

```
sudo usermod -aG docker "$USER"
```

Then log out and back in, or start a new interactive shell with `newgrp docker` before running `./start.sh` again. On macOS, start Docker Desktop instead.

For manual startup, first download and extract the release so `./release.zip` exists for the Nginx bind mount, then copy `.env.example` to `.env` and run:

```
./download_and_extract.sh --target-dir "$PWD" --preserve-launcher
cp .env.example .env
docker compose up -d
```

- Web: <http://localhost:5200>
- API: <http://localhost:5200/api/health>
- Direct API: <http://localhost:5201/api/health>
- Release archive: <http://localhost:5200/public/release.zip>
- MongoDB: `localhost:27019`

### Building a Release (dev machine)

The frontend is built on the dev machine, never on prod, so prod needs no Node, npm or network access to build images:

1. Dev machine: run `packing.bat`. It runs the frontend `npm run build` (tsc type-check + vite build) and `npm test`, then zips the project, including the prebuilt `frontend\dist`, into `release.zip`. If the build or tests fail, no `release.zip` is produced.
2. Publish `release.zip` to `/public/release.zip`.
3. Prod (Windows): run `download_and_extract.bat`, then `start.bat`. On Linux, use `download_and_extract.sh` and `start.sh` as below. Both extract scripts remove the old `frontend/dist` before extracting.

The frontend image is just nginx serving the prebuilt `dist`; the backend image still installs its dependencies from `package-lock.json` with `npm ci`.

### Linux/macOS Release Download

Before the first startup, and whenever updating a release, download and extract it with:

```
/path/to/HRMS/download_and_extract.sh --target-dir /path/to/HRMS --preserve-launcher
```

Run `./start.sh` only after this command succeeds. The script downloads, verifies, extracts, and retains `release.zip`; it overwrites release files with matching names, while `--preserve-launcher` retains the local launch scripts, Compose file, and `.env.example`. It requires Bash, either `curl` or `wget`, and one of `7z`, `7za`, or `unzip`.

The release source uses HTTPS, but no checksum or signature is currently published; verify the release through your trusted distribution process before running it.

### Development

```
# Backend
cd backend && npm install && npm run dev

# Frontend
cd frontend && npm install && npm run dev
```

---

## 📊 Database

**Employee Collection**

```
{
  empID: string;
  name: string;
  department: string;
  manager?: string; // empID of this employee's designated manager (drives 主管審核 routing)
  email?: string;
  password?: string;
  role: 'admin'|'hr'|'manager'|'employee';
  isActive: boolean;
  startDate: Date;
  lastLogin?: Date;
}
```

**Leave Collection**

```
{
  empID: string;
  name: string;
  department: string;
  leaveType: string; // 婚假, 喪假, 病假, 事假, etc.
  reason: string;
  leaveStart: Date;
  leaveEnd: Date;
  status: 'created'|'approved'|'rejected';
  rejectionReason?: string; // also doubles as a general HR memo (e.g. the "說明" note written when HR creates the request on someone's behalf)
  approvedBy?: string;
  substitute: string; // empID chosen by the requester
  substituteApproveStatus: 'pending'|'approved'|'rejected';
  substituteMemo?: string;
  substituteApproveAt?: Date;
  manager?: string; // empID of whichever department manager acted
  managerApproveStatus: 'pending'|'approved'|'rejected';
  managerMemo?: string;
  managerApproveAt?: Date;
  agent?: string; // empID of the HR/admin who created this request on the employee's behalf (hrMode / 代理申請); the request still goes through the normal approval workflow
  YYYY: string; // Application year
  mm: string; // Application month
  DD: string; // Application day
  hour: string;
  minutes: string;
}
```

Business-trip, post-clock, and official-business requests carry the same `manager`/`managerApproveStatus`/`managerMemo`/`managerApproveAt`/`agent` fields (no `substitute*` fields — only leave requires a substitute). Post-clock additionally carries a `witness`/`witnessApproveStatus`/`witnessMemo`/`witnessApproveAt` stage (a required 證明人, any active employee except the requester) that must approve before manager review.

**Auth Flow**: Migrate → Register → Login → JWT → Role-based access

---

## 🛠️ API Endpoints

**Auth (`/api/auth`)**  

- POST `/login`, `/register`, `/change-password`, `/logout`  
- GET/PUT `/profile`  

**Employees (`/api/employees`)**

- CRUD, search, deactivate

**Leave Management (`/api/leave`)**

- POST `/create` - Create leave request (requires `substitute` empID)
- GET `/my` - Get employee's leave requests
- GET `/all` - Get all leave requests (HR/Admin only)
- PUT `/:id/approve` - Approve leave request (HR/Admin only)
- PUT `/:id/reject` - Reject leave request (HR/Admin only)
- GET `/:id` - Get specific leave request
- GET `/pending/substitute` - Leave requests awaiting the caller's substitute review
- GET `/substitute?status=pending|approved|rejected` - All leave requests where the caller is the substitute, optionally filtered by their own review decision (omit `status` for all)
- GET `/pending/manager` - Leave requests awaiting the caller's department manager review
- POST `/check-substitute-conflict/:empID` - Advisory check for whether the requester is already committed as someone else's substitute over a given period; does not block creation, just informs the UI
- PUT `/:id/substitute-approve`, `/:id/substitute-reject` - Substitute review decision
- PUT `/:id/manager-approve`, `/:id/manager-reject` - Manager review decision (caller must be the requester's assigned `Employee.manager`)
- PUT `/:id/supporting-info` - Append supporting files (HR/Admin only); DELETE `/:id/supporting-info` - Remove one supporting file (HR/Admin only)

Business-trip (`/api/businesstrip`), post-clock (`/api/postclock`), and official-business (`/api/officialbusiness`) expose the equivalent `/pending/manager`, `/:id/manager-approve`, `/:id/manager-reject`, and `PUT`/`DELETE /:id/supporting-info` routes (no substitute step). Post-clock additionally requires a `witness` empID on `/create` and exposes `GET /pending/witness` plus `PUT /:id/witness-approve`/`/:id/witness-reject`; manager review is blocked until the witness approves.

Business-trip requests also carry an optional `contactPerson` (洽辦對象) field and a `clockTimes: { date, clockIn?, clockOut? }[]` field — the employee's 登記上下班時間, one entry per registered trip day. Nothing is set on `/create` (any `clockTimes` sent is ignored); the applicant registers later via `PUT /api/businesstrip/:id/clock-times` with body `{ clockTimes: [{ date: 'YYYY-MM-DD', clockIn?, clockOut? }] }`, which replaces all previous registrations (an empty list clears them). Clock-in and clock-out are independent and either may be blank (= not clocked). Rejected: days outside the trip, a time not on its row's Taipei day, clock-out not after clock-in, duplicate days, non-applicants, rejected/cancelled trips. New trips are flagged `clockTimesRegistered: true`; legacy trips without the flag keep their old attendance behaviour.

**Approvals (`/api/approvals`)**

- GET `/pending-manager` - Aggregated pending-manager items across all 4 request types, for the unified 主管審核 tab

**Attendance (`/api/attendance`)**

- POST `/scan/now` - Trigger attendance scan
- GET `/date/:date` - Get records by date
- GET `/daterange` - Get records by date range
- GET `/my` - Get personal attendance

**Migration (`/api/migration`)**

- POST `/migrate`
- GET `/access/count`, `/access/test`  

**Constants (`/api/constants`)**

- GET `/` - System-wide constants (working-time schedule: `workStart`, `workEnd`, etc.)

**Scheduled jobs (`/api/cron`)**: called only by the ofelia scheduler, authenticated with the `x-cron-token: <CRON_TOKEN>` header

- POST `/attendance/scan`: import new punches from the data folder
- POST `/attendance/create`: create the day's empty attendance records (optional body `{ date }`)
- POST `/officialbusiness/auto-approve`: system 人事審核 of due 外出 requests

**Public API (`/api/public`)** — external service-to-service integration, authenticated with a static `PUBLIC_API_KEY` bearer token instead of an employee JWT

- POST `/leave/records/:empID` - Approved leave hours grouped by `leaveType` for the payroll period from the 24th of the prior month through the 23rd of the given month (body: `{ year, month }`)
- POST `/leave/records-by-range/:empID` - Same as above, but over an arbitrary caller-supplied range (body: `{ startDate, endDate }`, ISO dates)
- Both endpoints recompute a leave that crosses the query range's boundary via `calcWorkingDurationHelper()` for just the overlapping interval, so weekends/holidays/lunch breaks are excluded correctly rather than approximated by a raw-time ratio
- GET `/docs` - Scoped OpenAPI/Swagger UI page documenting only this public API (not the rest of the backend)

---

## 🔒 Security

- JWT tokens, bcrypt hashing  
- Role-based access (admin/hr/manager/employee)  
- Helmet, CORS, rate limiting  
- Soft delete, audit trail, validation  

---

## 🐳 Docker

- **nginx** (80)  
- **backend** (3000)  
- **frontend** (80)  
- **mongodb** (27019)  
- **scheduler** (ofelia): triggers every scheduled job from `ofelia.ini`. The backend runs no in-process timers.

| ofelia job | Schedule | Calls |
|---|---|---|
| attendance-file-scan | `@every 30m` | `POST /api/cron/attendance/scan` |
| attendance-record-creation | `@hourly` | `POST /api/cron/attendance/create` |
| official-business-auto-approve | `@every 1m` | `POST /api/cron/officialbusiness/auto-approve` |

- Each job sends `x-cron-token: $CRON_TOKEN`. The backend rejects a wrong token with 401, and every trigger with 503 when the token is unset.
- All jobs are idempotent, so a missed or repeated trigger is caught up by the next run.
- Never put `;` in an ofelia command: the ini parser treats it as a comment.

```
docker-compose build
docker-compose up -d
docker-compose logs
```

The frontend image copies a prebuilt `frontend/dist`, so on the dev machine run `cd frontend && npm run build` first (or use `build-front.bat`/`build.bat`, which do it for you).

---

## 🔧 Development

**Backend Structure**

```
controllers/        # Request handlers (auth, employee, leave, attendance)
services/           # Business logic (employeeService, leaveService, etc.)
models/             # MongoDB schemas (Employee, Leave, Attendance)
middleware/         # Auth, validation, error handling
routes/             # API route definitions
config/             # Database & environment config
legacy/             # Access DB migration tools
```

**Frontend Structure**

```
components/         # React components
├── Auth/           # Login, Register forms
├── Employee/       # Employee management
├── Leave/          # Leave request & approval
├── Attendance/     # Attendance tracking
└── Layout/         # Navigation, layout
contexts/           # React Context (AuthContext)
services/           # API clients (axios)
types/              # TypeScript interfaces
utils/              # Utilities (docx generation)
theme.ts            # MUI theme configuration
```

## ✨ Features

### 📝 Leave Management
- **Employee Features**:
  - Create leave requests with multiple types (婚假, 喪假, 病假, 事假, etc.)
  - Must choose a substitute (代理人, any active employee) when creating a leave request; rejected with a 409 if the chosen substitute already has an overlapping leave of their own. If the requester is themselves already committed as someone else's substitute for an overlapping period, this no longer blocks the request — a confirmation popup warns them and lets them proceed or reschedule
  - View personal leave request history
  - Download leave request forms as DOCX documents (includes the substitute's name)
  - All 4 DOCX forms (leave, post-clock, business-trip, official-business) show each signer's name with their signing time: substitute/witness, manager (once approved), and 人事 (the approving HR, only once the request is approved)
  - The business-trip download is a single DOCX (no separate Excel since 1.20.1); page 2 lists the trip info and a per-day registered 上班/下班 table (未登記 where blank), built by `docxClockTimesPage.ts`
  - Real-time status tracking (pending, approved, rejected)

- **Approval Workflow** (leave, business-trip, post-clock, official-business):
  - 代理審核 (substitute review, leave only), 證明審核 (witness review, post-clock only), and 主管審核 (manager review, all 4 types) tabs in 審核中心, visible to every employee
  - `ApproveSubstituteList.tsx` (代理審核) has its own 待審核/已核准/已拒絕/全部 filter and a 代理審核狀態 column, so a substitute can review requests they've already decided on, not just pending ones; action buttons are disabled on non-pending rows
  - Manager review routes to whoever is set as the requester's `Employee.manager` (assigned in the employee edit dialog), not by role or department
  - Manager review only unlocks after the substitute (leave) or witness (post-clock) has approved
  - A substitute/witness/manager rejection freezes that stage without blocking HR/Admin's final decision
  - Leave's 狀態 chip (`AskLeaveTab.tsx`/`ApproveLeaveList.tsx`) shows the current stage — 代理人審核中 / 代理人拒絕 / 主管審核中 / 主管拒絕 / 待審核 (HR) / 已核准 / 人事直接核准 (HR overrode before both stages cleared) — and is clickable to open a stage-by-stage `ApprovalTimelineModal` (reusable for other request types); a rejected substitute/manager stage moves the request into `ApproveLeaveList.tsx`'s 已拒絕 sub-tab even though the backend `status` field stays `created` until HR's final decision
  - Post-clock's 狀態 chip (`PostClockTab.tsx`/`ApprovePostClockList.tsx`) follows the same pattern — 證明人審核中 / 主管審核中 / 審核中 (HR) / 已核准 / 人事直接核准 — also clickable to open the shared `ApprovalTimelineModal`
  - Business-trip (`BusinessTripTab.tsx`/`ApproveBusinessTripList.tsx`) and official-business (`OfficialBusinessTab.tsx`/`ApproveOfficialBusinessTab.tsx`) 狀態 chips follow the single-review-stage version of the same pattern — 主管審核中 / 主管拒絕 / 待審核 (HR) / 已核准 / 人事直接核准 / 已拒絕 / 已取消 — also clickable to open the shared `ApprovalTimelineModal` (建立→主管簽核→人事審核)
  - The 審核中心 sidebar item (`AppLayout.tsx`) shows a pending-count badge on itself and on each visible sub-tab (代理審核/證明審核/主管審核, plus 請假審核/補單審核/因公免刷卡審核/外出審核/系統自動審核 for HR/Admin), refetched on every navigation. 系統自動審核 counts the system approvals this HR/Admin hasn't seen yet and nobody has overridden. Opening the list clears it.
  - HR/Admin's 代理申請 button (each `Approve*List`) opens the same request modal in hrMode to create a request on a chosen employee's behalf (tagged with `agent`); it's just created, not auto-approved — it still goes through the normal substitute/witness → manager → HR workflow
  - `ApprovalTimelineModal`'s stages show who acted and exactly when — "empID name" plus the exact timestamp beneath each stage — resolved from the substitute/witness/manager/HR actor empIDs; the 主管簽核 stage falls back to the requester's assigned `Employee.manager` (via `employeeAPI.getByEmpID`) while pending, since `manager` itself is only set once a manager actually acts
  - `ApproveLeaveList.tsx`'s grid also shows a `代理人` (substitute) column, before `代辦人`
  - All 4 HR approval grids show a `說明` (`rejectionReason`) column and give every column a `minWidth` so they stay usable on narrow viewports
  - Every 審核中心 list has a 下載 row action (any status) that downloads the request's DOCX form for 備查, via the shared `downloadRequestAction()`/`downloadRequestDocx()`
  - Every 審核中心 list defaults to 編號 descending. The column comes from the shared `sequenceNumberColumn()` (`utils/sequenceNumberColumn.ts`), which sorts numerically even when older data stores the number as a string, and keeps rows without a 編號 last
  - 外出 system auto-approval: about 1–2 minutes after the manager approves, the system approves the 人事審核 stage as 「系統」. The timeline and the DOCX show 「系統」.
    - HR/Admin's 審核中心 → **系統自動審核** tab (`SystemApprovedOfficialBusinessList.tsx`) lists these requests with a 未覆核/已覆核/全部 filter.
    - HR can override with 人事覆核核准 or 人事覆核拒絕.
    - Requests HR decided first, or that were cancelled, are never auto-approved.
  - `ApproveManagerList.tsx` (主管審核) has a `瀏覽詳細資料` action per row that opens a read-only `RequestDetailModal` with the full request detail for that request type, regardless of which of the 4 request types it is

- **HR/Admin Features**:
  - Review all leave requests with DataGrid interface
  - Filter by status (created, approved, rejected, all)
  - Approve or reject requests with reasons, regardless of substitute/manager stage (with a confirmation prompt if not yet cleared)
  - Sortable columns and pagination
  - Audit trail with approval history
  - 表單下載 (Excel): 請假總表, 特休表 and 請假表. The 請假總表 (`leaveSummaryReport.ts`, template `backend/assets/report-templates/leave-summary-report.xlsx`) lists, per employee, the 特休 and 返台假 總時數/休餘/已休 plus the month's hours for every other leave type: 病假, 事假, 婚假, 喪假, 生理假, 公假, 公傷, 產假, 產檢假, 陪產假, 安胎假, 育嬰留停 (columns Q–AB, 備註 in AC). It is in the same order as the per-employee 請假表.

### 👤 Employee Management
- Complete CRUD operations for employee data
- Role-based access control (Admin, HR, Manager, Employee)
- Department-based filtering and search
- Employee status management (active/inactive)

### ⏰ Attendance Tracking
- Automated attendance data import
- Date range queries and reporting
- Individual and department-level analytics
- Integration with existing attendance systems
- Business trips (approved only): the employee's registered clock-in/out count as punches (source 「因公免刷卡」, earliest in / latest out wins against card punches and 補單). On a past/today trip workday, a side with no time from any source shows 「因公未登記」 (so a fully unregistered day is 缺勤); unregistered weekends, holidays and future days add no row. Legacy trips (created before 1.20.0) still use their recorded `clockTimes`, or a standard-work-hours estimate when none were recorded

**Testing**

```
cd backend && npm test     # Jest unit tests
cd frontend && npm test    # Vitest unit tests
```

Every new feature ships with unit tests. Test files sit next to the code as `*.test.ts`; frontend test files are excluded from the app `tsconfig.json`.

Frontend tests run in two kinds of environment:
- **Logic**: `*.test.ts` runs in Node.
- **Components and hooks**: `*.test.tsx` starts with `// @vitest-environment jsdom` and renders with React Testing Library (`render`, `renderHook`, `screen`, `@testing-library/user-event`).
  - jest-dom matchers (`toBeInTheDocument`, …) and per-test cleanup come from `src/test/setup.ts`.
  - Mock `services/api` and `contexts/AuthContext` with `vi.mock`.
  - Examples: `hooks/usePendingApprovalCounts.test.tsx`, `components/Leave/ApproveLeaveTab.test.tsx`.

---

## 📝 Env Variables

```
NODE_ENV=development|production
SYSTEM_START_DATE=2025-01-01
PORT=3000
MONGODB_URI=mongodb://user:pass@host:port/db?authSource=admin
JWT_SECRET=your-secret
JWT_EXPIRES_IN=7d
PUBLIC_API_KEY=your-public-api-key
CRON_TOKEN=your-cron-token   # required; shared by backend + scheduler (hex/alphanumeric)
CORS_ORIGINS=http://localhost:3000,http://localhost:5173
NGINX_PORT=80
```

---

## 🚀 Deployment

- Strong JWT secret  
- Production MongoDB URI  
- NODE_ENV=production  
- Proper CORS + HTTPS  
- Backups + monitoring  

Scaling: MongoDB replica sets, multiple backend instances, CDN for frontend.

**One-time data migrations** (run once per environment after deploying the listed version; safe to re-run):

| Version | Command | Purpose |
| --- | --- | --- |
| 1.19.0 | `docker compose exec backend node dist/scripts/backfillApprovedAt.js` | Fill `approvedAt` (HR approval time on DOCX forms) for requests approved before 1.19.0 |
