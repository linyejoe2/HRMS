import { Response } from 'express';
import { officialBusinessService } from '../services/officialBusinessService';
import { asyncHandler, AuthRequest } from '../middleware';

export class OfficialBusinessController {
  /**
   * Create official business request
   * POST /api/officialbusiness/create
   */
  createOfficialBusinessRequest = asyncHandler(async (req: AuthRequest, res: Response) => {
    const user = req.user;
    if (!user) {
      res.status(401).json({ error: true, message: '未授權' });
      return;
    }

    const { empIDs, licensePlate, startTime, endTime, purpose, rejectionReason } = req.body;

    // Parse empIDs if it's a string (from FormData)
    const parsedEmpIDs = typeof empIDs === 'string' ? JSON.parse(empIDs) : empIDs;

    // HR/admin creating on behalf of someone else: the applicant is the first
    // selected participant (self-serve submissions always have the submitter
    // pre-selected first, so this is a no-op for the normal flow).
    const isHrOverride = ['hr', 'admin'].includes(user.role) && Array.isArray(parsedEmpIDs) && parsedEmpIDs.length > 0;
    const applicant = isHrOverride ? parsedEmpIDs[0] : user.empID;

    // hrMode explicit signal from the "新增並核准" modal: records who created this
    // request on the applicant's behalf, distinct from isHrOverride above (which
    // also fires for an hr/admin's own self-serve submission).
    const isAgentCreate = ['hr', 'admin'].includes(user.role) && req.body.agentMode === 'true';

    // Handle file uploads
    const files = req.files as Express.Multer.File[];
    const supportingInfo = files && files.length > 0
      ? files.map(file => `/uploads/officialbusiness/${file.filename}`)
      : [];

    const officialBusiness = await officialBusinessService.createOfficialBusinessRequest(
      applicant,
      {
        empIDs: parsedEmpIDs,
        licensePlate,
        startTime,
        endTime,
        purpose,
        supportingInfo,
        agent: isAgentCreate ? user.empID : undefined,
        rejectionReason: isAgentCreate ? rejectionReason : undefined
      }
    );

    res.status(201).json({
      error: false,
      message: '外出申請已成功建立',
      data: officialBusiness
    });
  });

  /**
   * Update the return time (endTime) of a pending official business request
   * PUT /api/officialbusiness/:id/endtime
   */
  updateOfficialBusinessRequestEndTime = asyncHandler(async (req: AuthRequest, res: Response) => {
    const { id } = req.params;
    const { endTime } = req.body;
    const user = req.user;
    if (!user) {
      res.status(401).json({ error: true, message: '未授權' });
      return;
    }

    if (!endTime) {
      res.status(400).json({ error: true, message: '返回時間為必填' });
      return;
    }

    const officialBusiness = await officialBusinessService.updateOfficialBusinessRequestEndTime(
      id,
      user.empID,
      endTime
    );

    res.status(200).json({
      error: false,
      message: '返回時間已更新',
      data: officialBusiness
    });
  });

  /**
   * Get my official business requests
   * GET /api/officialbusiness/my
   */
  getMyOfficialBusinessRequests = asyncHandler(async (req: AuthRequest, res: Response) => {
    const user = req.user;
    if (!user) {
      res.status(401).json({ error: true, message: '未授權' });
      return;
    }

    const officialBusinessRequests = await officialBusinessService.getOfficialBusinessRequestsByEmployee(user.empID);

    res.status(200).json({
      error: false,
      message: '已成功取得外出申請記錄',
      data: officialBusinessRequests
    });
  });

  /**
   * Get all official business requests (HR/Admin only)
   * GET /api/officialbusiness/all
   */
  getAllOfficialBusinessRequests = asyncHandler(async (req: AuthRequest, res: Response) => {
    const { status } = req.query;

    const officialBusinessRequests = await officialBusinessService.getAllOfficialBusinessRequests(
      status as string | undefined
    );

    res.status(200).json({
      error: false,
      message: '已成功取得所有外出申請',
      data: officialBusinessRequests
    });
  });

  /**
   * Get official business request by ID
   * GET /api/officialbusiness/:id
   */
  getOfficialBusinessRequestById = asyncHandler(async (req: AuthRequest, res: Response) => {
    const { id } = req.params;

    const officialBusiness = await officialBusinessService.getOfficialBusinessRequestById(id);

    res.status(200).json({
      error: false,
      message: '已成功取得外出申請',
      data: officialBusiness
    });
  });

