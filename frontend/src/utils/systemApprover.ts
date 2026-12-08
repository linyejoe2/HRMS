import { OfficialBusinessRequest } from '../types';

// 外出's 人事審核 can be approved by the system (1–2 minutes after the manager approves).
// The backend then stores approvedBy = 'system', which is not an employee: show it as
// 「系統」 and never look it up as an empID.

export const SYSTEM_APPROVER = 'system';
export const SYSTEM_APPROVER_NAME = '系統';

export const isSystemApprover = (empID?: string): boolean => empID === SYSTEM_APPROVER;

/** Distinct approver empIDs that are real employees (whose names can be looked up). */
export const employeeApproverIDs = (empIDs: (string | undefined)[]): string[] =>
  Array.from(new Set(empIDs.filter((empID): empID is string => !!empID && !isSystemApprover(empID))));

/** Where a system-approved request stands now. */
export type SystemReviewState = 'system' | 'hrApproved' | 'hrRejected' | 'cancelled';

export const getSystemReviewState = (request: Pick<OfficialBusinessRequest, 'status' | 'approvedBy'>): SystemReviewState => {
  if (request.status === 'cancel') return 'cancelled';
  if (request.status === 'rejected') return 'hrRejected';
  return isSystemApprover(request.approvedBy) ? 'system' : 'hrApproved';
};

export const SYSTEM_REVIEW_LABELS: Record<SystemReviewState, string> = {
  system: '系統核准（未覆核）',
  hrApproved: '人事覆核核准',
  hrRejected: '人事覆核拒絕',
  cancelled: '已抽單'
};

/**
 * The newest system-approval time among `requests` (ISO string), or undefined if none.
 * Viewing the 系統自動審核 list marks approvals up to this as seen, so one that
 * lands after the list loaded still shows on the 審核中心 badge.
 */
export const latestAutoApprovedAt = (requests: Pick<OfficialBusinessRequest, 'autoApprovedAt'>[]): string | undefined => {
  let latest: number | undefined;
  for (const { autoApprovedAt } of requests) {
    const time = autoApprovedAt ? new Date(autoApprovedAt).getTime() : NaN;
    if (!Number.isNaN(time) && (latest === undefined || time > latest)) latest = time;
  }
  return latest === undefined ? undefined : new Date(latest).toISOString();
};

/** 系統自動審核 list filter: 'pending' = still only system-approved, 'reviewed' = HR acted since (or withdrawn). */
export type SystemReviewFilter = 'pending' | 'reviewed' | 'all';

export const matchesSystemReviewFilter = (
  request: Pick<OfficialBusinessRequest, 'status' | 'approvedBy'>,
  filter: SystemReviewFilter
): boolean => {
  if (filter === 'all') return true;
  const isPending = getSystemReviewState(request) === 'system';
  return filter === 'pending' ? isPending : !isPending;
};
