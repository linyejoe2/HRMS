import { describe, it, expect, vi } from 'vitest';
import dayjs from 'dayjs';

// excelGenerator pulls in xlsx; only the pure row builder is exercised here
vi.mock('xlsx', () => ({ utils: {}, writeFile: vi.fn() }));

import {
  AttendanceRecordLike,
  TRIP_SOURCE,
  UNREGISTERED_SOURCE,
  applyBusinessTripToAttendance,
  buildRegistrationRows,
  combineDayAndTime,
  entryDayKey,
  formatClockTime,
  formatTripDay,
  getClockTimeDisplayRows,
  isRegistrationRowInvalid,
  isWeekendDay,
  listTripDays,
  toRegistrationPayload
} from './businessTripClockTimes';
import { buildBusinessTripClockTimesRows } from './excelGenerator';
import { BusinessTripRequest } from '../types';

// Taipei wall-clock → ISO
const tpe = (day: string, hhmm: string) => new Date(`${day}T${hhmm}:00+08:00`).toISOString();
// Taipei midnight of a day → ISO (how the backend stores `date`)
const midnight = (day: string) => tpe(day, '00:00');

// Fri 2026-12-04 10:00 → Mon 2026-12-07 15:00 (Taipei)
const TRIP = { tripStart: tpe('2026-12-04', '10:00'), tripEnd: tpe('2026-12-07', '15:00') };
const DAYS = ['2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07'];

const OPTIONS = {
  workStart: { hour: 8, minute: 30 },
  workEnd: { hour: 17, minute: 20 },
  isNonWorkDay: (date: string) => isWeekendDay(date),
  today: '2026-12-31'
};

const collectRecords = () => {
  const records = new Map<string, AttendanceRecordLike>();
  const getRecord = (date: string) => {
    if (!records.has(date)) records.set(date, { clockInSource: '缺勤', clockOutSource: '缺勤' });
    return records.get(date)!;
  };
  return { records, getRecord };
};

describe('trip day helpers', () => {
  it('lists every Taipei day of the trip', () => {
    expect(listTripDays(TRIP.tripStart, TRIP.tripEnd)).toEqual(DAYS);
  });

  it('uses Taipei days even when the UTC date differs', () => {
    // 2026-12-04 01:00 Taipei is still 2026-12-03 in UTC
    expect(listTripDays('2026-12-03T17:00:00.000Z', '2026-12-04T09:00:00.000Z')).toEqual(['2026-12-04']);
  });

  it('resolves an entry day from date, else from legacy clockIn/clockOut', () => {
    expect(entryDayKey({ date: midnight('2026-12-05') })).toBe('2026-12-05');
    expect(entryDayKey({ clockIn: tpe('2026-12-06', '08:30'), clockOut: tpe('2026-12-06', '17:30') })).toBe('2026-12-06');
    expect(entryDayKey({ clockOut: tpe('2026-12-07', '00:30') })).toBe('2026-12-07');
    expect(entryDayKey({})).toBeUndefined();
  });

  it('formats days, weekends and times in Taipei', () => {
    expect(formatTripDay('2026-12-04')).toBe('2026/12/04（五）');
    expect(isWeekendDay('2026-12-05')).toBe(true);
    expect(isWeekendDay('2026-12-07')).toBe(false);
    expect(formatClockTime(tpe('2026-12-04', '08:05'))).toBe('08:05');
    expect(formatClockTime(undefined)).toBe('');
  });
});

