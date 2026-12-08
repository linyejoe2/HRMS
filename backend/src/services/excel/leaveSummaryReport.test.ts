import ExcelJS from 'exceljs';

jest.mock('../../models', () => ({
  Employee: { find: jest.fn() },
  Leave: { find: jest.fn() },
  LeaveAdjustment: { find: jest.fn() }
}));

jest.mock('../leaveService', () => ({
  LeaveService: {
    getYearRanges: jest.fn(() => ({
      lastYearStart: { format: () => '2025/07/24' },
      lastYearEnd: { format: () => '2026/07/23' },
      thisYearStart: { format: () => '2026/07/24' },
      thisYearEnd: { format: () => '2027/07/23' }
    })),
    calcAnnualLeaveDaysByEmployee: jest.fn(async () => [3, 24, 7, 56]),
    calcRemainAnnualLeaveDays: jest.fn(async () => [24, 56, 80, 80])
  }
}));

jest.mock('../returnTaiwanLeaveService', () => ({
  ReturnTaiwanLeaveService: {
    getBalance: jest.fn(async () => ({ eligible: false, totalHours: 0, remainingHours: 0, usedHours: 0 }))
  }
}));

import { Employee, Leave, LeaveAdjustment } from '../../models';
import { LEAVE_TYPES } from '../../middleware/validation';
import { MONTHLY_LEAVE_COLUMNS, generateLeaveSummaryReport } from './leaveSummaryReport';

const loadReport = async (buffer: ExcelJS.Buffer) => {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as ArrayBuffer);
  return workbook.worksheets[0];
};

// 月假況 starts at column Q (17); 備註 follows the last leave type
const MONTHLY_FIRST_COLUMN = 17;
const REMARK_COLUMN = MONTHLY_FIRST_COLUMN + MONTHLY_LEAVE_COLUMNS.length; // AC

const employee = {
  empID: 'A541',
  name: '林詩文',
  hireDate: new Date('2025-07-23T16:00:00.000Z')
};

const approvedLeave = {
  empID: 'A541',
  leaveType: '公傷病假',
  hour: '2',
  minutes: '30'
};

describe('generateLeaveSummaryReport', () => {
  beforeEach(() => {
    jest.mocked(Employee.find).mockReturnValue({ sort: jest.fn().mockResolvedValue([employee]) } as never);
    jest.mocked(Leave.find).mockResolvedValue([approvedLeave] as never);
    jest.mocked(LeaveAdjustment.find).mockResolvedValue([] as never);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('lists every leave type except 特休/返台假 as a monthly column', () => {
    const monthlyTypes = MONTHLY_LEAVE_COLUMNS.map(column => column.leaveType);
    const ownBlocks = ['特別休假', '返台假'];

    expect([...monthlyTypes].sort()).toEqual(LEAVE_TYPES.filter(type => !ownBlocks.includes(type)).sort());
    expect(new Set(monthlyTypes).size).toBe(monthlyTypes.length);
  });

  it('has template headers matching the monthly leave columns, then 備註', async () => {
    const worksheet = await loadReport(await generateLeaveSummaryReport(2026, 7));

    MONTHLY_LEAVE_COLUMNS.forEach(({ header }, index) => {
      expect(worksheet.getCell(3, MONTHLY_FIRST_COLUMN + index).value).toBe(header);
    });
    expect(worksheet.getCell('AC3').value).toBe('備註');
    expect(worksheet.getCell(3, REMARK_COLUMN + 1).value).toBeNull();
    expect(worksheet.model.merges).toEqual(expect.arrayContaining(['A1:AC1', 'K2:AC2']));
  });

  it('writes each leave type\'s monthly hours under its own header', async () => {
    jest.mocked(Leave.find).mockResolvedValue(
      MONTHLY_LEAVE_COLUMNS.map(({ leaveType }, index) => ({ empID: 'A541', leaveType, hour: String(index + 1), minutes: '30' })) as never
    );
    const worksheet = await loadReport(await generateLeaveSummaryReport(2026, 7));

    MONTHLY_LEAVE_COLUMNS.forEach(({ header }, index) => {
      expect([header, worksheet.getCell(4, MONTHLY_FIRST_COLUMN + index).value]).toEqual([header, index + 1.5]);
    });
  });

  it('writes injury leave in 公傷 and leaves the remarks column empty', async () => {
    const worksheet = await loadReport(await generateLeaveSummaryReport(2026, 7));

    expect(worksheet.getCell('W3').value).toBe('公傷');
    expect(worksheet.getCell('W4').value).toBe(2.5);
    expect(worksheet.getCell('U4').value).toBe(0); // 生理假
    expect(worksheet.getCell('AC4').value).toBe('');
    expect(worksheet.pageSetup.printArea).toBe('A1:AC18');
  });

  it('keeps remarks empty in dynamically inserted rows', async () => {
    const employees = Array.from({ length: 16 }, (_, index) => ({
      ...employee,
      empID: `A${String(index + 1).padStart(3, '0')}`
    }));
    jest.mocked(Employee.find).mockReturnValue({ sort: jest.fn().mockResolvedValue(employees) } as never);

    const worksheet = await loadReport(await generateLeaveSummaryReport(2026, 7));

    expect(worksheet.getCell('AC19').value).toBe('');
    expect(worksheet.getCell('AB19').style.border).toEqual(worksheet.getCell('Q4').style.border);
    expect(worksheet.pageSetup.printArea).toBe('A1:AC19');
  });
});
