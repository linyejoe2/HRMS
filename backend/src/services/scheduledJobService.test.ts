import { Attendance, Employee } from '../models';
import { fileScanService } from './fileScanService';
import { cardAssignmentService } from './cardAssignmentService';
import { ScheduledJobService } from './scheduledJobService';

afterEach(() => {
  jest.restoreAllMocks();
});

beforeEach(() => {
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('ScheduledJobService.runExclusive', () => {
  it('skips a trigger while the same job is still running, but not other jobs', async () => {
    const service = new ScheduledJobService();
    let finish!: (value: string) => void;
    const slow = service.runExclusive('attendanceFileScan', () => new Promise<string>(resolve => { finish = resolve; }));

    expect(service.isRunning('attendanceFileScan')).toBe(true);
    await expect(service.runExclusive('attendanceFileScan', async () => 'second')).resolves.toEqual({ skipped: true });
    await expect(service.runExclusive('createAttendance', async () => 'other')).resolves.toEqual({ skipped: false, result: 'other' });

    finish('first');
    await expect(slow).resolves.toEqual({ skipped: false, result: 'first' });
    expect(service.isRunning('attendanceFileScan')).toBe(false);
  });

  it('releases the job after a failure so the next trigger runs', async () => {
    const service = new ScheduledJobService();

    await expect(service.runExclusive('createAttendance', async () => { throw new Error('boom'); })).rejects.toThrow('boom');
    await expect(service.runExclusive('createAttendance', async () => 'ok')).resolves.toEqual({ skipped: false, result: 'ok' });
  });
});

describe('scheduled jobs', () => {
  it('scanAttendanceFiles runs the data-folder scan', async () => {
    const result = { processed: 2, updated: 1, imported: 5, errors: [] };
    const scan = jest.spyOn(fileScanService, 'scanDataFolder').mockResolvedValue(result);

    await expect(new ScheduledJobService().scanAttendanceFiles()).resolves.toEqual({ skipped: false, result });
    expect(scan).toHaveBeenCalledTimes(1);
  });

  it('createAttendance skips weekends without touching the database', async () => {
    const find = jest.spyOn(Employee, 'find');

    const { skipped, result } = (await new ScheduledJobService().runCreateAttendance(new Date(2026, 11, 12))) as any; // Saturday

    expect(skipped).toBe(false);
    expect(result).toMatchObject({ employeeCount: 0, createdCount: 0, errors: ['Skipped: Weekend/Holiday'] });
    expect(find).not.toHaveBeenCalled();
  });

  it('createAttendance only creates the records that do not exist yet (safe to re-run hourly)', async () => {
    jest.spyOn(Employee, 'find').mockResolvedValue([
      { empID: 'E001', name: '甲', cardID: 'C1', department: 'D1' },
      { empID: 'E002', name: '乙', cardID: 'C2', department: 'D1' }
    ] as never);
    jest.spyOn(Attendance, 'findOne').mockImplementation(((query: { cardID: string }) =>
      Promise.resolve(query.cardID === 'C1' ? { _id: 'existing' } : null)) as never);
    jest.spyOn(cardAssignmentService, 'getActiveAssignment').mockResolvedValue(null);
    const save = jest.spyOn(Attendance.prototype, 'save').mockResolvedValue({} as never);

    const run = (await new ScheduledJobService().runCreateAttendance(new Date(2026, 11, 8))) as any; // Tuesday

    expect(run.result).toMatchObject({ employeeCount: 2, createdCount: 1, errors: [] });
    expect(save).toHaveBeenCalledTimes(1);
  });
});