describe('registration rows', () => {
  it('builds one row per trip day, filled from what was registered', () => {
    const rows = buildRegistrationRows({
      ...TRIP,
      clockTimesRegistered: true,
      clockTimes: [
        { date: midnight('2026-12-04'), clockIn: tpe('2026-12-04', '10:00') },
        { date: midnight('2026-12-07'), clockOut: tpe('2026-12-07', '15:00') }
      ]
    });

    expect(rows).toEqual([
      { date: '2026-12-04', clockIn: tpe('2026-12-04', '10:00'), clockOut: undefined },
      { date: '2026-12-05', clockIn: undefined, clockOut: undefined },
      { date: '2026-12-06', clockIn: undefined, clockOut: undefined },
      { date: '2026-12-07', clockIn: undefined, clockOut: tpe('2026-12-07', '15:00') }
    ]);
  });

  it('pre-fills legacy entries (no date) on their clock-in day', () => {
    const rows = buildRegistrationRows({
      ...TRIP,
      clockTimes: [{ clockIn: tpe('2026-12-04', '10:00'), clockOut: tpe('2026-12-04', '17:20') }]
    });
    expect(rows[0]).toEqual({ date: '2026-12-04', clockIn: tpe('2026-12-04', '10:00'), clockOut: tpe('2026-12-04', '17:20') });
    expect(rows).toHaveLength(4);
  });

  it('shows every day for registration-rule trips but only recorded entries for legacy ones', () => {
    expect(getClockTimeDisplayRows({ ...TRIP, clockTimesRegistered: true, clockTimes: [] })).toHaveLength(4);
    expect(getClockTimeDisplayRows({ ...TRIP, clockTimes: [] })).toEqual([]);
    expect(
      getClockTimeDisplayRows({ ...TRIP, clockTimes: [{ clockIn: tpe('2026-12-07', '08:30'), clockOut: tpe('2026-12-07', '15:00') }] })
    ).toEqual([{ date: '2026-12-07', clockIn: tpe('2026-12-07', '08:30'), clockOut: tpe('2026-12-07', '15:00') }]);
  });

  it('flags a row only when both sides are set and clock-out is not after clock-in', () => {
    expect(isRegistrationRowInvalid({ date: '2026-12-04' })).toBe(false);
    expect(isRegistrationRowInvalid({ date: '2026-12-04', clockOut: tpe('2026-12-04', '08:00') })).toBe(false);
    expect(isRegistrationRowInvalid({ date: '2026-12-04', clockIn: tpe('2026-12-04', '09:00'), clockOut: tpe('2026-12-04', '17:00') })).toBe(false);
    expect(isRegistrationRowInvalid({ date: '2026-12-04', clockIn: tpe('2026-12-04', '17:00'), clockOut: tpe('2026-12-04', '17:00') })).toBe(true);
  });

  it('sends only registered days and sides', () => {
    expect(
      toRegistrationPayload([
        { date: '2026-12-04', clockIn: tpe('2026-12-04', '10:00') },
        { date: '2026-12-05' },
        { date: '2026-12-07', clockIn: tpe('2026-12-07', '08:30'), clockOut: tpe('2026-12-07', '15:00') }
      ])
    ).toEqual([
      { date: '2026-12-04', clockIn: tpe('2026-12-04', '10:00') },
      { date: '2026-12-07', clockIn: tpe('2026-12-07', '08:30'), clockOut: tpe('2026-12-07', '15:00') }
    ]);
  });

  it('puts the picked wall-clock time on the row day in Taipei', () => {
    // the picked Dayjs carries another date — only its HH:mm is used
    expect(combineDayAndTime('2026-12-05', dayjs('2020-01-01T08:45:00'))).toBe(tpe('2026-12-05', '08:45'));
    expect(combineDayAndTime('2026-12-05', null)).toBeUndefined();
  });
});

