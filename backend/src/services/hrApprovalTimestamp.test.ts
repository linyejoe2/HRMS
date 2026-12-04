import { Leave, BusinessTrip, PostClock } from '../models';
import { OfficialBusiness } from '../models/OfficialBusiness';
import { LeaveService } from './leaveService';
import { BusinessTripService } from './businessTripService';
import { OfficialBusinessService } from './officialBusinessService';
import { PostClockService } from './postClockService';

const NOW = new Date('2026-12-03T02:30:00.000Z');

const fakeDoc = (overrides: Record<string, unknown> = {}) => {
  const doc: Record<string, any> = { status: 'created', supportingInfo: [], ...overrides };
  doc.save = jest.fn().mockImplementation(async () => doc);
  return doc;
};

describe('HR approval stamps approvedAt', () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: NOW });
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('approveLeaveRequest records approver and approval time', async () => {
    const doc = fakeDoc();
    jest.spyOn(Leave, 'findById').mockResolvedValue(doc as never);
    jest.spyOn(LeaveService as any, 'checkLeaveRequestDidntRepeat').mockResolvedValue(true);

    const saved: any = await LeaveService.approveLeaveRequest('id', '', 'HR01');

    expect(saved).toMatchObject({ status: 'approved', approvedBy: 'HR01', approvedAt: NOW });
    expect(doc.save).toHaveBeenCalledTimes(1);
  });

  it('approveBusinessTripRequest records approver and approval time', async () => {
    const doc = fakeDoc();
    jest.spyOn(BusinessTrip, 'findById').mockResolvedValue(doc as never);

    const saved: any = await BusinessTripService.approveBusinessTripRequest('id', 'HR01');

    expect(saved).toMatchObject({ status: 'approved', approvedBy: 'HR01', approvedAt: NOW });
  });

  it('approveOfficialBusinessRequest records approver and approval time', async () => {
    const doc = fakeDoc();
    jest.spyOn(OfficialBusiness, 'findById').mockResolvedValue(doc as never);

    const saved: any = await OfficialBusinessService.approveOfficialBusinessRequest('id', 'HR01');

    expect(saved).toMatchObject({ status: 'approved', approvedBy: 'HR01', approvedAt: NOW });
  });

  it('approvePostClockRequest records approver and approval time', async () => {
    const doc = fakeDoc();
    jest.spyOn(PostClock, 'findById').mockResolvedValue(doc as never);

    const saved: any = await PostClockService.approvePostClockRequest('id', 'HR01');

    expect(saved).toMatchObject({ status: 'approved', approvedBy: 'HR01', approvedAt: NOW });
  });

  it('does not stamp approvedAt when a request was already processed', async () => {
    const doc = fakeDoc({ status: 'rejected' });
    jest.spyOn(PostClock, 'findById').mockResolvedValue(doc as never);

    await expect(PostClockService.approvePostClockRequest('id', 'HR01')).rejects.toThrow('already processed');
    expect(doc.approvedAt).toBeUndefined();
    expect(doc.save).not.toHaveBeenCalled();
  });
});
