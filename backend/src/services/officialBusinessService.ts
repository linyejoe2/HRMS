import { OfficialBusiness, IOfficialBusiness } from '../models/OfficialBusiness';
import { Employee } from '../models';
import { APIError } from '../middleware';

/** approvedBy value for a 人事審核 decided by the system (shown as 「系統」). */
export const SYSTEM_APPROVER = 'system';

/**
 * How long after the manager's approval the system approves the 人事審核 stage, so the
 * two signatures don't carry the same time. The ofelia scheduler triggers the sweep every
 * minute (ofelia.ini → POST /api/cron/officialbusiness/auto-approve), so the
 * actual system approval lands 1–2 minutes after the manager's.
 */
export const OFFICIAL_BUSINESS_AUTO_APPROVE_DELAY_MS = 60 * 1000;

export class OfficialBusinessService {
  /**
   * Create a new official business request
   */
  static async createOfficialBusinessRequest(
    applicant: string,
    officialBusinessData: {
      empIDs: string[];
      licensePlate: string;
      startTime: string;
      endTime?: string;
      purpose: string;
      supportingInfo?: string[];
      agent?: string;
      rejectionReason?: string;
    }
  ): Promise<IOfficialBusiness> {
    // Validate applicant exists and is active
    const applicantEmployee = await Employee.findOne({ empID: applicant, isActive: true });
    if (!applicantEmployee) {
      throw new APIError('申請人不存在或已停用', 404);
    }

    // Validate all participant employees exist
    const participants = await Employee.find({
      empID: { $in: officialBusinessData.empIDs },
      isActive: true
    });

    if (participants.length !== officialBusinessData.empIDs.length) {
      throw new APIError('部分參與人員不存在或已停用', 400);
    }

    // Validate time range - endTime is optional at creation time (may be filled in later)
    const startTime = new Date(officialBusinessData.startTime);
    const endTime = officialBusinessData.endTime ? new Date(officialBusinessData.endTime) : undefined;

    if (endTime && endTime <= startTime) {
      throw new APIError('返回時間必須晚於外出時間', 400);
    }

    // Create participant names array from employee data
    const participantNames = participants.map(emp => emp.name);

    // Create the official business request
    const officialBusiness = new OfficialBusiness({
      applicant,
      applicantName: applicantEmployee.name,
      empIDs: officialBusinessData.empIDs,
      participantNames,
      licensePlate: officialBusinessData.licensePlate,
      startTime,
      endTime,
      purpose: officialBusinessData.purpose,
      supportingInfo: officialBusinessData.supportingInfo || [],
      status: 'created',
      department: applicantEmployee.department || '',
      agent: officialBusinessData.agent,
      rejectionReason: officialBusinessData.rejectionReason
    });

    return officialBusiness.save();
  }

  /**
   * Update the return time (endTime) of a pending official business request.
   * Only the original applicant may edit it, and only while it's awaiting approval.
   */
  static async updateOfficialBusinessRequestEndTime(
    officialBusinessId: string,
    requesterEmpID: string,
    endTime: string
  ): Promise<IOfficialBusiness> {
    const officialBusiness = await OfficialBusiness.findById(officialBusinessId);

    if (!officialBusiness) {
      throw new APIError('找不到該外出申請', 404);
    }

    if (officialBusiness.applicant !== requesterEmpID) {
      throw new APIError('只有申請人可以修改此申請', 403);
    }

    // if (officialBusiness.status !== 'created') {
    //   throw new APIError('只能修改待審核的申請', 400);
    // }

    const newEndTime = new Date(endTime);

    if (newEndTime <= officialBusiness.startTime) {
      throw new APIError('返回時間必須晚於外出時間', 400);
    }

    officialBusiness.endTime = newEndTime;

    return officialBusiness.save();
  }

  /**
   * Get official business requests by employee (as applicant or participant)
   */
  static async getOfficialBusinessRequestsByEmployee(empID: string): Promise<IOfficialBusiness[]> {
    return OfficialBusiness.find({
      $and: [
        {
          $or: [
            { applicant: empID },
            { empIDs: empID }
          ]
        },
        { status: { $ne: 'cancel' } }
      ]
    }).sort({ startTime: -1 });
  }

  /**
   * Get all official business requests (optionally filtered by status)
   */
  static async getAllOfficialBusinessRequests(status?: string): Promise<IOfficialBusiness[]> {
    const filter: any = {};

    if (status) {
      filter.status = status;
    }

    return OfficialBusiness.find(filter).sort({ startTime: -1 });
  }

  /**
   * Get official business request by ID
   */
  static async getOfficialBusinessRequestById(officialBusinessId: string): Promise<IOfficialBusiness> {
    const officialBusiness = await OfficialBusiness.findById(officialBusinessId);

    if (!officialBusiness) {
      throw new APIError('找不到該外出申請', 404);
    }

    return officialBusiness;
  }

