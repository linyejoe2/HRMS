# Changelog

All notable changes to the HRMS project are documented in this file.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).

## [1.21.1] - 2026-12-08 - 系統自動審核 Badge; Frontend DOM Testing

**Author**: Randy Lin

### Added

- 審核中心 → 系統自動審核 badge for HR/Admin. The sidebar item and the tab show how many new 外出 system approvals this user hasn't seen yet, and the 審核中心 total includes them.
  - It is counted per user: system approvals newer than the new `Employee.systemApprovedSeenAt` that HR has not overridden yet (`status: 'approved'`, `approvedBy: 'system'`). A user who never opened the list sees every one that hasn't been overridden.
    - Not every 未覆核 request is counted. A system approval needs no HR action, so that number would only grow.
  - Opening the list clears the badge.
    - The list marks approvals as seen up to the newest `autoApprovedAt` it loaded (`latestAutoApprovedAt()`), so one that arrives meanwhile still counts.
    - The marker only moves forward (`$max`) and is capped at the current time.
  - New endpoints (admin/hr):
    - `GET /api/officialbusiness/system-approved/unseen-count`
    - `POST /api/officialbusiness/system-approved/seen`, body `{ seenAt }`; an invalid date returns 400
  - `usePendingApprovalCounts` also refetches when `refreshPendingApprovalCounts()` is called, so the badge clears right away instead of on the next navigation.
- Frontend DOM testing: components and hooks can now be tested in jsdom.
  - New dev dependencies:
    - `@testing-library/react` 16
    - `@testing-library/dom` 10
    - `@testing-library/jest-dom` 6
    - `@testing-library/user-event` 14
    - `jsdom` 25

    They are dev-only, so the prebuilt `dist` and prod are unaffected. The lockfile only adds entries.
  - `vite.config.ts` has a new `test` block that runs Node by default and loads a setup file. `src/test/setup.ts` registers the jest-dom matchers and RTL cleanup, and is excluded from the app `tsconfig.json`.
  - A DOM test opts in with a first-line `// @vitest-environment jsdom`. `environmentMatchGlobs` doesn't match paths on this Windows checkout.
- Unit tests:
  - Backend, `officialBusinessAutoApprove.test.ts`, now 11 tests (was 8):
    - the unseen count, with and without a seen marker
    - mark-seen only moves forward, is capped at now, and rejects a bad date
  - Frontend:
    - `systemApprover.test.ts` now has 8 tests (was 7), adding `latestAutoApprovedAt`.
    - `usePendingApprovalCounts.test.tsx` (3 tests, jsdom):
      - HR/Admin get the 系統自動審核 count
      - employees never request it
      - `refreshPendingApprovalCounts()` refetches
    - `ApproveLeaveTab.test.tsx` (2 tests, jsdom):
      - HR sees the tab with its badge
      - it is hidden from employees, even when linked directly

## [1.21.0] - 2026-12-08 - 外出 System Auto-Approval; All Schedules Triggered by ofelia

**Author**: Randy Lin

> **Deploy**: add `CRON_TOKEN` to `.env` before `docker compose up` (and to `.env.example` by hand). Use a plain hex or alphanumeric value, e.g. `openssl rand -hex 32`. Compose refuses to start without it, because both `backend` and `scheduler` read it.

### Added

- 外出審核: once the manager approves, the system approves the 人事審核 stage, signed as 「系統」.
  - It runs 1–2 minutes after the manager's approval, so the two signatures never share a time. Manager approval sets `autoApproveDueAt` to the approval time plus `OFFICIAL_BUSINESS_AUTO_APPROVE_DELAY_MS` (60 s). The every-minute sweep approves what is due.
  - The sweep `OfficialBusinessService.autoApproveDueOfficialBusinessRequests()` is a single atomic `updateMany`. It matches only requests that are still `created` and manager-approved, so a request HR already decided, or one that was cancelled, is never touched. It sets `approvedBy: 'system'`, `approvedAt` and `autoApprovedAt`.
  - Requests whose manager approved before this version have no `autoApproveDueAt` and still wait for HR.
  - New `OfficialBusiness` fields: `autoApproveDueAt`, `autoApprovedAt` (both indexed). HR approve/reject and cancel clear `autoApproveDueAt`.
- 審核中心 → **系統自動審核** tab (HR/Admin, `?tab=systemapproved`, also in the sidebar), `SystemApprovedOfficialBusinessList.tsx`.
  - Lists every system-approved 外出 request, with a 未覆核 / 已覆核 / 全部 filter and 編號 descending by default.
  - Columns: 主管核准, 系統核准時間, and 目前結果. 目前結果 is a chip that opens the timeline.
  - HR can still override: 人事覆核核准 re-signs as HR, and 人事覆核拒絕 (reason required) revokes the approval. Both reuse the existing approve/reject endpoints.
  - Backend: `GET /api/officialbusiness/system-approved` (admin/hr).
- 「系統」 approver display (`utils/systemApprover.ts`):
  - The timeline shows 系統核准 by 「系統」, then 人事覆核核准 / 人事覆核拒絕 after an override.
  - The DOCX 人事 signature reads 「系統」 plus the time, with no employee lookup.
  - 外出審核 shows a 系統核准 chip.
  - `'system'` is never looked up as an empID.
- `POST /api/cron/*` (`routes/cronRoutes.ts`, `controllers/cronController.ts`). These are the scheduled jobs, protected by the `x-cron-token` header (`middleware/cronAuth.ts`, constant-time compare). They fail closed with 503 when `CRON_TOKEN` is unset.
  - `/attendance/scan`: 打卡檔掃描
  - `/attendance/create`: 建立空出勤紀錄 (optional body `{ date }`)
  - `/officialbusiness/auto-approve`: 外出系統自動審核
  - A run that overlaps the previous one of the same job answers `skipped: true`. A failed job answers 5xx, so ofelia logs it as failed.
