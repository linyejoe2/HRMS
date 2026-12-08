import { Employee, OfficialBusiness } from '../models';
import {
  OFFICIAL_BUSINESS_AUTO_APPROVE_DELAY_MS,
  OfficialBusinessService,
  SYSTEM_APPROVER
} from './officialBusinessService';
import { scheduledJobService } from './scheduledJobService';

const fakeRequest = (overrides: Record<string, unknown> = {}) => {
  const doc: Record<string, any> = {
    applicant: 'E001',
    status: 'created',
    managerApproveStatus: 'pending',
    supportingInfo: [],
    ...overrides
  };
  doc.save = jest.fn().mockImplementation(async () => doc);
  return doc;
};

const mockFindById = (doc: Record<string, any>) => jest.spyOn(OfficialBusiness, 'findById').mockResolvedValue(doc as never);

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('manager approval schedules the system 人事審核', () => {
  it('sets autoApproveDueAt to the manager approval time plus the delay', async () => {
    jest.useFakeTimers({ now: new Date('2026-12-08T02:00:00.000Z'), doNotFake: ['nextTick', 'setImmediate'] });
    const doc = fakeRequest();
    mockFindById(doc);
    jest.spyOn(Employee, 'findOne').mockResolvedValue({ empID: 'E001', manager: 'M001' } as never);

    await OfficialBusinessService.managerApproveOfficialBusinessRequest('ob1', 'M001', '同意');

    expect(doc.managerApproveStatus).toBe('approved');
    expect(doc.managerApproveAt).toEqual(new Date('2026-12-08T02:00:00.000Z'));
    expect(doc.autoApproveDueAt).toEqual(new Date(Date.parse('2026-12-08T02:00:00.000Z') + OFFICIAL_BUSINESS_AUTO_APPROVE_DELAY_MS));
    expect(OFFICIAL_BUSINESS_AUTO_APPROVE_DELAY_MS).toBeGreaterThan(0);
    // still waiting on 人事 until the sweep runs
    expect(doc.status).toBe('created');
    expect(doc.approvedBy).toBeUndefined();
  });

  it('does not schedule anything when the manager rejects', async () => {
    const doc = fakeRequest();
    mockFindById(doc);
    jest.spyOn(Employee, 'findOne').mockResolvedValue({ empID: 'E001', manager: 'M001' } as never);

    await OfficialBusinessService.managerRejectOfficialBusinessRequest('ob1', 'M001', '不同意');

    expect(doc.autoApproveDueAt).toBeUndefined();
  });
});

describe('autoApproveDueOfficialBusinessRequests', () => {
  it('approves only due, manager-approved, still-pending requests as 系統 in one atomic update', async () => {
    const now = new Date('2026-12-08T02:01:30.000Z');
    const updateMany = jest.spyOn(OfficialBusiness, 'updateMany').mockResolvedValue({ modifiedCount: 2 } as never);

    await expect(OfficialBusinessService.autoApproveDueOfficialBusinessRequests(now)).resolves.toBe(2);

    expect(updateMany).toHaveBeenCalledWith(
      { status: 'created', managerApproveStatus: 'approved', autoApproveDueAt: { $lte: now } },
      {
        $set: { status: 'approved', approvedBy: SYSTEM_APPROVER, approvedAt: now, autoApprovedAt: now },
        $unset: { autoApproveDueAt: 1 }
      }
    );
  });

  it('the scheduled sweep reports the count and surfaces a database error to the scheduler', async () => {
    const updateMany = jest.spyOn(OfficialBusiness, 'updateMany').mockResolvedValueOnce({ modifiedCount: 1 } as never);
    jest.spyOn(console, 'log').mockImplementation(() => {});

    await expect(scheduledJobService.runOfficialBusinessAutoApprove(new Date())).resolves.toEqual({ skipped: false, result: 1 });

    updateMany.mockRejectedValueOnce(new Error('db down'));
    await expect(scheduledJobService.runOfficialBusinessAutoApprove(new Date())).rejects.toThrow('db down');
    // a failed run does not block the next trigger
    expect(scheduledJobService.isRunning('officialBusinessAutoApprove')).toBe(false);
  });
});