  /**
   * Get official business request by sequence number
   * GET /api/officialbusiness/sequence/:sequenceNumber
   */
  getOfficialBusinessRequestBySequenceNumber = asyncHandler(async (req: AuthRequest, res: Response) => {
    const { sequenceNumber } = req.params;

    const officialBusiness = await officialBusinessService.getOfficialBusinessRequestBySequenceNumber(
      parseInt(sequenceNumber)
    );

    res.status(200).json({
      error: false,
      message: '已成功取得外出申請',
      data: officialBusiness
    });
  });

  /**
   * Approve official business request (HR/Admin only)
   * PUT /api/officialbusiness/:id/approve
   */
  approveOfficialBusinessRequest = asyncHandler(async (req: AuthRequest, res: Response) => {
    const { id } = req.params;
    const user = req.user;
    if (!user) {
      res.status(401).json({ error: true, message: '未授權' });
      return;
    }

    // Extract file paths from uploaded files
    const files = req.files as Express.Multer.File[];
    const filePaths = files?.map(file => `/uploads/officialbusiness/${file.filename}`) || [];

    const officialBusiness = await officialBusinessService.approveOfficialBusinessRequest(id, user.empID, filePaths.length > 0 ? filePaths : undefined);

    res.status(200).json({
      error: false,
      message: '外出申請已核准',
      data: officialBusiness
    });
  });

  /**
   * Reject official business request (HR/Admin only)
   * PUT /api/officialbusiness/:id/reject
   */
  rejectOfficialBusinessRequest = asyncHandler(async (req: AuthRequest, res: Response) => {
    const { id } = req.params;
    const { reason } = req.body;
    const user = req.user;
    if (!user) {
      res.status(401).json({ error: true, message: '未授權' });
      return;
    }

    if (!reason) {
      res.status(400).json({
        error: true,
        message: '拒絕理由為必填'
      });
      return;
    }

    // Extract file paths from uploaded files
    const files = req.files as Express.Multer.File[];
    const filePaths = files?.map(file => `/uploads/officialbusiness/${file.filename}`) || [];

    const officialBusiness = await officialBusinessService.rejectOfficialBusinessRequest(
      id,
      reason,
      user.empID,
      filePaths.length > 0 ? filePaths : undefined
    );

    res.status(200).json({
      error: false,
      message: '外出申請已拒絕',
      data: officialBusiness
    });
  });

  /**
   * Manager-approve official business request
   * PUT /api/officialbusiness/:id/manager-approve
   */
  managerApproveOfficialBusinessRequest = asyncHandler(async (req: AuthRequest, res: Response) => {
    const { id } = req.params;
    const { memo } = req.body || {};
    const user = req.user;
    if (!user) {
      res.status(401).json({ error: true, message: '未授權' });
      return;
    }

    const officialBusiness = await officialBusinessService.managerApproveOfficialBusinessRequest(id, user.empID, memo);

    res.status(200).json({
      error: false,
      message: '主管審核已核准',
      data: officialBusiness
    });
  });

  /**
   * Manager-reject official business request
   * PUT /api/officialbusiness/:id/manager-reject
   */
  managerRejectOfficialBusinessRequest = asyncHandler(async (req: AuthRequest, res: Response) => {
    const { id } = req.params;
    const { reason } = req.body || {};
    const user = req.user;
    if (!user) {
      res.status(401).json({ error: true, message: '未授權' });
      return;
    }
    if (!reason) {
      res.status(400).json({ error: true, message: '拒絕理由為必填' });
      return;
    }

    const officialBusiness = await officialBusinessService.managerRejectOfficialBusinessRequest(id, user.empID, reason);

    res.status(200).json({
      error: false,
      message: '主管審核已拒絕',
      data: officialBusiness
    });
  });

  /**
   * Get official business requests pending manager review
   * GET /api/officialbusiness/pending/manager
   */
  getPendingManagerOfficialBusinessRequests = asyncHandler(async (req: AuthRequest, res: Response) => {
    const user = req.user;
    if (!user) {
      res.status(401).json({ error: true, message: '未授權' });
      return;
    }

    const officialBusinessRequests = await officialBusinessService.getPendingManagerOfficialBusinessRequests(user.empID);

    res.status(200).json({
      error: false,
      message: '成功取得待主管審核清單',
      data: officialBusinessRequests
    });
  });

