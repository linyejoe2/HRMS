import { fileScanService } from './fileScanService';
import { Employee } from '../models/Employee';
import { Attendance } from '../models/Attendance';
import { cardAssignmentService } from './cardAssignmentService';
import { OfficialBusinessService } from './officialBusinessService';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';

dayjs.extend(utc);
dayjs.extend(timezone);

export type ScheduledJobName = 'attendanceFileScan' | 'createAttendance' | 'officialBusinessAutoApprove';

/** Result of one scheduled run: skipped when the previous run of the same job is still going. */
export type ScheduledJobRun<T> = { skipped: true } | { skipped: false; result: T };

export interface CreateAttendanceResult {
  date: Date;
  employeeCount: number;
  createdCount: number;
  errors: string[];
}

const formatTaipei = (date: Date | number) => dayjs(date).tz('Asia/Taipei').format('YYYY/MM/DD HH:mm');

/**
 * The jobs the ofelia scheduler container triggers over HTTP (see ofelia.ini and
 * /api/cron). The backend keeps no in-process timers: every job is safe to run
 * again, so a missed or repeated trigger is caught up by the next one.
 */
export class ScheduledJobService {
  private readonly running = new Set<ScheduledJobName>();

  /** Runs `job` unless the same job is still running (a slow run overlapping the next trigger). */
  async runExclusive<T>(name: ScheduledJobName, job: () => Promise<T>): Promise<ScheduledJobRun<T>> {
    if (this.running.has(name)) {
      console.warn(`⏳ Skipping ${name} - previous run still in progress`);
      return { skipped: true };
    }

    this.running.add(name);
    try {
      return { skipped: false, result: await job() };
    } finally {
      this.running.delete(name);
    }
  }

  isRunning(name: ScheduledJobName): boolean {
    return this.running.has(name);
  }

  /** Import new punches from the data folder's saveData.txt files. */
  scanAttendanceFiles() {
    return this.runExclusive('attendanceFileScan', async () => {
      const startTime = Date.now();
      console.log('▶️ Starting attendance file scan at', formatTaipei(startTime));

      const result = await fileScanService.scanDataFolder();
      console.log(`✅ File scan completed in ${Date.now() - startTime}ms - Processed: ${result.processed}, Updated: ${result.updated}`);
      if (result.errors.length > 0) {
        console.log(`⚠️  Scan completed with ${result.errors.length} errors:`);
        result.errors.forEach((error, index) => console.log(`   ${index + 1}. ${error}`));
      }
      return result;
    });
  }

  /** Create the (absent-by-default) attendance records for `date` (default today). */
  runCreateAttendance(date?: Date) {
    return this.runExclusive('createAttendance', () => this.createAttendance(date));
  }

  /**
   * System approval of 外出 requests' 人事審核 stage: approves those whose manager
   * approved at least OFFICIAL_BUSINESS_AUTO_APPROVE_DELAY_MS ago. Returns how many.
   */
  runOfficialBusinessAutoApprove(now: Date = new Date()) {
    return this.runExclusive('officialBusinessAutoApprove', async () => {
      const approved = await OfficialBusinessService.autoApproveDueOfficialBusinessRequests(now);
      if (approved > 0) {
        console.log(`✅ 外出 system auto-approval: ${approved} request(s) approved at`, formatTaipei(now));
      }
      return approved;
    });
  }

  async createAttendance(date?: Date): Promise<CreateAttendanceResult> {
    const errors: string[] = [];
    let createdCount = 0;

    try {
      // Get current date (set to start of day for consistency)
      const today = date ? new Date(date) : new Date();
      today.setHours(0, 0, 0, 0);

      // Check if today is a weekend (Saturday = 6, Sunday = 0)
      const dayOfWeek = today.getDay();
      if (dayOfWeek === 0 || dayOfWeek === 6) {
        console.log(`⏭️  Skipping attendance creation - Today is ${dayOfWeek === 0 ? 'Sunday' : 'Saturday'} (holiday)`);
        return {
          date: today,
          employeeCount: 0,
          createdCount: 0,
          errors: ['Skipped: Weekend/Holiday']
        };
      }

      // Get all active employees
      const employees = await Employee.find({
        isActive: true, cardID: { $nin: [null, ""] }
      });
      const employeeCount = employees.length;

      // Process each employee
      for (const employee of employees) {
        try {
          // Check if attendance record already exists for this employee and date
          const existingAttendance = await Attendance.findOne({
            cardID: employee.cardID,
            date: today
          });

          if (!existingAttendance) {
            // Use CardAssignment for snapshot if available, fallback to Employee
            let empID = employee.empID;
            let employeeName = employee.name;

            if (employee.cardID) {
              const assignment = await cardAssignmentService.getActiveAssignment(employee.cardID);
              if (assignment) {
                const assignedEmp = await Employee.findById(assignment.employeeId);
                if (assignedEmp) {
                  empID = assignedEmp.empID;
                  employeeName = assignedEmp.name;
                }
              }
            }

            // Create new attendance record
            const attendance = new Attendance({
              empID,
              cardID: employee.cardID,
              employeeName,
              department: employee.department,
              date: today,
              isAbsent: true // Default to absent until clock-in data is processed
            });

            await attendance.save();
            createdCount++;
          }
        } catch (error) {
          errors.push(`Error creating attendance for employee ${employee.empID} (${employee.name}): ${error}`);
        }
      }

      console.log(`✅ Created ${createdCount} attendance records out of ${employeeCount} employees`);

      return {
        date: today,
        employeeCount,
        createdCount,
        errors
      };
    } catch (error) {
      errors.push(`General error in createAttendance: ${error}`);
      return {
        date: new Date(),
        employeeCount: 0,
        createdCount,
        errors
      };
    }
  }
}

export const scheduledJobService = new ScheduledJobService();
