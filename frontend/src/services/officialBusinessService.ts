import { OfficialBusinessRequest, ApproveStatus } from '../types';
import type { ApprovalStage, ApprovalStageState } from '../components/common/ApprovalTimelineModal';
import { SYSTEM_APPROVER_NAME, isSystemApprover } from '../utils/systemApprover';

const toStageState = (status: ApproveStatus): ApprovalStageState =>
  status === 'approved' ? 'approved' : status === 'rejected' ? 'rejected' : 'pending';

// "empID name" for display, e.g. "A540 林承慶"; falls back to just the empID if the
// name hasn't been resolved yet. The system approver shows as 「系統」.
const formatWho = (empID: string | undefined, names: Record<string, string>): string | undefined => {
  if (isSystemApprover(empID)) return SYSTEM_APPROVER_NAME;
  return empID ? [empID, names[empID]].filter(Boolean).join(' ') : undefined;
};

// Builds the 建立 → 主管簽核 → 人事審核 stage sequence for the shared
// ApprovalTimelineModal, from an official-business request's manager/status fields.
// `names` resolves empID -> employee name for the manager/HR actors (the applicant's
// own name is already on the request). `manager` is only set once the manager
// actually acts, so `fallbackManagerEmpID` (the applicant's assigned Employee.manager)
// is used to still show who is expected to sign while pending.
export function getOfficialBusinessApprovalStages(
  request: OfficialBusinessRequest,
  names: Record<string, string> = {},
  fallbackManagerEmpID?: string
): ApprovalStage[] {
  const stages: ApprovalStage[] = [
    { label: '建立', state: 'approved', who: formatWho(request.applicant, { [request.applicant]: request.applicantName }), at: request.createdAt },
    { label: '主管簽核', state: toStageState(request.managerApproveStatus), who: formatWho(request.manager || fallbackManagerEmpID, names), at: request.managerApproveAt }
  ];

  // The system approved 人事審核; when HR has since acted, keep that step and label HR's as 覆核
  const systemApproved = !!request.autoApprovedAt;
  const overridden = systemApproved && !isSystemApprover(request.approvedBy);
  if (overridden) {
    stages.push({ label: '系統核准', state: 'approved', who: SYSTEM_APPROVER_NAME, at: request.autoApprovedAt });
  }

  switch (request.status) {
    case 'approved':
      stages.push({
        label: isSystemApprover(request.approvedBy) ? '系統核准' : overridden ? '人事覆核核准' : '人事核准',
        state: 'approved',
        who: formatWho(request.approvedBy, names),
        at: request.approvedAt ?? request.updatedAt
      });
      break;
    case 'rejected':
      stages.push({ label: overridden ? '人事覆核拒絕' : '人事拒絕', state: 'rejected', who: formatWho(request.approvedBy, names), at: request.updatedAt });
      break;
    case 'cancel':
      stages.push({ label: '已抽單', state: 'rejected', who: formatWho(request.approvedBy, names), at: request.updatedAt });
      break;
    default:
      stages.push({ label: '人事審核', state: 'pending' });
  }

  return stages;
}
