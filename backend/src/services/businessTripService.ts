import { BusinessTrip, IBusinessTrip, IBusinessTripClockTime, Employee } from '../models';
import { APIError } from '../middleware/errorHandler';
import { dayjsToTz, dayjsTz } from '../util/utility';

export interface ClockTimeRegistrationInput {
  date: string; // trip day, 'YYYY-MM-DD' in Asia/Taipei
  clockIn?: string | null;
  clockOut?: string | null;
}

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Validates the employee's 登記上下班時間 submission for one trip and converts it
 * to stored entries. Clock-in and clock-out are independent: either may be blank
 * (= not clocked). Days with neither are dropped, so an empty result is valid and
 * clears every registration.
 */
export function parseClockTimeRegistrations(
  entries: ClockTimeRegistrationInput[],
  tripStart: Date,
  tripEnd: Date
): IBusinessTripClockTime[] {
  if (!Array.isArray(entries)) {
    throw new APIError('上下班時間格式錯誤', 400);
  }

  const firstDay = dayjsToTz(tripStart).startOf('day');
  const lastDay = dayjsToTz(tripEnd).startOf('day');
  const seen = new Set<string>();
  const result: IBusinessTripClockTime[] = [];

  for (const entry of entries) {
    if (!entry || typeof entry.date !== 'string' || !DAY_KEY.test(entry.date)) {
      throw new APIError('上下班時間格式錯誤', 400);
    }
    const day = dayjsTz(entry.date).startOf('day');
    if (!day.isValid() || day.isBefore(firstDay) || day.isAfter(lastDay)) {
      throw new APIError(`${entry.date} 不在出差期間內`, 400);
    }
    if (seen.has(entry.date)) {
      throw new APIError(`${entry.date} 重複登記`, 400);
    }
    seen.add(entry.date);

    const parseSide = (value: string | null | undefined, label: string) => {
      if (!value) return undefined;
      const time = dayjsToTz(value);
      if (!time.isValid()) {
        throw new APIError(`${entry.date} ${label}格式錯誤`, 400);
      }
      if (!time.isSame(day, 'day')) {
        throw new APIError(`${entry.date} ${label}必須在當日`, 400);
      }
      return time;
    };
    const clockIn = parseSide(entry.clockIn, '上班時間');
    const clockOut = parseSide(entry.clockOut, '下班時間');

    if (clockIn && clockOut && !clockOut.isAfter(clockIn)) {
      throw new APIError(`${entry.date} 下班時間必須晚於上班時間`, 400);
    }
    if (!clockIn && !clockOut) continue;

    result.push({
      date: day.toDate(),
      ...(clockIn && { clockIn: clockIn.toDate() }),
      ...(clockOut && { clockOut: clockOut.toDate() })
    });
  }

  return result.sort((a, b) => a.date!.getTime() - b.date!.getTime());
}

export class BusinessTripService {
  static async createBusinessTripRequest(empID: string, businessTripData: {
    destination: string;
    contactPerson?: string;
    purpose: string;
    tripStart: string;
    tripEnd: string;
    transportation?: string;
    estimatedCost?: number;
    notes?: string;
    supportingInfo?: string[];
    agent?: string;
    rejectionReason?: string;
  }): Promise<IBusinessTrip> {
    const employee = await Employee.findOne({ empID, isActive: true });
    if (!employee) {
      throw new APIError('Employee not found', 404);
    }

    const tripStart = dayjsToTz(businessTripData.tripStart);
    const tripEnd = dayjsToTz(businessTripData.tripEnd);

    // Validate dates
    if (!tripEnd.isAfter(tripStart)) {
      throw new APIError('Trip end date must be after start date', 400);
    }

    const businessTrip = new BusinessTrip({
      empID,
      name: employee.name,
      department: employee.department || '',
      destination: businessTripData.destination,
      contactPerson: businessTripData.contactPerson,
      purpose: businessTripData.purpose,
      tripStart: tripStart.toDate(),
      tripEnd: tripEnd.toDate(),
      transportation: businessTripData.transportation,
      estimatedCost: businessTripData.estimatedCost,
      notes: businessTripData.notes,
      // Nothing is pre-filled: the employee registers each day's clock-in/out
      // later via updateClockTimes, and an unregistered side counts as no punch.
      clockTimes: [],
      clockTimesRegistered: true,
      supportingInfo: businessTripData.supportingInfo,
      status: 'created',
      agent: businessTripData.agent,
      rejectionReason: businessTripData.rejectionReason
    });

    const savedBusinessTrip = await businessTrip.save();

    return savedBusinessTrip;
  }