  /**
   * Append supporting files to an existing official business request, regardless of
   * its current status — used by HR/Admin to backfill missing documents.
   */
  static async addOfficialBusinessSupportingInfo(officialBusinessId: string, filePaths: string[]): Promise<IOfficialBusiness> {
    const officialBusiness = await OfficialBusiness.findById(officialBusinessId);
    if (!officialBusiness) {
      throw new APIError('找不到該外出申請', 404);
    }

    officialBusiness.supportingInfo = [...(officialBusiness.supportingInfo || []), ...filePaths];

    return await officialBusiness.save();
  }

  /**
   * Remove a single supporting file from an existing official business request.
   */
  static async removeOfficialBusinessSupportingInfo(officialBusinessId: string, filePath: string): Promise<IOfficialBusiness> {
    const officialBusiness = await OfficialBusiness.findById(officialBusinessId);
    if (!officialBusiness) {
      throw new APIError('找不到該外出申請', 404);
    }

    officialBusiness.supportingInfo = (officialBusiness.supportingInfo || []).filter(path => path !== filePath);

    return await officialBusiness.save();
  }

  /**
   * Get official business request by sequence number
   */
  static async getOfficialBusinessRequestBySequenceNumber(sequenceNumber: number): Promise<IOfficialBusiness> {
    const officialBusiness = await OfficialBusiness.findOne({ sequenceNumber });

    if (!officialBusiness) {
      throw new APIError('找不到該外出申請', 404);
    }

    return officialBusiness;
  }

  /**
   * Approve official business request
   */
  static async approveOfficialBusinessRequest(
    officialBusinessId: string,
    approvedBy: string,
    supportingInfo?: string[]
  ): Promise<IOfficialBusiness> {
    const officialBusiness = await OfficialBusiness.findById(officialBusinessId);

    if (!officialBusiness) {
      throw new APIError('找不到該外出申請', 404);
    }

    // if (officialBusiness.status !== 'created') {
    //   throw new APIError('只能核准待審核的申請', 400);
    // }

    // if (!officialBusiness.endTime) {
    //   throw new APIError('請等待申請人填寫返回時間後再核准', 400);
    // }

    officialBusiness.status = 'approved';
    officialBusiness.approvedBy = approvedBy;
    officialBusiness.approvedAt = new Date();
    officialBusiness.autoApproveDueAt = undefined;

    // Append new supporting files if provided
    if (supportingInfo && supportingInfo.length > 0) {
      officialBusiness.supportingInfo = [...(officialBusiness.supportingInfo || []), ...supportingInfo];
    }

    return officialBusiness.save();
  }

  /**
   * Reject official business request
   */
  static async rejectOfficialBusinessRequest(
    officialBusinessId: string,
    rejectionReason: string,
    rejectedBy: string,
    supportingInfo?: string[]
  ): Promise<IOfficialBusiness> {
    const officialBusiness = await OfficialBusiness.findById(officialBusinessId);

    if (!officialBusiness) {
      throw new APIError('找不到該外出申請', 404);
    }

    // if (officialBusiness.status !== 'created') {
    //   throw new APIError('只能拒絕待審核的申請', 400);
    // }

    officialBusiness.status = 'rejected';
    officialBusiness.rejectionReason = rejectionReason;
    officialBusiness.approvedBy = rejectedBy;
    officialBusiness.autoApproveDueAt = undefined;

    // Append new supporting files if provided
    if (supportingInfo && supportingInfo.length > 0) {
      officialBusiness.supportingInfo = [...(officialBusiness.supportingInfo || []), ...supportingInfo];
    }

    return officialBusiness.save();
  }

  /**
   * Manager-approve official business request
   */
  static async managerApproveOfficialBusinessRequest(
    officialBusinessId: string,
    requesterEmpID: string,
    memo?: string
  ): Promise<IOfficialBusiness> {
    const officialBusiness = await OfficialBusiness.findById(officialBusinessId);
    if (!officialBusiness) {
      throw new APIError('找不到該外出申請', 404);
    }
    const ownerEmployee = await Employee.findOne({ empID: officialBusiness.applicant });
    if (!ownerEmployee?.manager || ownerEmployee.manager !== requesterEmpID) {
      throw new APIError('無權限：您不是此申請人的主管', 403);
    }
    if (officialBusiness.managerApproveStatus !== 'pending') {
      throw new APIError('此申請已完成主管審核', 400);
    }
    if (officialBusiness.status !== 'created') {
      throw new APIError('此申請已被人事/管理員處理', 400);
    }

    const managerApproveAt = new Date();
    officialBusiness.manager = requesterEmpID;
    officialBusiness.managerApproveStatus = 'approved';
    officialBusiness.managerMemo = memo;
    officialBusiness.managerApproveAt = managerApproveAt;
    // 人事審核 is then approved by the system after a short delay (see autoApproveDueOfficialBusinessRequests)
    officialBusiness.autoApproveDueAt = new Date(managerApproveAt.getTime() + OFFICIAL_BUSINESS_AUTO_APPROVE_DELAY_MS);

    return officialBusiness.save();
  }