  /**
   * Append supporting files to an existing official business request (HR/Admin only)
   * PUT /api/officialbusiness/:id/supporting-info
   */
  addOfficialBusinessSupportingInfo = asyncHandler(async (req: AuthRequest, res: Response) => {
    const { id } = req.params;
    const files = req.files as Express.Multer.File[];

    if (!files || files.length === 0) {
      res.status(400).json({ error: true, message: '請選擇要上傳的檔案' });
      return;
    }

    const filePaths = files.map(file => `/uploads/officialbusiness/${file.filename}`);
    const officialBusiness = await officialBusinessService.addOfficialBusinessSupportingInfo(id, filePaths);

    res.status(200).json({
      error: false,
      message: '佐證資料已上傳',
      data: officialBusiness
    });
  });

  /**
   * Remove a single supporting file from an existing official business request (HR/Admin only)
   * DELETE /api/officialbusiness/:id/supporting-info
   */
  removeOfficialBusinessSupportingInfo = asyncHandler(async (req: AuthRequest, res: Response) => {
    const { id } = req.params;
    const { filePath } = req.body;

    if (!filePath) {
      res.status(400).json({ error: true, message: '請提供要刪除的檔案路徑' });
      return;
    }

    const officialBusiness = await officialBusinessService.removeOfficialBusinessSupportingInfo(id, filePath);

    res.status(200).json({
      error: false,
      message: '佐證資料已刪除',
      data: officialBusiness
    });
  });

  /**
   * Cancel official business request
   * PUT /api/officialbusiness/:id/cancel
   */
  cancelOfficialBusinessRequest = asyncHandler(async (req: AuthRequest, res: Response) => {
    const { id } = req.params;
    const { reason } = req.body;
    const user = req.user;
    if (!user) {
      res.status(401).json({ error: true, message: '未授權' });
      return;
    }

    const officialBusiness = await officialBusinessService.cancelOfficialBusinessRequest(
      id,
      user.empID,
      reason
    );

    res.status(200).json({
      error: false,
      message: '外出申請已取消',
      data: officialBusiness
    });
  });

  /**
   * Get cancelled official business requests (HR/Admin only)
   * GET /api/officialbusiness/cancelled/all
   */
  getCancelledOfficialBusinessRequests = asyncHandler(async (req: AuthRequest, res: Response) => {
    const { employeeID } = req.query;

    const officialBusinessRequests = await officialBusinessService.getCancelledOfficialBusinessRequests(
      employeeID as string | undefined
    );

    res.status(200).json({
      error: false,
      message: '已成功取得已取消的外出申請',
      data: officialBusinessRequests
    });
  });

  /**
   * Requests whose 人事審核 the system auto-approved (including HR-overridden ones)
   * GET /api/officialbusiness/system-approved
   */
  getSystemApprovedOfficialBusinessRequests = asyncHandler(async (_req: AuthRequest, res: Response) => {
    const officialBusinessRequests = await officialBusinessService.getSystemApprovedOfficialBusinessRequests();

    res.status(200).json({
      error: false,
      message: '已成功取得系統自動審核的外出申請',
      data: officialBusinessRequests
    });
  });

  /**
   * How many system approvals this HR/Admin hasn't seen yet (審核中心 badge)
   * GET /api/officialbusiness/system-approved/unseen-count
   */
  getUnseenSystemApprovedCount = asyncHandler(async (req: AuthRequest, res: Response) => {
    const count = await officialBusinessService.countUnseenSystemApprovedOfficialBusinessRequests(req.user!.empID);

    res.status(200).json({ error: false, message: '已成功取得未查看的系統自動審核數量', data: { count } });
  });

  /**
   * Mark system approvals up to `seenAt` (newest autoApprovedAt loaded) as seen
   * POST /api/officialbusiness/system-approved/seen  body: { seenAt }
   */
  markSystemApprovedSeen = asyncHandler(async (req: AuthRequest, res: Response) => {
    await officialBusinessService.markSystemApprovedOfficialBusinessSeen(req.user!.empID, new Date(req.body?.seenAt));

    res.status(200).json({ error: false, message: '已標記為已查看' });
  });
}

export const officialBusinessController = new OfficialBusinessController();
