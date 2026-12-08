import { Request, Response } from 'express';
import { asyncHandler, APIError } from '../middleware/errorHandler';
import { scheduledJobService, ScheduledJobRun } from '../services/scheduledJobService';

// Triggered by the ofelia scheduler (ofelia.ini). A failed job answers 5xx so
// wget exits non-zero and ofelia logs the run as failed.
const respond = <T>(res: Response, message: string, run: ScheduledJobRun<T>) => {
  if (run.skipped) {
    res.status(200).json({ error: false, message: '上一次排程仍在執行，本次略過', data: { skipped: true } });
    return;
  }
  res.status(200).json({ error: false, message, data: { skipped: false, result: run.result } });
};

const parseOptionalDate = (value: unknown): Date | undefined => {
  if (value === undefined || value === null || value === '') return undefined;
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) throw new APIError('無效的日期', 400);
  return date;
};

export const cronController = {
  scanAttendanceFiles: asyncHandler(async (_req: Request, res: Response) => {
    respond(res, '打卡檔掃描完成', await scheduledJobService.scanAttendanceFiles());
  }),

  /** Body `{ date?: 'YYYY-MM-DD' }` creates that day's records instead of today's. */
  createAttendance: asyncHandler(async (req: Request, res: Response) => {
    const date = parseOptionalDate(req.body?.date);
    respond(res, '成功建立空出勤紀錄', await scheduledJobService.runCreateAttendance(date));
  }),

  autoApproveOfficialBusiness: asyncHandler(async (_req: Request, res: Response) => {
    respond(res, '外出系統自動審核完成', await scheduledJobService.runOfficialBusinessAutoApprove());
  })
};