  /**
   * System approval of the 人事審核 stage for requests whose manager approved at least
   * OFFICIAL_BUSINESS_AUTO_APPROVE_DELAY_MS ago. Triggered every minute via scheduledJobService.
   * One atomic update: a request HR decided (or someone cancelled) in the meantime is
   * no longer 'created' and is left alone. Returns how many requests were approved.
   */
  static async autoApproveDueOfficialBusinessRequests(now: Date = new Date()): Promise<number> {
    const result = await OfficialBusiness.updateMany(
      { status: 'created', managerApproveStatus: 'approved', autoApproveDueAt: { $lte: now } },
      {
        $set: { status: 'approved', approvedBy: SYSTEM_APPROVER, approvedAt: now, autoApprovedAt: now },
        $unset: { autoApproveDueAt: 1 }
      }
    );
    return result.modifiedCount;
  }

  /**
   * Requests whose 人事審核 the system approved, newest first — including ones HR has
   * since overridden (approvedBy is then HR's empID).
   */
  static async getSystemApprovedOfficialBusinessRequests(): Promise<IOfficialBusiness[]> {
    return OfficialBusiness.find({ autoApprovedAt: { $exists: true } }).sort({ sequenceNumber: -1 });
  }

  /**
   * 審核中心 badge for 系統自動審核: system approvals this HR/Admin has not seen yet
   * (newer than their Employee.systemApprovedSeenAt) and that no HR has overridden.
   */
  static async countUnseenSystemApprovedOfficialBusinessRequests(empID: string): Promise<number> {
    const viewer = await Employee.findOne({ empID }).select('systemApprovedSeenAt');
    const seenAt = viewer?.systemApprovedSeenAt;
    return OfficialBusiness.countDocuments({
      status: 'approved',
      approvedBy: SYSTEM_APPROVER,
      autoApprovedAt: seenAt ? { $gt: seenAt } : { $exists: true }
    });
  }

  /**
   * Record that this HR/Admin has seen system approvals up to `seenAt` (the newest
   * autoApprovedAt they loaded, so one arriving meanwhile still counts). Never moves back.
   */
  static async markSystemApprovedOfficialBusinessSeen(empID: string, seenAt: Date): Promise<void> {
    if (Number.isNaN(seenAt.getTime())) throw new APIError('無效的日期', 400);
    const latest = new Date(Math.min(seenAt.getTime(), Date.now()));
    await Employee.updateOne({ empID }, { $max: { systemApprovedSeenAt: latest } });
  }

  /**
   * Manager-reject official business request
   */
  static async managerRejectOfficialBusinessRequest(
    officialBusinessId: string,
    requesterEmpID: string,
    memo: string
  ): Promise<IOfficialBusiness> {
    const officialBusiness = await OfficialBusiness.findById(officialBusinessId);
    if (!officialBusiness) {
      throw new APIError('找不到該外出申請', 404);
    }
    const ownerEmployee = await Employee.findOne({ empID: officialBusiness.applicant });
    if (!ownerEmployee?.manager || ownerEmployee.manager !== requesterEmpID) {
      throw new APIError('無權限：您不是此申請人的主管', 403);
    }
    if (officialBusiness.managerApproveStatus !== 'pending') {
      throw new APIError('此申請已完成主管審核', 400);
    }
    if (officialBusiness.status !== 'created') {
      throw new APIError('此申請已被人事/管理員處理', 400);
    }

    officialBusiness.manager = requesterEmpID;
    officialBusiness.managerApproveStatus = 'rejected';
    officialBusiness.managerMemo = memo;
    officialBusiness.managerApproveAt = new Date();

    return officialBusiness.save();
  }

  /**
   * Get official business requests pending manager review for a department
   */
  static async getPendingManagerOfficialBusinessRequests(managerEmpID: string): Promise<IOfficialBusiness[]> {
    const managedEmpIDs = (await Employee.find({ manager: managerEmpID }).select('empID')).map(e => e.empID);
    if (managedEmpIDs.length === 0) return [];
    return OfficialBusiness.find({ applicant: { $in: managedEmpIDs }, managerApproveStatus: 'pending', status: 'created' }).sort({ startTime: -1 });
  }

  /**
   * Cancel official business request
   */
  static async cancelOfficialBusinessRequest(
    officialBusinessId: string,
    cancelledBy: string,
    reason?: string
  ): Promise<IOfficialBusiness> {
    const officialBusiness = await OfficialBusiness.findById(officialBusinessId);

    if (!officialBusiness) {
      throw new APIError('找不到該外出申請', 404);
    }

    if (officialBusiness.status === 'cancel') {
      throw new APIError('該申請已經被取消', 400);
    }

    officialBusiness.status = 'cancel';
    officialBusiness.approvedBy = cancelledBy;
    officialBusiness.autoApproveDueAt = undefined;

    if (reason) {
      officialBusiness.rejectionReason = reason;
    }

    return officialBusiness.save();
  }

  /**
   * Get cancelled official business requests
   */
  static async getCancelledOfficialBusinessRequests(empID?: string): Promise<IOfficialBusiness[]> {
    const filter: any = { status: 'cancel' };

    if (empID) {
      filter.$or = [
        { applicant: empID },
        { empIDs: empID }
      ];
    }

    return OfficialBusiness.find(filter).sort({ startTime: -1 });
  }
}

export const officialBusinessService = OfficialBusinessService;