describe('HR override of a system-approved request', () => {
  const systemApproved = () =>
    fakeRequest({
      status: 'approved',
      managerApproveStatus: 'approved',
      approvedBy: SYSTEM_APPROVER,
      approvedAt: new Date('2026-12-08T02:01:30.000Z'),
      autoApprovedAt: new Date('2026-12-08T02:01:30.000Z')
    });

  it('HR can reject it; the system-approval record stays for 審核中心', async () => {
    const doc = systemApproved();
    mockFindById(doc);

    await OfficialBusinessService.rejectOfficialBusinessRequest('ob1', '未附派車單', 'HR01');

    expect(doc).toMatchObject({ status: 'rejected', approvedBy: 'HR01', rejectionReason: '未附派車單' });
    expect(doc.autoApprovedAt).toEqual(new Date('2026-12-08T02:01:30.000Z'));
  });

  it('HR can re-approve it, signing as themselves', async () => {
    const doc = systemApproved();
    mockFindById(doc);

    await OfficialBusinessService.approveOfficialBusinessRequest('ob1', 'HR01');

    expect(doc.approvedBy).toBe('HR01');
    expect(doc.approvedAt.getTime()).toBeGreaterThan(new Date('2026-12-08T02:01:30.000Z').getTime());
    expect(doc.autoApprovedAt).toEqual(new Date('2026-12-08T02:01:30.000Z'));
  });

  it('an HR decision before the delay cancels the scheduled system approval', async () => {
    const doc = fakeRequest({ managerApproveStatus: 'approved', autoApproveDueAt: new Date('2026-12-08T02:01:00.000Z') });
    mockFindById(doc);

    await OfficialBusinessService.approveOfficialBusinessRequest('ob1', 'HR01');

    expect(doc.autoApproveDueAt).toBeUndefined();
    expect(doc.autoApprovedAt).toBeUndefined();
  });

  it('lists system-approved requests (overridden or not), newest 編號 first', async () => {
    const sort = jest.fn().mockResolvedValue([]);
    const find = jest.spyOn(OfficialBusiness, 'find').mockReturnValue({ sort } as never);

    await OfficialBusinessService.getSystemApprovedOfficialBusinessRequests();

    expect(find).toHaveBeenCalledWith({ autoApprovedAt: { $exists: true } });
    expect(sort).toHaveBeenCalledWith({ sequenceNumber: -1 });
  });
});

describe('審核中心 badge: unseen system approvals per HR/Admin', () => {
  const mockViewer = (systemApprovedSeenAt?: Date) =>
    jest.spyOn(Employee, 'findOne').mockReturnValue({ select: jest.fn().mockResolvedValue({ empID: 'HR01', systemApprovedSeenAt }) } as never);

  it('counts not-overridden system approvals newer than what this user last saw', async () => {
    const seenAt = new Date('2026-12-08T02:01:30.000Z');
    mockViewer(seenAt);
    const count = jest.spyOn(OfficialBusiness, 'countDocuments').mockResolvedValue(3 as never);

    await expect(OfficialBusinessService.countUnseenSystemApprovedOfficialBusinessRequests('HR01')).resolves.toBe(3);
    expect(Employee.findOne).toHaveBeenCalledWith({ empID: 'HR01' });
    expect(count).toHaveBeenCalledWith({ status: 'approved', approvedBy: SYSTEM_APPROVER, autoApprovedAt: { $gt: seenAt } });
  });

  it('counts every not-overridden system approval for a user who never opened the list', async () => {
    mockViewer(undefined);
    const count = jest.spyOn(OfficialBusiness, 'countDocuments').mockResolvedValue(1 as never);

    await OfficialBusinessService.countUnseenSystemApprovedOfficialBusinessRequests('HR01');
    expect(count).toHaveBeenCalledWith({ status: 'approved', approvedBy: SYSTEM_APPROVER, autoApprovedAt: { $exists: true } });
  });

  it('marks seen only forward, never past now, and rejects a bad date', async () => {
    jest.useFakeTimers({ now: new Date('2026-12-08T03:00:00.000Z'), doNotFake: ['nextTick', 'setImmediate'] });
    const updateOne = jest.spyOn(Employee, 'updateOne').mockResolvedValue({} as never);

    await OfficialBusinessService.markSystemApprovedOfficialBusinessSeen('HR01', new Date('2026-12-08T02:01:30.000Z'));
    expect(updateOne).toHaveBeenLastCalledWith({ empID: 'HR01' }, { $max: { systemApprovedSeenAt: new Date('2026-12-08T02:01:30.000Z') } });

    await OfficialBusinessService.markSystemApprovedOfficialBusinessSeen('HR01', new Date('2027-01-01T00:00:00.000Z'));
    expect(updateOne).toHaveBeenLastCalledWith({ empID: 'HR01' }, { $max: { systemApprovedSeenAt: new Date('2026-12-08T03:00:00.000Z') } });

    await expect(OfficialBusinessService.markSystemApprovedOfficialBusinessSeen('HR01', new Date('nope'))).rejects.toMatchObject({ statusCode: 400 });
    expect(updateOne).toHaveBeenCalledTimes(2);
  });
});