  /**
   * 登記上下班時間: the employee registers (or clears) each trip day's clock-in and
   * clock-out separately. The submission replaces all previous registrations.
   * Allowed while 'created' or 'approved'; blocked once rejected/cancelled since the
   * trip never happened. Saving also moves a legacy trip onto the registration rule.
   */
  static async updateClockTimes(
    businessTripId: string,
    requesterEmpID: string,
    clockTimes: ClockTimeRegistrationInput[]
  ): Promise<IBusinessTrip> {
    const businessTrip = await BusinessTrip.findById(businessTripId);
    if (!businessTrip) {
      throw new APIError('Business trip request not found', 404);
    }

    if (businessTrip.empID !== requesterEmpID) {
      throw new APIError('只有申請人可以修改此申請', 403);
    }

    if (businessTrip.status === 'rejected' || businessTrip.status === 'cancel') {
      throw new APIError('此申請已被拒絕或取消，無法修改上下班時間', 400);
    }

    businessTrip.clockTimes = parseClockTimeRegistrations(clockTimes, businessTrip.tripStart, businessTrip.tripEnd);
    businessTrip.clockTimesRegistered = true;

    return await businessTrip.save();
  }

  static async getBusinessTripRequestsByEmployee(empID: string): Promise<IBusinessTrip[]> {
    return await BusinessTrip.find({ empID, status: { $ne: 'cancel' } }).sort({ createdAt: -1 });
  }

  static async getAllBusinessTripRequests(status?: string): Promise<IBusinessTrip[]> {
    const query = status ? { status } : { status: { $ne: 'cancel' } };
    return await BusinessTrip.find(query).sort({ createdAt: -1 });
  }

  static async approveBusinessTripRequest(businessTripId: string, approvedBy: string, supportingInfo?: string[]): Promise<IBusinessTrip> {
    const businessTrip = await BusinessTrip.findById(businessTripId);
    if (!businessTrip) {
      throw new APIError('Business trip request not found', 404);
    }

    if (businessTrip.status !== 'created') {
      throw new APIError('Business trip request already processed', 400);
    }

    businessTrip.status = 'approved';
    businessTrip.approvedBy = approvedBy;
    businessTrip.approvedAt = new Date();

    // Append new supporting files if provided
    if (supportingInfo && supportingInfo.length > 0) {
      businessTrip.supportingInfo = [...(businessTrip.supportingInfo || []), ...supportingInfo];
    }

    const savedBusinessTrip = await businessTrip.save();

    return savedBusinessTrip;
  }

  static async rejectBusinessTripRequest(businessTripId: string, rejectionReason: string, rejectedBy: string, supportingInfo?: string[]): Promise<IBusinessTrip> {
    const businessTrip = await BusinessTrip.findById(businessTripId);
    if (!businessTrip) {
      throw new APIError('Business trip request not found', 404);
    }

    if (businessTrip.status !== 'created') {
      throw new APIError('Business trip request already processed', 400);
    }

    businessTrip.status = 'rejected';
    businessTrip.rejectionReason = rejectionReason;
    businessTrip.approvedBy = rejectedBy;

    // Append new supporting files if provided
    if (supportingInfo && supportingInfo.length > 0) {
      businessTrip.supportingInfo = [...(businessTrip.supportingInfo || []), ...supportingInfo];
    }

    return await businessTrip.save();
  }

  static async managerApproveBusinessTripRequest(businessTripId: string, requesterEmpID: string, memo?: string): Promise<IBusinessTrip> {
    const businessTrip = await BusinessTrip.findById(businessTripId);
    if (!businessTrip) {
      throw new APIError('Business trip request not found', 404);
    }
    const ownerEmployee = await Employee.findOne({ empID: businessTrip.empID });
    if (!ownerEmployee?.manager || ownerEmployee.manager !== requesterEmpID) {
      throw new APIError('無權限：您不是此申請人的主管', 403);
    }
    if (businessTrip.managerApproveStatus !== 'pending') {
      throw new APIError('此申請已完成主管審核', 400);
    }
    if (businessTrip.status !== 'created') {
      throw new APIError('此申請已被人事/管理員處理', 400);
    }

    businessTrip.manager = requesterEmpID;
    businessTrip.managerApproveStatus = 'approved';
    businessTrip.managerMemo = memo;
    businessTrip.managerApproveAt = new Date();

    return await businessTrip.save();
  }