- `CRON_TOKEN` env var (`config.cronToken`), passed to `backend` and `scheduler` in `docker-compose.yml`.
- Unit tests (backend):
  - `cronAuth.test.ts` (5 tests)
  - `scheduledJobService.test.ts` (5 tests): overlap guard, release after failure, file scan, weekend skip, and attendance creation that only fills in missing records
  - `officialBusinessAutoApprove.test.ts` (8 tests)
- Unit tests (frontend): `systemApprover.test.ts` (7 tests): helpers, timeline and DOCX signature.

### Changed

- **Every scheduled job is now triggered by the ofelia `scheduler` container** (`ofelia.ini`). The backend no longer runs in-process timers, because node-cron inside Docker could miss executions. Every job is idempotent, so a missed or repeated trigger is caught up by the next one.

  | Job | Before (node-cron) | Now (ofelia) |
  |---|---|---|
  | 打卡檔掃描 | `*/30 * * * *` | `@every 30m` |
  | 建立空出勤紀錄 | `0 1 * * *` (plus an ofelia `@hourly` call) | `@hourly` |
  | 外出系統自動審核 | `* * * * *` | `@every 1m` |

- `cronService.ts` is replaced by `scheduledJobService.ts` (`ScheduledJobService`). It keeps each job's logic plus a per-job overlap guard (`runExclusive`), and has no timers.
- `docker-compose.yml` `scheduler` gains `restart: unless-stopped`, `TZ` and the same log rotation as the other services.

### Removed

- `node-cron` and `@types/node-cron` dependencies. `package-lock.json` only drops their entries.
- `cronService` start/stop calls in `server.ts`. Startup now warns if `CRON_TOKEN` is unset.

### Security

- Removed the unauthenticated `POST /api/attendance/create/now` and `GET /api/attendance/create-attendance-record/:date`. Use `POST /api/cron/attendance/create` with `x-cron-token`.
  - The old ofelia job sent `x-cron-token: super_secret`, but the backend never checked it. Anyone who could reach `BACKEND_PORT` could trigger attendance creation.
- `GET /api/attendance/clean-holidays`, which deletes weekend attendance records, was also unauthenticated. It now requires an admin JWT.

## [1.20.3] - 2026-12-08 - 請假總表 Lists All Leave Types

**Author**: Randy Lin

### Changed

- 表單下載 → 請假總表: the month's hours (月假況) now cover every leave type, not just 6.
  - Added: 生理假, 產假, 產檢假, 陪產假 (陪產檢及陪產假), 安胎假 (安胎休養請假) and 育嬰留停 (育嬰留職停薪).
  - Columns Q–AB in the per-employee 請假表 order: 病假, 事假, 婚假, 喪假, 生理假, 公假, 公傷, 產假, 產檢假, 陪產假, 安胎假, 育嬰留停. 公假 and 公傷 each move one column right to make room for 生理假. 備註 moves from W to AC.
  - 特休 and 返台假 keep their own 總時數/休餘/已休 columns.
- Template `backend/assets/report-templates/leave-summary-report.xlsx`: the new columns reuse the existing leave-column style, and the A1 and K2 header merges now extend to AC.
  - Printing is now fit-to-width (one page wide, any number of pages tall), since 29 columns no longer fit A4 landscape at 100%.
- `leaveSummaryReport.ts` builds the monthly columns from one exported list, `MONTHLY_LEAVE_COLUMNS` (leave type plus template header). The print area now ends at the last column it computes, instead of a hard-coded `W`.
- `LEAVE_TYPES` in `middleware/validation.ts` is now exported (used by the report test).
- The 請假總表 description on the 表單下載 page lists the actual columns. It previously mentioned 產假, which the report did not contain.

### Added

- Unit tests (backend), `leaveSummaryReport.test.ts`, now 5 tests (was 2):
  - every `LEAVE_TYPES` entry except 特別休假/返台假 has a monthly column, so a new leave type can't be silently left out
  - the template's row-3 headers match `MONTHLY_LEAVE_COLUMNS`, with 備註 last and the merges extended to AC
  - each leave type's hours land under their own header
  - inserted rows past the template's capacity keep the styling, and the print area ends at AC

## [1.20.2] - 2026-12-04 - 審核中心 Form Download; DOCX Blanks Instead of "undefined"

**Author**: Randy Lin

### Added

- 審核中心: every list (代理審核, 證明審核, 主管審核, 請假審核, 補單審核, 因公免刷卡審核, 外出審核) has a 下載 action as the first row action, so reviewers can download the request's DOCX form for 備查.
  - It is available for any status, the same form the applicant downloads.
  - 主管審核 picks the form by each row's request type.
  - Shared by `downloadRequestAction()` (`components/common/downloadRequestAction.tsx`) and `downloadRequestDocx()` (`utils/requestDocxDownload.ts`), which routes to the right generator and toasts the result.
  - The HR lists' 操作 column `minWidth` went from 120 to 160 to fit the extra icon.
  - No backend change: the name lookups the forms use (`GET /api/employees/empid/:id`) are open to any logged-in employee, so substitutes, witnesses and managers can download too.
- Unit tests (frontend):
  - `requestDocxDownload.test.ts` (6): each type goes to its own generator; a failure shows a toast instead of throwing
  - `docxTemplates.test.ts` now renders through `createDocxTemplater()`, plus 6 missing-value cases: no `undefined` in any of the 4 templates, and a blank 洽辦對象 (18 in total)
  - `docxClockTimesPage.test.ts`: a blank 洽辦對象 on page 2 (8 in total)

### Fixed

