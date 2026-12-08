import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';
import { ApproveStatus } from '../types';
import { SYSTEM_APPROVER_NAME, isSystemApprover } from './systemApprover';

dayjs.extend(utc);
dayjs.extend(timezone);

export interface SignatureLookup {
  getManagerEmpID: (empID: string) => Promise<string | undefined>;
  getNameById: (empID: string) => Promise<string>;
}

export const formatSignedAt = (signedAt?: string): string =>
  signedAt ? dayjs(signedAt).tz('Asia/Taipei').format('YYYY/MM/DD HH:mm') : '';

export const formatSignature = (name: string, signedAt?: string): string => {
  if (!name) return '';
  const time = formatSignedAt(signedAt);
  return time ? `${name}\n${time}` : name;
};

// Substitute / witness: name always shown, signing time only once they've approved.
export const resolveReviewerSignature = async (
  reviewerEmpID: string | undefined,
  approveStatus: ApproveStatus | undefined,
  approveAt: string | undefined,
  lookup: Pick<SignatureLookup, 'getNameById'>
): Promise<string> => {
  if (!reviewerEmpID) return '';
  const name = await lookup.getNameById(reviewerEmpID);
  return formatSignature(name, approveStatus === 'approved' ? approveAt : undefined);
};

// Resolved from the requester's assigned manager (Employee.manager), not request.manager,
// which is only set once a manager has acted.
export const resolveManagerSignature = async (
  request: { managerApproveStatus?: ApproveStatus; managerApproveAt?: string },
  requesterEmpID: string,
  lookup: SignatureLookup
): Promise<string> => {
  if (request.managerApproveStatus !== 'approved') return '';
  const managerEmpID = await lookup.getManagerEmpID(requesterEmpID);
  if (!managerEmpID) return '';
  return formatSignature(await lookup.getNameById(managerEmpID), request.managerApproveAt);
};

// approvedBy is also overwritten on reject/cancel, so only trust it when the request is approved.
// A system approval (外出) signs as 「系統」 without an employee lookup.
export const resolveHrSignature = async (
  request: { status: string; approvedBy?: string; approvedAt?: string },
  lookup: Pick<SignatureLookup, 'getNameById'>
): Promise<string> => {
  if (request.status !== 'approved' || !request.approvedBy) return '';
  const name = isSystemApprover(request.approvedBy) ? SYSTEM_APPROVER_NAME : await lookup.getNameById(request.approvedBy);
  return formatSignature(name, request.approvedAt);
};