  static async managerRejectBusinessTripRequest(businessTripId: string, requesterEmpID: string, memo: string): Promise<IBusinessTrip> {
    const businessTrip = await BusinessTrip.findById(businessTripId);
    if (!businessTrip) {
      throw new APIError('Business trip request not found', 404);
    }
    const ownerEmployee = await Employee.findOne({ empID: businessTrip.empID });
    if (!ownerEmployee?.manager || ownerEmployee.manager !== requesterEmpID) {
      throw new APIError('無權限：您不是此申請人的主管', 403);
    }
    if (businessTrip.managerApproveStatus !== 'pending') {
      throw new APIError('此申請已完成主管審核', 400);
    }
    if (businessTrip.status !== 'created') {
      throw new APIError('此申請已被人事/管理員處理', 400);
    }

    businessTrip.manager = requesterEmpID;
    businessTrip.managerApproveStatus = 'rejected';
    businessTrip.managerMemo = memo;
    businessTrip.managerApproveAt = new Date();

    return await businessTrip.save();
  }

  static async getPendingManagerBusinessTripRequests(managerEmpID: string): Promise<IBusinessTrip[]> {
    const managedEmpIDs = (await Employee.find({ manager: managerEmpID }).select('empID')).map(e => e.empID);
    if (managedEmpIDs.length === 0) return [];
    return await BusinessTrip.find({ empID: { $in: managedEmpIDs }, managerApproveStatus: 'pending', status: 'created' }).sort({ createdAt: -1 });
  }

  static async getBusinessTripRequestById(businessTripId: string): Promise<IBusinessTrip> {
    const businessTrip = await BusinessTrip.findById(businessTripId);
    if (!businessTrip) {
      throw new APIError('Business trip request not found', 404);
    }

    return businessTrip;
  }

  // Append supporting files to an existing business trip request, regardless of its
  // current status — used by HR/Admin to backfill missing documents.
  static async addBusinessTripSupportingInfo(businessTripId: string, filePaths: string[]): Promise<IBusinessTrip> {
    const businessTrip = await BusinessTrip.findById(businessTripId);
    if (!businessTrip) {
      throw new APIError('Business trip request not found', 404);
    }

    businessTrip.supportingInfo = [...(businessTrip.supportingInfo || []), ...filePaths];

    return await businessTrip.save();
  }

  // Remove a single supporting file from an existing business trip request.
  static async removeBusinessTripSupportingInfo(businessTripId: string, filePath: string): Promise<IBusinessTrip> {
    const businessTrip = await BusinessTrip.findById(businessTripId);
    if (!businessTrip) {
      throw new APIError('Business trip request not found', 404);
    }

    businessTrip.supportingInfo = (businessTrip.supportingInfo || []).filter(path => path !== filePath);

    return await businessTrip.save();
  }

  static async cancelBusinessTripRequest(businessTripId: string, cancelledBy: string, reason?: string): Promise<IBusinessTrip> {
    const businessTrip = await BusinessTrip.findById(businessTripId);
    if (!businessTrip) {
      throw new APIError('Business trip request not found', 404);
    }

    if (businessTrip.status === 'cancel') {
      throw new APIError('Business trip request already cancelled', 400);
    }

    // Allow cancelling from any state (created, approved, rejected) with reason
    businessTrip.status = 'cancel';
    businessTrip.approvedBy = cancelledBy;
    if (reason) {
      businessTrip.rejectionReason = reason; // Reuse rejectionReason field for cancel reason
    }

    return await businessTrip.save();
  }

  static async getCancelBusinessTripRequests(employeeID?: string): Promise<IBusinessTrip[]> {
    const query = employeeID
      ? { empID: employeeID, status: 'cancel' }
      : { status: 'cancel' };

    return await BusinessTrip.find(query).sort({ createdAt: -1 });
  }

  static async getBusinessTripRequestBySequenceNumber(sequenceNumber: number): Promise<IBusinessTrip> {
    const businessTrip = await BusinessTrip.findOne({ sequenceNumber });
    if (!businessTrip) {
      throw new APIError('Business trip request not found', 404);
    }

    return businessTrip;
  }
}
