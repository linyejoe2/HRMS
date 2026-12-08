import { describe, it, expect, vi } from 'vitest';
import { OfficialBusinessRequest } from '../types';
import {
  SYSTEM_APPROVER,
  employeeApproverIDs,
  getSystemReviewState,
  isSystemApprover,
  latestAutoApprovedAt,
  matchesSystemReviewFilter
} from './systemApprover';
import { getOfficialBusinessApprovalStages } from '../services/officialBusinessService';
import { resolveHrSignature } from './docxSignature';

const MANAGER_AT = '2026-12-08T02:00:00.000Z';
const SYSTEM_AT = '2026-12-08T02:01:30.000Z';

const request = (overrides: Partial<OfficialBusinessRequest> = {}): OfficialBusinessRequest => ({
  _id: 'ob1',
  sequenceNumber: 31,
  applicant: 'E001',
  applicantName: '王小明',
  empIDs: ['E001'],
  participantNames: ['王小明'],
  licensePlate: '',
  startTime: '2026-12-08T01:00:00.000Z',
  purpose: '拜訪客戶',
  status: 'approved',
  department: 'D1',
  manager: 'M001',
  managerApproveStatus: 'approved',
  managerApproveAt: MANAGER_AT,
  approvedBy: SYSTEM_APPROVER,
  approvedAt: SYSTEM_AT,
  autoApprovedAt: SYSTEM_AT,
  createdAt: '2026-12-08T00:30:00.000Z',
  updatedAt: SYSTEM_AT,
  ...overrides
});

describe('system approver helpers', () => {
  it('recognises the system approver and never looks it up as an employee', () => {
    expect(isSystemApprover(SYSTEM_APPROVER)).toBe(true);
    expect(isSystemApprover('HR01')).toBe(false);
    expect(isSystemApprover(undefined)).toBe(false);
    expect(employeeApproverIDs(['HR01', SYSTEM_APPROVER, undefined, 'HR01', 'M001'])).toEqual(['HR01', 'M001']);
  });

  it('tells a still-system-approved request from an HR override or a withdrawal', () => {
    expect(getSystemReviewState(request())).toBe('system');
    expect(getSystemReviewState(request({ approvedBy: 'HR01' }))).toBe('hrApproved');
    expect(getSystemReviewState(request({ status: 'rejected', approvedBy: 'HR01' }))).toBe('hrRejected');
    expect(getSystemReviewState(request({ status: 'cancel', approvedBy: 'E001' }))).toBe('cancelled');
  });

  it('filters the 系統自動審核 list into 未覆核 / 已覆核 / 全部', () => {
    const rows = [
      request({ sequenceNumber: 1 }),
      request({ sequenceNumber: 2, approvedBy: 'HR01' }),
      request({ sequenceNumber: 3, status: 'rejected', approvedBy: 'HR01' })
    ];
    const pick = (filter: 'pending' | 'reviewed' | 'all') =>
      rows.filter(row => matchesSystemReviewFilter(row, filter)).map(row => row.sequenceNumber);

    expect(pick('pending')).toEqual([1]);
    expect(pick('reviewed')).toEqual([2, 3]);
    expect(pick('all')).toEqual([1, 2, 3]);
  });

  it('marks the list seen up to its newest system approval (the 審核中心 badge)', () => {
    expect(latestAutoApprovedAt([
      request({ autoApprovedAt: '2026-12-08T02:01:30.000Z' }),
      request({ autoApprovedAt: '2026-12-08T09:15:00.000Z' }),
      request({ autoApprovedAt: undefined }),
      request({ autoApprovedAt: 'not a date' })
    ])).toBe('2026-12-08T09:15:00.000Z');
    expect(latestAutoApprovedAt([])).toBeUndefined();
    expect(latestAutoApprovedAt([request({ autoApprovedAt: undefined })])).toBeUndefined();
  });
});

describe('外出 approval timeline', () => {
  it('shows 系統核准 by 「系統」 at the system approval time', () => {
    const stages = getOfficialBusinessApprovalStages(request(), { M001: '陳經理' });

    expect(stages.map(stage => stage.label)).toEqual(['建立', '主管簽核', '系統核准']);
    expect(stages[2]).toMatchObject({ state: 'approved', who: '系統', at: SYSTEM_AT });
    expect(stages[1]).toMatchObject({ who: 'M001 陳經理', at: MANAGER_AT });
  });

  it('keeps the system step and labels an HR override as 覆核', () => {
    const rejected = getOfficialBusinessApprovalStages(
      request({ status: 'rejected', approvedBy: 'HR01', updatedAt: '2026-12-08T05:00:00.000Z' }),
      { HR01: '林人事' }
    );
    expect(rejected.slice(2)).toEqual([
      { label: '系統核准', state: 'approved', who: '系統', at: SYSTEM_AT },
      { label: '人事覆核拒絕', state: 'rejected', who: 'HR01 林人事', at: '2026-12-08T05:00:00.000Z' }
    ]);

    const reapproved = getOfficialBusinessApprovalStages(
      request({ approvedBy: 'HR01', approvedAt: '2026-12-08T06:00:00.000Z' }),
      { HR01: '林人事' }
    );
    expect(reapproved.slice(2).map(stage => `${stage.label}|${stage.who}|${stage.at}`)).toEqual([
      `系統核准|系統|${SYSTEM_AT}`,
      '人事覆核核准|HR01 林人事|2026-12-08T06:00:00.000Z'
    ]);
  });

  it('is unchanged for a request HR approved directly', () => {
    const stages = getOfficialBusinessApprovalStages(
      request({ approvedBy: 'HR01', autoApprovedAt: undefined, approvedAt: '2026-12-08T03:00:00.000Z' }),
      { HR01: '林人事' }
    );
    expect(stages.slice(2)).toEqual([{ label: '人事核准', state: 'approved', who: 'HR01 林人事', at: '2026-12-08T03:00:00.000Z' }]);
  });
});

describe('DOCX 人事 signature', () => {
  it('signs a system approval as 「系統」 with its time, without an employee lookup', async () => {
    const getNameById = vi.fn();
    await expect(resolveHrSignature(request(), { getNameById })).resolves.toBe('系統\n2026/12/08 10:01');
    expect(getNameById).not.toHaveBeenCalled();
  });
});