- DOCX forms printed the literal text `undefined` for an empty optional field (e.g. 因公免刷卡's 洽辦對象 left blank), because docxtemplater's default `nullGetter` renders it. All 4 forms now go through the shared `createDocxTemplater()` (`frontend/src/utils/docxTemplater.ts`, `nullGetter: () => ''`), so missing values are blank. The business-trip page 2 also shows 洽辦對象 blank instead of `-`.

## [1.20.1] - 2026-12-04 - Business-Trip Form as One DOCX; 審核中心 Sorted by 編號

**Author**: Randy Lin

### Changed

- 下載因公免刷卡申請單 now produces a single `.docx`. The separate clock-time `.xlsx` is gone; its data is now page 2 of the form:
  - a 「因公免刷卡上下班時間」 title, then one line each for 編號, 員工編號, 姓名, 目的地, 洽辦對象 and 出差期間
  - a 天數/日期/上班時間/下班時間 table with 未登記 for missing sides; the header row repeats if the table spills onto another page
  - built as WordprocessingML by `frontend/src/utils/docxClockTimesPage.ts` and inserted before the template's final `sectPr`, so it keeps the A5-landscape page setup (the template file is unchanged)
  - legacy trips with nothing recorded get no second page
- Removed `frontend/src/utils/excelGenerator.ts`. The `xlsx` package stays, since 出勤管理's export still uses it.
- 審核中心: all 7 lists (代理審核, 證明審核, 主管審核, 請假審核, 補單審核, 因公免刷卡審核, 外出審核) now default to 編號 descending.
  - The 編號 column previously returned `#N` as a string from its `valueGetter`, so the grid compared text (`#9` > `#10`). The shared `sequenceNumberColumn()` (`frontend/src/utils/sequenceNumberColumn.ts`) now makes the cell value the number itself, parsing strings such as `"12"` or `"#12"` from older data, and adds `#` only for display.
  - Sorting is numeric in both directions, and rows without a usable 編號 (`#N/A`) always sort last.
  - The 編號 column in 主管審核 was not sortable before; it is now. That list mixes the 4 request types and sorts them by number alone.

### Fixed

- 外出審核's search no longer throws on a request without a `sequenceNumber` (`String(request.sequenceNumber ?? '')` instead of `.toString()`).

### Added

- Unit tests (frontend): `docxClockTimesPage.test.ts` (7, including rendering against the real template and re-parsing the output) and `sequenceNumberColumn.test.ts` (8). `businessTripClockTimes.test.ts` dropped its Excel case (now 18).

## [1.20.0] - 2026-12-04 - Business Trip: 登記上下班時間 (Clock Time Registration)

**Author**: Randy Lin

### Changed

- Business-trip clock times are now registered by the employee instead of pre-filled. Creating a request no longer collects per-day times (the create modal shows a hint instead, and the backend ignores any `clockTimes` sent); new trips start empty with `clockTimesRegistered: true`.
- The list action 「填寫/修改出差期間上下班時間」 is now 「登記上下班時間」: one row per trip day (marked 今天 / 非工作日), with independent, clearable 上班/下班 pickers and a 「現在」 button on today's row. Blank means not clocked.
- `PUT /api/businesstrip/:id/clock-times` takes `[{ date: 'YYYY-MM-DD', clockIn?, clockOut? }]` and replaces all registrations; an empty list is allowed. It validates days within the trip, times on their own Taipei day, clock-out after clock-in, and no duplicate days (`parseClockTimeRegistrations`). Saving also moves a legacy trip onto the new rule.
- 出勤管理: registered sides count as 「因公免刷卡」 punches. On past/today trip workdays, a side with no time from any source shows 「因公未登記」 (orange), so an unregistered day is 缺勤. Unregistered weekends, holidays and future days add no row. Merge logic moved to `frontend/src/utils/businessTripClockTimes.ts`.
- The detail modal and the clock-time Excel list every trip day, with 未登記/blank for missing sides.
- Model: `clockTimes` entries are now `{ date?, clockIn?, clockOut? }` (all optional; `date` is absent on legacy entries). New `clockTimesRegistered` flag.

### Compatibility

- No migration is needed. Trips without `clockTimesRegistered` keep their previous attendance behaviour: recorded `clockTimes`, or the standard-work-hours estimate when none were recorded. The registration modal warns before a save switches such a trip to the new rule.

### Added

- Unit tests: backend `businessTripClockTimes.test.ts` (14) and frontend `businessTripClockTimes.test.ts` (19).

## [1.19.1] - 2026-12-04 - Frontend Prebuilt on Dev Machine; Prod Runs No npm

**Author**: Randy Lin

### Changed

- `packing.bat` now runs the frontend `npm run build` (tsc + vite) and `npm test` before zipping, aborts without producing `release.zip` if either fails, and ships `frontend\dist` (`backend\dist` still excluded). The frontend Dockerfile is nginx-only (`COPY dist`), so prod needs no Node, npm or network to build it.
- `download_and_extract.bat`/`.sh` clear the old `frontend/dist` before extracting so stale hashed assets don't accumulate; `start.bat` fails with a clear message if `frontend\dist` is missing; `build.bat`/`build-front.bat` rebuild `dist` only where `frontend\node_modules` exists.

### Fixed

- Frontend `HEALTHCHECK` probed `localhost` (resolved to IPv6, refused), leaving the container permanently unhealthy; now probes `127.0.0.1`.
- `packing.bat` is ASCII-only: its UTF-8 Chinese comments could swallow the following lines under a Big5 console and produce an empty zip.

## [1.19.0] - 2026-12-03 - DOCX Signature Times & HR Signature

**Author**: Randy Lin

### Added

- All 4 DOCX forms show the signing time beneath each signer's name (substitute/witness/manager once they approve). New `{hrName}` placeholder in each template's 人事 cell shows the approving HR plus time, only when `status === 'approved'`. Logic lives in pure helpers in `frontend/src/utils/docxSignature.ts`.
- New `approvedAt` field on Leave/PostClock/BusinessTrip/OfficialBusiness, set by the 4 HR `approve*Request()` methods.
- `backend/src/scripts/backfillApprovedAt.ts`: one-time, idempotent backfill of `approvedAt` from `updatedAt` for already-approved records. **Run once per environment after deploying** (`docker compose exec backend node dist/scripts/backfillApprovedAt.js`).
- Unit tests: backend Jest (`hrApprovalTimestamp.test.ts`, `backfillApprovedAt.test.ts`); frontend now has Vitest (`npm test`) covering the signature helpers and rendering against the real templates.

### Changed

- All 4 DOCX generators enable docxtemplater `linebreaks`, so `\n` now renders as a line break (e.g. official-business 參與人 is now one name per line).

## [1.18.2] - 2026-12-02 - Leave/Business-Trip/Official-Business DOCX Also Show Approving Manager's Name

**Author**: Randy Lin

### Added

- Extended the v1.18.1 `managerName` DOCX field to `generateLeaveRequestDocx()`, `generateBusinessTripRequestDocx()`, and `generateOfficialBusinessRequestDocx()` (`docxGenerator.ts`), same resolution: the requester's assigned manager (`Employee.manager`), populated only once `managerApproveStatus === 'approved'`.

## [1.18.1] - 2026-10-21 - Post-Clock DOCX Shows Approving Manager's Name

**Author**: Randy Lin

### Added

- `generatePostClockRequestDocx()` (`docxGenerator.ts`) now fills a `managerName` template field, resolved from the requester's assigned manager (`Employee.manager`, via `employeeAPI.getByEmpID`/`getNameById`) rather than `postClockRequest.manager` (which is only set once a manager has acted). It's only populated once `managerApproveStatus === 'approved'`; otherwise it's `''`, and the lookup is skipped entirely.

## [1.18.0] - 2026-10-21 - Date-Range Public Leave-Hours API & Accurate Boundary Proration

**Author**: Randy Lin

### Added

- `POST /api/public/leave/records-by-range/:empID` (`publicController.ts`, `publicRoutes.ts`): same auth/output as `/public/leave/records/:empID`, but takes a caller-supplied `{ startDate, endDate }` range instead of a fixed `{ year, month }` salary period. New Joi `publicLeaveRecordsByRangeSchema` (`middleware/validation.ts`) validates both are ISO dates and `endDate` isn't before `startDate`. Documented in the scoped OpenAPI page at `/api/public/docs`.

### Changed

- Extracted the shared aggregation into `LeaveService.sumApprovedLeaveHoursInRange()` (`leaveService.ts`), used by both public endpoints. A leave that crosses the query range's boundary is no longer prorated by a raw elapsed-time ratio — it now recomputes working minutes for just the overlapping `[leaveStart, leaveEnd] ∩ [rangeStart, rangeEnd]` interval via `calcWorkingDurationHelper()` (`workingTimeCalcService.ts`), so weekends/holidays/lunch breaks are excluded correctly instead of approximated.

## [1.17.2] - 2026-10-14 - Business-Trip Submission Deadline Callout

**Author**: Randy Lin

### Added

- `BusinessTripRequestModal.tsx` now shows a warning `Alert` ("本單應於事發後3個工作天內填妥並送出簽核") at the top of the form, in both normal and HR 代理申請 modes.

## [1.17.1] - 2026-10-07 - Fix Business-Trip List Sorting by Trip Date

**Author**: Randy Lin

### Fixed

- `BusinessTripTab.tsx`'s 出發時間/返回時間 columns sorted lexically instead of chronologically — their `valueGetter` returned a locale-formatted string (`toLocaleString('zh-TW')`) rather than the date itself, so DataGrid compared text (e.g. "10" sorting before "2"). `valueGetter` now returns the raw `Date`, with display formatting moved to a new `valueFormatter`.

## [1.17.0] - 2026-10-06 - Substitute Review History Tabs

**Author**: Randy Lin

### Added

- `ApproveSubstituteList.tsx` gained a 待審核/已核准/已拒絕/全部 `ToggleButtonGroup`, matching `ApproveLeaveList.tsx`'s pattern, so a substitute can browse requests they've already approved/rejected instead of only ever seeing pending ones. New `LeaveService.getSubstituteLeaveRequests(empID, substituteApproveStatus?)` / `GET /api/leave/substitute?status=...` (`leaveController.ts`, `leaveRoutes.ts`) backs it; the existing `/pending/substitute` endpoint (used for the sidebar badge count) is untouched.
- A `代理審核狀態` chip column so rows are distinguishable in the 全部 tab; the 代理核准/代理拒絕 action buttons are grayed out on any row that isn't `pending`.

## [1.16.0] - 2026-10-06 - Confirm-Instead-of-Block on Substitute Conflict

**Author**: Randy Lin

### Changed

- Creating a leave request while already committed as someone else's substitute no longer hard-blocks with a 409 — `LeaveService.createLeaveRequest` (`backend/src/services/leaveService.ts`) dropped that check entirely. It's now an advisory precheck: new `LeaveService.checkSubstituteConflict()` / `POST /api/leave/check-substitute-conflict/:empID` (`leaveController.ts`, `leaveRoutes.ts`) tells the frontend if a conflict exists.
- `LeaveRequestModal.tsx` calls this precheck before submitting (both normal and HR 代理申請 modes) and, on conflict, shows a new "代理人衝突提醒" popup ("您已於請假期間擔任其他同事的代理人...您可確認請假或改期請假。") with 取消/確認 buttons, instead of the request being rejected outright.

## [1.15.0] - 2026-10-06 - Public Leave-Hours API for Payroll

**Author**: Randy Lin

### Added

- `POST /api/public/leave/records/:empID` (`backend/src/routes/publicRoutes.ts`, `publicController.ts`): external/payroll-facing endpoint returning approved leave hours grouped by `leaveType` for the salary period running from the 24th of the prior month through the 23rd of the given month (body: `{ year, month }`), via new `LeaveService.getSalaryPeriodLeaveHours()` — any approved leave overlapping the period counts its full recorded `hour`/`minutes` total.
- Auth is a static service bearer token rather than an employee JWT: `authenticatePublicApiKey` (`middleware/auth.ts`) checks `Authorization: Bearer <PUBLIC_API_KEY>`, a new env var (`config/index.ts`, `docker-compose.yml`; still needs adding to `.env.example`/`.env` by hand).
- `GET /api/public/docs`: a scoped OpenAPI 3.0 page (via the new `swagger-ui-express` dependency) documenting only this one endpoint (`backend/src/openapi/publicLeaveApi.json`), with a `servers` list covering `local` and a new `sit` (`http://192.168.0.139:5200/api`) environment; Helmet's CSP is disabled only on this route since Swagger UI needs inline scripts.

## [1.14.2] - 2026-10-06 - Fix Post-Clock Corrections Not Overriding Existing Times

**Author**: Randy Lin

### Fixed

- `AttendanceTab.tsx`'s postClock (補單) aggregation only filled in `clockInTime`/`clockOutTime` when empty, so a correction submitted for a day that already had a 打卡 record was silently ignored. It now always applies the correction when a time value is present, so submitted corrections properly override the original recorded time.

## [1.14.1] - 2026-09-22 - Business-Trip Clock-Times Excel Export

**Author**: Randy Lin

### Added

- `frontend/src/utils/excelGenerator.ts`: `generateBusinessTripClockTimesExcel(request: BusinessTripRequest): void` — builds an `.xlsx` breakdown of a business trip's recorded per-day `clockTimes` (`{clockIn, clockOut}[]`), one row per day, using the `xlsx` package the same way `AttendanceTab.tsx` already does (`XLSX.utils.json_to_sheet` → `book_new()`/`book_append_sheet` (sheet `上下班時間`) → `!cols` widths → `XLSX.writeFile`). Each row repeats the trip's header info (編號, 員工編號, 姓名, 目的地, 洽辦對象) alongside 天數/日期/上班時間/下班時間 so the file is self-contained when opened standalone. No-ops when `request.clockTimes` is empty/undefined. Filename: `因公免刷卡上下班時間_{tripStart YYYY_MM_DD}_{name}.xlsx`, mirroring the existing docx filename convention. Entirely client-side — no backend involvement.

### Changed

- `BusinessTripTab.tsx`'s `handleDownload()` now also calls `generateBusinessTripClockTimesExcel(request)` right after the existing `generateBusinessTripRequestDocx(request)` call, so clicking `下載因公免刷卡申請單` downloads both the `.docx` and the new `.xlsx` in one action. Only affects the employee's own request list — `ApproveBusinessTripList.tsx` has no download action and was not touched.

## [1.14.0] - 2026-09-22 - Manager-Approval Request Detail View

**Author**: Randy Lin

### Added

- `瀏覽詳細資料` (view details) action in `ApproveManagerList.tsx`'s actions column (a `Visibility` icon, placed first, before 主管核准/主管拒絕) — opens a new read-only `RequestDetailModal` for the clicked row regardless of request type.
- `frontend/src/components/common/RequestDetailModal.tsx`: read-only Dialog that switches on `requestType` to render type-specific fields — leave (請假類型, 代理人, 請假期間, 請假原因, 代理人簽核狀態/時間/備註), business-trip (目的地, 洽辦對象, 出發/返回時間, 交通方式, 預估費用, 目的, per-day `clockTimes` list, 備註), post-clock (補單日期, 打卡類型, 時間 detail, 補單原因, 證明人, 證明人簽核狀態/時間/備註), official-business (同行人員, 車牌號碼, 外出/返回時間, 外出事由) — plus common fields (申請人/部門, 代辦人 if present, 建立時間, 附件 via the existing `FilePreviewDialog`). Footer is a single 關閉 button; nothing is editable. Resolves the leave substitute/post-clock witness empID to a display name via `employeeAPI.getNameById`, cached in local `resolvedNames` state, falling back to the raw empID while the lookup is in flight.
- `frontend/src/services/pendingManagerService.ts`: `getRequesterEmpID`, `getRequesterName`, `getReason`, `getDetail` extracted out of `ApproveManagerList.tsx` (pure refactor, identical logic) so both `ApproveManagerList.tsx` and `RequestDetailModal.tsx` share one implementation instead of duplicating it.

### Changed

- `ApproveManagerList.tsx` now imports `getRequesterEmpID`/`getRequesterName`/`getReason`/`getDetail` from `pendingManagerService.ts` instead of defining them locally; no behavior change.

Note: the 4 per-type approval screens (`ApproveLeaveList.tsx`, `ApproveBusinessTripList.tsx`, `ApprovePostClockList.tsx`, `ApproveOfficialBusinessTab.tsx`) were not touched and do not have this action — it's `ApproveManagerList.tsx` (主管審核) only.

## [1.13.0] - 2026-09-22 - Business-Trip Contact Person & Up-Front Clock Times

**Author**: Randy Lin

### Added

- `contactPerson` (optional, 洽辦對象) field on `BusinessTrip` (`backend/src/models/BusinessTrip.ts`), threaded through `BusinessTripService.createBusinessTripRequest` (`backend/src/services/businessTripService.ts`), `businessTripAPI.create`'s FormData (`frontend/src/services/api.ts`), `BusinessTripRequestForm`/`BusinessTripRequest` (`frontend/src/types.ts`), a new text field in `BusinessTripRequestModal.tsx`, and a new grid column (plus the approve/reject confirmation dialogs) in `BusinessTripTab.tsx`/`ApproveBusinessTripList.tsx`.
- `BusinessTripRequestModal.tsx` now lets the employee fill in per-day clock-in/out times at creation time instead of only via the post-creation `BusinessTripClockTimesModal.tsx` flow: it renders the same per-day row list inline, seeded from `constantsAPI.getAll()`'s working-time schedule, and submits the rows as a JSON-stringified `clockTimes` field in the multipart FormData.
- `BusinessTripService.createBusinessTripRequest` (`backend/src/services/businessTripService.ts`) gained an optional `clockTimes` param; a new shared `parseClockTimes()` helper (extracted from `updateClockTimes`) validates/converts the supplied clock-in/out pairs (clockOut must be after clockIn) and is used when a non-empty array is provided, falling back to the existing `buildDefaultClockTimes()` otherwise. `businessTripController.ts`'s `createBusinessTripRequest` handler parses the incoming `clockTimes` form field from its JSON string before passing it to the service.
- Per-day work-day `Switch` in both `BusinessTripRequestModal.tsx` and `BusinessTripClockTimesModal.tsx`: toggling a day off disables its time pickers, excludes it from the submitted/saved `clockTimes` array, and skips validation for that row (at least one work day is still required). Defaults to unchecked for Saturday/Sunday, checked otherwise, and remains manually toggleable either way. Frontend-only filter — nothing about which days were toggled is persisted server-side, only the resulting `clockTimes` array.

### Changed

- Each clock-time row's label now includes the weekday (`第 1 天 星期一（2026/09/21）`, via a local `WEEKDAY_NAMES` array keyed by `Dayjs.day()`, since the app never sets a global dayjs locale). The clock-in/out inputs changed from MUI `DateTimePicker` to `TimePicker` (format `HH:mm`) since each row is now pinned to a fixed `row.day`; a `mergeTimeWithDay` helper reconstructs the full `Dayjs` value from the picked hour/minute plus `row.day` so the date can't drift. Clock-out keeps `minTime` bound to clock-in.
- `updateClockTimes` (`backend/src/services/businessTripService.ts`) now reuses the extracted `parseClockTimes()` helper (pure refactor, no behavior change).

## [1.12.0] - 2026-09-15 - Business-Trip & Official-Business Timelines, Leave Rejection States

**Author**: Randy Lin

### Added

- `getBusinessTripApprovalStages()` (`services/businessTripService.ts`): builds the 建立→主管簽核→人事審核 stage sequence (only one review stage — no substitute/witness) for the shared `ApprovalTimelineModal`. Wired into `BusinessTripTab.tsx`/`ApproveBusinessTripList.tsx` — status chip is clickable, with `managerNames`/`approvedByNames` caches and an async `handleStatusClick` that resolves a fallback manager via `employeeAPI.getByEmpID` while `manager` is still null.
- `getOfficialBusinessApprovalStages()` (`services/officialBusinessService.ts`): same 建立→主管簽核→人事審核 pattern, keyed off `applicant`/`applicantName` since `OfficialBusinessRequest` names those fields differently. Wired into `OfficialBusinessTab.tsx`/`ApproveOfficialBusinessTab.tsx` with the same clickable-chip/timeline-modal/manager-fallback support.

### Changed

- Business-trip and official-business 狀態 chips now split the same way leave/post-clock already do: 主管審核中 (pending manager) / 主管拒絕 (manager rejected, still awaiting HR) / 待審核 (manager approved, awaiting HR) / 已核准 (manager approved) / 人事直接核准 (HR approved without the manager stage clearing) / 已拒絕 / 已取消.
- Leave's 狀態 chip (`ApproveLeaveList.tsx`/`AskLeaveTab.tsx`) now shows 代理人拒絕/主管拒絕 (red) instead of lumping a rejected substitute/manager stage into the 審核中 states.
- `ApproveLeaveList.tsx`: new `getEffectiveStatus()` folds a still-`created` request with a rejected substitute/manager stage into `rejected`. `fetchLeaveRequests` now fetches everything (bypassing the backend's raw `status` query param) and applies `getEffectiveStatus` client-side when the 待審核 or 已拒絕 sub-tab is selected, so a substitute/manager-rejected request shows under 已拒絕 instead of 待審核 even though its backend `status` stays `'created'` until HR's final decision. 已核准/全部 tabs are unaffected.

## [1.11.1] - 2026-09-15 - Approval Grid Column Sizing & 說明 Column

**Author**: Randy Lin

### Added

- `說明` column (`rejectionReason`) in `ApprovePostClockList.tsx` and `ApproveBusinessTripList.tsx`, placed after `代辦人` — matching the column `ApproveLeaveList.tsx`/`ApproveOfficialBusinessTab.tsx` already had. Both backend models already carry `rejectionReason` (`backend/src/models/PostClock.ts`, `BusinessTrip.ts`), so no backend change was needed.

### Changed

- Added `minWidth` to every column in the four HR approval grids (`ApprovePostClockList.tsx`, `ApproveBusinessTripList.tsx`, `ApproveLeaveList.tsx`, `ApproveOfficialBusinessTab.tsx`) so columns stop collapsing below a usable width on narrow viewports/many columns; the latter two already had `minWidth` on most columns, this fills in the remaining gaps (e.g. `applicant`/`applicantName` in `ApproveOfficialBusinessTab.tsx`).

## [1.11.0] - 2026-09-14 - Approval Timeline Shows Who & When

**Author**: Randy Lin

### Added

- `ApprovalTimelineModal.tsx`'s `ApprovalStage` gained optional `who`/`at` fields; each stage node now shows the actor ("empID name") and exact timestamp (`toLocaleString('zh-TW')`) beneath its label.
- `getLeaveApprovalStages()`/`getPostClockApprovalStages()` (`leaveService.ts`/`postClockService.ts`) take an optional `names: Record<empID, name>` map and populate `who`/`at` per stage: 建立 → requester + `createdAt`; 代理人簽核/證明人簽核 → substitute/witness + `substituteApproveAt`/`witnessApproveAt`; 主管簽核 → manager + `managerApproveAt`; 人事核准/拒絕/已抽單 → `approvedBy` + `updatedAt`.
- `AskLeaveTab.tsx`, `ApproveLeaveList.tsx`, `PostClockTab.tsx`, `ApprovePostClockList.tsx` added `managerNames`/`approvedByNames` caches (same batched `employeeAPI.getNameById` pattern as the existing `agentNames`/`substituteNames`/`witnessNames`), merged into the `names` map passed to the stage builders.
- `代理人` (substitute) column in `ApproveLeaveList.tsx`, placed before `代辦人`, resolved via a new `substituteNames` cache using the same batched lookup pattern.

### Changed

- `getLeaveApprovalStages()`/`getPostClockApprovalStages()` gained a third optional `fallbackManagerEmpID` param, used as `request.manager || fallbackManagerEmpID` for the 主管簽核 stage — `manager` is only set once a manager actually acts, so this still shows who is expected to sign while pending.
- `ApproveLeaveList.tsx`/`ApprovePostClockList.tsx`'s `handleStatusClick` is now async: when the clicked request's `manager` is null, it fetches the requester's `Employee` record (`employeeAPI.getByEmpID`) and uses `employee.manager` as the fallback, resolving/caching that manager's name into `managerNames`.

## [1.10.0] - 2026-09-14 - Agent-Apply Replaces Create-and-Auto-Approve

**Author**: Randy Lin

### Changed

- Renamed the hrMode "新增並核准" (create-and-auto-approve) feature to "代理申請" across all 4 request types (leave, post-clock, business-trip, official-business) — the HR review-grid trigger button and each `*RequestModal.tsx`'s dialog title/submit button now read 代理申請.
- hrMode no longer auto-approves immediately after create: removed the `xxxAPI.approve()` call that used to follow `xxxAPI.create()` in `LeaveRequestModal.tsx`, `PostClockRequestModal.tsx`, `BusinessTripRequestModal.tsx`, and `OfficialBusinessRequestModal.tsx`. An HR/Admin-created request on someone's behalf (still tagged with `agent`) now goes through the normal approval workflow (substitute/witness → manager → HR) instead of being force-approved on the spot, so manager review works correctly for these requests too.
- `OfficialBusinessRequestModal.tsx`: removed the hrMode-only requirement to fill in the return time (`endTime`) up front — that only existed because hrMode used to auto-approve immediately; `endTime` is now optional in both modes, same as a normal request.

## [1.9.0] - 2026-09-11 - Pending-Approval Badge Counts

**Author**: Randy Lin

### Added

- `AppLayout.tsx`'s 審核中心 sidebar menu now shows pending-request counts: a `Badge` on the parent item's icon (sum of all visible sub-items) and a `Chip` next to each sub-item — 代理審核 (`leaveAPI.getPendingSubstitute`), 證明審核 (`postClockAPI.getPendingWitness`), 主管審核 (`approvalAPI.getPendingManagerAll`, already aggregated across all 4 modules), and, for HR/Admin only, 請假審核/補單審核/因公免刷卡審核/外出審核 (each module's `getAll('created')`).
- Counts are refetched whenever the route changes, so approving/rejecting a request updates the badges after navigating back to 審核中心.

## [1.8.0] - 2026-09-11 - Post-Clock Approval Timeline & Status Labels

**Author**: Randy Lin

### Added

- `getPostClockApprovalStages()` (`services/postClockService.ts`): builds the 建立→證明人簽核→主管簽核→人事核准 stage sequence for the shared `ApprovalTimelineModal` (introduced in 1.7.0 for leave), from a post-clock request's witness/manager/status fields.
- Clicking the 狀態 chip in `PostClockTab.tsx`/`ApprovePostClockList.tsx` opens the timeline for that post-clock request.

### Changed

- Post-clock 狀態 chip now reflects the in-progress stage instead of a flat 待審核: 證明人審核中 / 主管審核中 / 審核中 (both stages cleared, awaiting HR) / 已核准 / 人事直接核准 (light green, HR approved without both stages clearing).

## [1.7.0] - 2026-09-10 - Approval Timeline Modal & Leave Status Labels

**Author**: Randy Lin

### Added

- `ApprovalTimelineModal` (`components/common`): a reusable 建立→...→結果 horizontal progress timeline (green/red/gray nodes and connectors) for any multi-stage approval flow; leave's 代理人/主管/人事 stages are the first consumer via `getLeaveApprovalStages()`.
- Clicking the 狀態 chip in `AskLeaveTab.tsx`/`ApproveLeaveList.tsx` opens the timeline for that leave request.

### Changed

- Leave 狀態 chip now reflects the in-progress stage instead of a flat 待審核: 代理人審核中 / 主管審核中 / 待審核 (both stages cleared, awaiting HR) / 已核准 / 人事直接核准 (light green, HR approved without both stages clearing).

## [1.6.1] - 2026-09-10 - Show Post-Clock Witness Name

**Author**: Randy Lin

### Added

- 證明人 column (resolved to the employee's name) in `PostClockTab.tsx` (own requests) and `ApprovePostClockList.tsx` (HR/Admin review grid).

## [1.6.0] - 2026-09-10 - Post-Clock Witness Review Stage

**Author**: Randy Lin

### Added

- Post-clock requests now require a 證明人 (witness, any active employee except the requester), chosen on the request form like leave's 代理人.
- New 證明審核 stage: `witnessApproveStatus`/`witnessMemo`/`witnessApproveAt` on `PostClock`, `PUT`/`GET /api/postclock/:id/witness-approve|reject`, `/pending/witness`, and a `證明審核` tab in 審核中心 (visible to all employees).
- Manager review for post-clock now requires the witness to approve first (400 `請先完成證明人審核`), mirroring leave's substitute→manager gate; HR/Admin's override prompt now also checks witness status.

## [1.5.0] - 2026-09-09 - Supporting-File Upload/Delete for Remaining Approval Tabs

**Author**: Randy Lin

### Added

- `PUT`/`DELETE /api/{businesstrip,postclock,officialbusiness}/:id/supporting-info` (HR/Admin only): same append/remove-one-file endpoints already available for leave, now added to the other three request types.
- 補單審核, 因公免刷卡審核, and 外出審核's 佐證資料/相關資料 dialogs now use `FilePreviewDialog`'s `onUpload`/`onDelete` to backfill or remove files, matching 請假審核.

## [1.4.0] - 2026-09-09 - Delete Leave Supporting Files

**Author**: Randy Lin

### Added

- `DELETE /api/leave/:id/supporting-info` (HR/Admin only): removes a single file from a leave request's `supportingInfo`, the delete counterpart to the existing upload endpoint used during the migration catch-up window.
- `FilePreviewDialog` gained an optional `onDelete` prop, adding a per-file delete button (with a confirm prompt); wired into 請假審核's 佐證資料 dialog alongside the existing upload button.

## [1.3.0] - 2026-08-28 - Business Trip Clock-In/Out Tracking

**Author**: Randy Lin

### Added

- `BusinessTrip.clockTimes`: a per-day `{ clockIn, clockOut }` array recording actual attendance during a business trip, defaulted on creation from `constants.ts`'s working-time schedule (real trip start/end on the first/last day, standard work hours in between).
- `PUT /api/businesstrip/:id/clock-times`: lets the employee record/adjust their clock times at any time, even after the trip is approved (blocked only once rejected/cancelled).
- New `填寫/修改出差期間上下班時間` button and `BusinessTripClockTimesModal` in 因公免刷卡申請, one editable time pair per day; auto-initializes per-day defaults client-side for older trips that predate this field.

### Changed

- Attendance aggregation now prefers a business trip's recorded `clockTimes` over the previous computed-segment estimate when available.

## [1.2.3] - 2026-08-28 - Substitute Availability Checks

**Author**: Randy Lin

### Added

- Leave creation now rejects the request (409) if the requester is currently committed as someone else's substitute during an overlapping window, or if the chosen substitute already has an overlapping leave of their own — both checked with `dayjs` in `LeaveService.checkSubstituteAvailability` / `checkSubstituteIsFree`.
- Generated leave request DOCX now includes the substitute's name.

### Changed

- 代理人 (substitute) picker is no longer restricted to the requester's own department — any active employee can be chosen.

## [1.2.2] - 2026-08-27 - HR Memo on HR-Created Requests

**Author**: Randy Lin

### Added

- HR-created (hrMode) leave, business-trip, post-clock, and official-business requests can now record an optional "說明" note, positioned right before that modal's own reason/purpose field — reusing the existing `rejectionReason` field (already repurposed as a general HR memo, not strictly a rejection reason) rather than adding a new column.
- The memo shows as a tooltip on the 代辦人 column in the 4 HR approval grids; the employee's own request tabs already surfaced `rejectionReason` there.

## [1.2.1] - 2026-08-27 - Track HR-Created Requests

**Author**: Randy Lin

### Added

- `agent` field on leave, business-trip, post-clock, and official-business requests: records which HR/admin created (and auto-approved) the request on an employee's behalf via hrMode.
- The employee's own request tabs show "代辦人: {name}" in the 說明 column; the 4 HR approval grids show a new 代辦人 column.

## [1.2.0] - 2026-08-26 - Manager Assignment & Approval Refinements

**Author**: Randy Lin

### Added

- `Employee.manager` field: a designated manager (empID) per employee, editable in the employee edit dialog and shown as a 主管 column in 員工管理.
- `GET /api/constants` endpoint exposing `backend/src/constants.ts`'s working-time schedule to the frontend.
- 補單原因 radio-button reasons (with an "其他" free-text option) and a policy reminder note in the post-clock request form.
- `FilePreviewDialog` gained an optional `memo` note and `onUpload` control, used on 請假審核's 佐證資料 dialog to backfill missing files during the system-migration window; 主管審核's grid now shows an 附件 column too.

### Changed

- Manager-approve/reject and pending-manager queries (leave, business-trip, post-clock, official-business) now authorize via the requester matching the request-owner's `Employee.manager`, replacing the old department+role('manager') match; 主管審核 is now visible to every employee rather than gated by role.
- Cross-day business-trip attendance now bounds each day's clock-in/out to that day's own segment instead of the trip's overall start/end.

## [1.1.0] - 2026-08-21 - Substitute & Manager Approval Stages

**Author**: Randy Lin

### Added

- Substitute (代理) and manager (主管) approval stages ahead of the existing HR/Admin decision, for leave, business-trip, post-clock, and official-business requests.
- `代理審核` / `主管審核` tabs in 審核中心, visible to all employees; the 4 existing tabs stay HR/Admin-only.
- Required 代理人 (substitute) picker on the leave request form, filtered to the requester's department.
- New `substitute-approve/reject`, `manager-approve/reject`, and `pending/*` endpoints per module, plus aggregated `GET /api/approvals/pending-manager`.

### Changed

- HR/Admin approve/reject now shows a confirmation prompt when the substitute/manager stage hasn't cleared, but still proceeds unchanged once confirmed.
- Employee edit dialog: 主管 (manager) role is selectable again.

## [1.0.1] - 2026-08-03 - Rebuild Employee Attendance Records

**Author**: Randy Lin

### Added

- 「重建出勤紀錄」 button in the employee edit dialog: rebuilds attendance from hire date (bounded by `SYSTEM_START_DATE`) to today — creates missing working-day records (skipping weekends/national holidays) and re-imports the employee's swipe records from the saveData files.
- `POST /api/attendance/employee/:empID/recreate` endpoint (admin/HR only) backed by `attendanceService.recreateEmployeeAttendance()`.
- `SYSTEM_START_DATE` environment variable (`config.systemStartTime`), wired into `.env.example` and `docker-compose.yml`.

### Changed

- Extracted shared swipe-record apply logic (`applyParsedRecord()`) out of `importSaveDataFile()` in `attendanceService`, reused by the rebuild flow.
- Renamed `constants.ts` export `CONFIG` to `CONST`.

## [1.0.0] - 2026-07-31 - HRMS INIT with basic functionality

**Author**: Randy Lin

### Added

- `backend/src/constants.ts`: centralized `CONFIG` for working-time schedule (work/lunch hours, standard half-day minutes).
- `backend/src/types.ts`: shared working-time calc types (`WorkingTimeMode`, `CalcOptions`, `WorkingDurationResult`, `DailyResult`, `WorkingSchedule`).
- `holidayService.getHolidaysStringByDateRange()`: returns holiday date strings (`YYYY-MM-DD`) within a range.
- `calcWorkingDurationHelper()`: loads holidays for the range and calculates duration in `Standardized` mode.
- `CheckLeaveBalance` response now includes `remainingHours` and `requestedHours` (`CheckLeaveBalanceRes`).

### Changed

- Rewrote `workingTimeCalcService` around `WorkingTimeMode.Physical` / `Standardized` modes; result renamed to `workingMinutes` / `breakMinutes` / `outsideWorkingMinutes` / `holidayMinutes`.
- Leave, return-Taiwan leave, and balance calculations now exclude national holidays (previously weekends only) via the new helper.
- `util` submodule (backend & frontend): added `isWorkingDay()` and `getOverlapMinutes()` shared utilities.
- Moved frontend types from `src/types/index.ts` to `src/types.ts`.

### Removed

- Frontend local `workingTimeCalcService.ts` and the commented-out client-side leave balance check in `LeaveRequestModal` (balance is now validated by the backend API only).
- Unused `calcWorkDuration()` in `attendanceService` and obsolete `workingTimeCalcService.test.ts.old`.