describe('applyBusinessTripToAttendance — registration rule', () => {
  const registered = (clockTimes: BusinessTripRequest['clockTimes']) => ({ ...TRIP, clockTimesRegistered: true, clockTimes });

  it('counts only registered sides; the other side shows 因公未登記', () => {
    const { records, getRecord } = collectRecords();
    applyBusinessTripToAttendance(
      registered([{ date: midnight('2026-12-04'), clockIn: tpe('2026-12-04', '10:00') }]),
      getRecord,
      OPTIONS
    );

    expect(records.get('2026-12-04')).toEqual({
      clockInTime: tpe('2026-12-04', '10:00'),
      clockInSource: TRIP_SOURCE,
      clockOutSource: UNREGISTERED_SOURCE
    });
  });

  it('adds a 因公未登記 row for an unregistered workday, none for weekends', () => {
    const { records, getRecord } = collectRecords();
    applyBusinessTripToAttendance(registered([]), getRecord, OPTIONS);

    expect([...records.keys()]).toEqual(['2026-12-04', '2026-12-07']);
    expect(records.get('2026-12-07')).toEqual({ clockInSource: UNREGISTERED_SOURCE, clockOutSource: UNREGISTERED_SOURCE });
  });

  it('still records a day registered on a weekend', () => {
    const { records, getRecord } = collectRecords();
    applyBusinessTripToAttendance(
      registered([{ date: midnight('2026-12-05'), clockIn: tpe('2026-12-05', '09:00'), clockOut: tpe('2026-12-05', '12:00') }]),
      getRecord,
      OPTIONS
    );

    expect(records.get('2026-12-05')).toMatchObject({ clockInSource: TRIP_SOURCE, clockOutSource: TRIP_SOURCE });
  });

  it('skips unregistered holidays and future days but includes today', () => {
    const { records, getRecord } = collectRecords();
    applyBusinessTripToAttendance(registered([]), getRecord, {
      ...OPTIONS,
      isNonWorkDay: (date) => isWeekendDay(date) || date === '2026-12-04',
      today: '2026-12-07'
    });
    expect([...records.keys()]).toEqual(['2026-12-07']);

    const future = collectRecords();
    applyBusinessTripToAttendance(registered([]), future.getRecord, { ...OPTIONS, today: '2026-12-06' });
    expect([...future.records.keys()]).toEqual(['2026-12-04']);
  });

  it('keeps an earlier card punch and labels only the missing side', () => {
    const { records, getRecord } = collectRecords();
    getRecord('2026-12-07').clockInTime = tpe('2026-12-07', '08:10');
    getRecord('2026-12-07').clockInSource = '打卡';

    applyBusinessTripToAttendance(
      registered([{ date: midnight('2026-12-07'), clockIn: tpe('2026-12-07', '08:30') }]),
      getRecord,
      OPTIONS
    );

    expect(records.get('2026-12-07')).toEqual({
      clockInTime: tpe('2026-12-07', '08:10'),
      clockInSource: '打卡',
      clockOutSource: UNREGISTERED_SOURCE
    });
  });

  it('lets a later registered clock-out override an earlier card punch', () => {
    const { records, getRecord } = collectRecords();
    Object.assign(getRecord('2026-12-07'), { clockOutTime: tpe('2026-12-07', '12:00'), clockOutSource: '打卡' });

    applyBusinessTripToAttendance(
      registered([{ date: midnight('2026-12-07'), clockOut: tpe('2026-12-07', '15:00') }]),
      getRecord,
      OPTIONS
    );

    expect(records.get('2026-12-07')).toMatchObject({ clockOutTime: tpe('2026-12-07', '15:00'), clockOutSource: TRIP_SOURCE });
  });
});

describe('applyBusinessTripToAttendance — legacy trips', () => {
  it('uses recorded clockTimes as-is', () => {
    const { records, getRecord } = collectRecords();
    applyBusinessTripToAttendance(
      { ...TRIP, clockTimes: [{ clockIn: tpe('2026-12-04', '10:00'), clockOut: tpe('2026-12-04', '17:20') }] },
      getRecord,
      OPTIONS
    );

    expect([...records.keys()]).toEqual(['2026-12-04']);
    expect(records.get('2026-12-04')).toEqual({
      clockInTime: tpe('2026-12-04', '10:00'),
      clockOutTime: tpe('2026-12-04', '17:20'),
      clockInSource: TRIP_SOURCE,
      clockOutSource: TRIP_SOURCE
    });
  });

  it('falls back to standard hours across the trip when nothing was recorded', () => {
    const { records, getRecord } = collectRecords();
    applyBusinessTripToAttendance({ ...TRIP, clockTimes: [] }, getRecord, OPTIONS);

    expect([...records.keys()]).toEqual(DAYS);
    expect(records.get('2026-12-04')).toMatchObject({ clockInTime: tpe('2026-12-04', '10:00'), clockOutTime: tpe('2026-12-04', '17:20') });
    expect(records.get('2026-12-05')).toMatchObject({ clockInTime: tpe('2026-12-05', '08:30'), clockOutTime: tpe('2026-12-05', '17:20') });
    expect(records.get('2026-12-07')).toMatchObject({ clockInTime: tpe('2026-12-07', '08:30'), clockOutTime: tpe('2026-12-07', '15:00') });
  });
});

describe('buildBusinessTripClockTimesRows (Excel)', () => {
  it('lists every trip day and leaves unregistered sides blank', () => {
    const rows = buildBusinessTripClockTimesRows({
      ...TRIP,
      sequenceNumber: 12,
      empID: 'E001',
      name: '王小明',
      department: 'D1',
      destination: '台北',
      purpose: '拜訪',
      status: 'approved',
      managerApproveStatus: 'approved',
      clockTimesRegistered: true,
      clockTimes: [{ date: midnight('2026-12-04'), clockIn: tpe('2026-12-04', '10:00') }]
    } as BusinessTripRequest);

    expect(rows).toHaveLength(4);
    expect(rows[0]).toMatchObject({ '編號': '#12', '天數': '第 1 天', '日期': '2026/12/04', '上班時間': '10:00', '下班時間': '' });
    expect(rows[1]).toMatchObject({ '日期': '2026/12/05', '上班時間': '', '下班時間': '' });
  });
});
